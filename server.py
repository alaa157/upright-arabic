"""Flask backend for the YOLO-pose port (see docs/yolo-labs-port.md).

    POST /detect    one JPEG frame in, 17 COCO keypoints out
    GET  /healthz   model status
    GET  /report    HTML/SVG session report
    GET  /session.csv download raw per-frame telemetry
    GET  /          the built front end (dist/), so one tunnel origin serves everything

Run:  python server.py            (127.0.0.1:8000; set HOST/PORT to change)
"""

from __future__ import annotations

import json
import os
import re
import threading
import time
from collections import deque
from datetime import datetime
from pathlib import Path

import cv2
import numpy as np
import pandas as pd
from flask import Flask, Response, jsonify, request, send_file, send_from_directory
from werkzeug.exceptions import HTTPException

from scripts.session_report import build_report_html

ROOT = Path(__file__).resolve().parent
DIST_DIR = Path(os.environ.get("DIST_DIR", ROOT / "dist"))
LOG_DIR = Path(os.environ.get("LOG_DIR", ROOT / "logs"))
# Ultralytics downloads this by name on first run, so the weights are not committed to the repo.
MODEL_PATH = os.environ.get("MODEL_PATH", "yolov8n-pose.pt")

IMGSZ = 640
MAX_FPS = float(os.environ.get("MAX_FPS", "8"))
MIN_INTERVAL_S = 1.0 / MAX_FPS
MAX_FRAME_BYTES = 4 * 1024 * 1024

CSV_COLUMNS = ["frame", "t_s", "fps", "confidence", "bbox", "keypoints", "alert"]
# The optional `alert` field is written to the CSV, and the endpoint may sit behind a public
# tunnel, so only plain identifiers are accepted (this also rules out spreadsheet formulas).
ALERT_PATTERN = re.compile(r"^[A-Za-z0-9_,]{0,128}$")


class Detector:
    """YOLOv8-pose wrapper. One person (the most confident box), throttled to MAX_FPS."""

    def __init__(self, model_path: str) -> None:
        self.model = None
        self.error: str | None = None
        self._lock = threading.Lock()
        self._last: dict | None = None
        self._last_infer_at = 0.0
        self._infer_times: deque[float] = deque(maxlen=20)
        try:
            from ultralytics import YOLO

            self.model = YOLO(model_path)
            # Warm-up so the first real frame is not slowed by lazy initialisation.
            self.model.predict(np.zeros((IMGSZ, IMGSZ, 3), np.uint8), imgsz=IMGSZ, verbose=False)
        except Exception as exc:  # noqa: BLE001 - reported through /healthz instead of crashing
            self.model = None
            self.error = f"{type(exc).__name__}: {exc}"

    def fps(self) -> float:
        """Rate of fresh inferences (reused results do not count)."""
        if len(self._infer_times) < 2:
            return 0.0
        span = self._infer_times[-1] - self._infer_times[0]
        return (len(self._infer_times) - 1) / span if span > 0 else 0.0

    def detect(self, frame: np.ndarray) -> tuple[dict, float]:
        """Returns (result, fps). Inside the throttle window the last result is reused."""
        with self._lock:
            now = time.monotonic()
            if self._last is not None and now - self._last_infer_at < MIN_INTERVAL_S:
                return {**self._last, "cached": True}, self.fps()
            self._last = self._infer(frame)
            self._last_infer_at = now
            self._infer_times.append(now)
            return {**self._last, "cached": False}, self.fps()

    def _infer(self, frame: np.ndarray) -> dict:
        height, width = frame.shape[:2]
        out: dict = {"keypoints": [], "box": None, "person_confidence": 0.0, "width": width, "height": height}
        result = self.model.predict(frame, imgsz=IMGSZ, verbose=False)[0]
        if result.boxes is None or len(result.boxes) == 0 or result.keypoints is None:
            return out
        best = int(result.boxes.conf.argmax())
        # Keypoints come back in the original frame's pixel coordinates: (17, 3) = x, y, confidence.
        points = result.keypoints.data[best].cpu().numpy()
        out["keypoints"] = [[round(float(x), 1), round(float(y), 1), round(float(c), 3)] for x, y, c in points]
        out["box"] = [round(float(v), 1) for v in result.boxes.xyxy[best].cpu().numpy()]
        out["person_confidence"] = round(float(result.boxes.conf[best]), 3)
        return out


class CsvLogger:
    """One CSV per server run, one row per /detect request (Labs 5-7 evidence)."""

    def __init__(self, log_dir: Path) -> None:
        log_dir.mkdir(parents=True, exist_ok=True)
        self.path = log_dir / f"session-{datetime.now():%Y%m%d-%H%M%S}.csv"
        self._start = time.monotonic()
        self._frame = 0
        self._lock = threading.Lock()
        # Create the header eagerly so /report is valid even before the first camera frame.
        pd.DataFrame(columns=CSV_COLUMNS).to_csv(self.path, index=False)

    def log(self, result: dict, fps: float, alert: str) -> None:
        with self._lock:
            self._frame += 1
            row = {
                "frame": self._frame,
                "t_s": round(time.monotonic() - self._start, 3),
                "fps": round(fps, 2),
                "confidence": result["person_confidence"],
                "bbox": json.dumps(result["box"]),
                "keypoints": json.dumps(result["keypoints"]),
                "alert": alert,
            }
            pd.DataFrame([row], columns=CSV_COLUMNS).to_csv(
                self.path, mode="a", header=False, index=False
            )


app = Flask(__name__, static_folder=None)
app.config["MAX_CONTENT_LENGTH"] = MAX_FRAME_BYTES
detector = Detector(MODEL_PATH)
logger = CsvLogger(LOG_DIR)


def read_frame() -> np.ndarray | None:
    """Accepts a raw JPEG body (Content-Type: image/jpeg) or a multipart field named `frame`."""
    upload = request.files.get("frame")
    data = upload.read() if upload else request.get_data()
    if not data:
        return None
    return cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)


@app.post("/detect")
def detect():
    if detector.model is None:
        return jsonify(error="model not loaded", detail=detector.error), 503
    frame = read_frame()
    if frame is None:
        return jsonify(error="expected a JPEG frame in the request body or a `frame` form field"), 400
    alert = request.args.get("alert", "")
    if not ALERT_PATTERN.match(alert):
        return jsonify(error="`alert` must be 0-128 characters of letters, digits, _ or ,"), 400

    result, fps = detector.detect(frame)
    logger.log(result, fps, alert)
    return jsonify({**result, "fps": round(fps, 2)})


@app.get("/report")
def session_report():
    """Render an HTML summary and inline SVG plots from this server run's CSV."""
    try:
        report = build_report_html(logger.path)
    except (OSError, ValueError) as exc:
        return jsonify(error="تعذّر إنشاء تقرير الجلسة", detail=str(exc)), 500
    # Set the charset explicitly so the Arabic report renders correctly in the browser.
    return Response(report, content_type="text/html; charset=utf-8")


@app.get("/session.csv")
def session_csv():
    """Download the raw per-frame telemetry for this server run."""
    try:
        return send_file(
            logger.path,
            mimetype="text/csv",
            as_attachment=True,
            download_name=logger.path.name,
            conditional=True,
        )
    except (OSError, HTTPException) as exc:
        return jsonify(error="تعذّر تنزيل سجل الجلسة", detail=str(exc)), 500


@app.get("/healthz")
def healthz():
    loaded = detector.model is not None
    body = {
        "status": "ok" if loaded else "model_unavailable",
        "model_loaded": loaded,
        "model": MODEL_PATH,
        "imgsz": IMGSZ,
        "max_fps": MAX_FPS,
        "csv": logger.path.name,
        "error": detector.error,
    }
    return jsonify(body), 200 if loaded else 503


@app.get("/")
@app.get("/<path:path>")
def frontend(path: str = "index.html"):
    if not DIST_DIR.is_dir():
        return jsonify(error="front end not built; run `pnpm build` first"), 404
    return send_from_directory(DIST_DIR, path)


if __name__ == "__main__":
    # Loopback by default: a tunnel (Kaggle) connects locally. Set HOST=0.0.0.0 only if you must.
    app.run(host=os.environ.get("HOST", "127.0.0.1"), port=int(os.environ.get("PORT", "8000")), threaded=True)
