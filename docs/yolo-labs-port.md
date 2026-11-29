# YOLO + labs port — work plan

Branch: `yolo-labs-port` (created from `main`).

## Target architecture

```
browser camera -> canvas JPEG -> POST /detect -> Flask + yolov8n-pose.pt
    -> 17 COCO keypoints JSON -> metrics.ts -> judge.ts -> same Arabic RTL UI
```

The Arabic UI, i18n table (109 keys), CSS, alerts, gauges, calibration state and
Kaggle tunnel all stay. Only the perception layer changes.

## Files that change

- `src/landmarkers.ts` — replace MediaPipe Face/Pose Landmarker with a POST detector.
- `src/metrics.ts` — rewrite around COCO-17 indices (0 nose, 1/2 eyes, 3/4 ears, 5/6 shoulders).
- `src/types.ts`, `src/overlay.ts` — adapt landmark and overlay shapes.
- `src/main.ts` — rewire `tick()` and remove blink-rate gating.
- `src/config.ts` — retune thresholds.
- new Flask `server.py` with `/detect` and pandas CSV logging.

## Files that do NOT change

`judge.ts`, `calibration.ts`, `alerts.ts`, `ui.ts`, `i18n.ts`, `style.css`,
`storage.ts`, `theme.ts`, `pip.ts`, `signals.ts`, `camera.ts`, `index.html`.

## Check mapping

8 checks port cleanly (tooClose, headTilt, headForward, slouch, shrug, sideLean,
sitting, lookAway). Head down needs an ear/shoulder proxy. Blink has no COCO
equivalent and needs a product decision.

## Labs alignment

Labs 5-7: YOLO inference, reading conf/boxes/keypoints, filtering, pandas CSV,
frame loop with FPS and frame-to-time. Labs 1-4 remain background material.

## Decisions

### Issue 1: blink and head-down strategy

**Blink: dropped in v1.** COCO-17 has one point per eye, so there is no eye-closure signal.
`FrameMetrics.eyeClosed` is always `null` in the YOLO port.

- Rejected: keep MediaPipe FaceMesh only for blink. It keeps the wasm runtime and a model download,
  which is most of what this port removes.
- Rejected: fine-tune YOLOv8-pose with eyelid keypoints. It needs a labelled dataset and is out of
  scope for v1.

`'blink'` stays in the `Issue` union as a dormant member. `BlinkTimer` in `judge.ts` returns `null`
for a null `eyeClosed`, so the check never fires, and `judge.ts`, `ui.ts`, `storage.ts` and
`index.html` compile unchanged, as this plan requires.

Known wart: the UI still shows a blink toggle and an empty gauge. Removing them touches files this
plan marks as unchanged, so it is a follow-up to revisit after the `main.ts` rewiring (issue 6).

**Head down: ear/shoulder proxy, calibrated per user.** YOLO-pose has no 3D facial transformation
matrix, so `pitchFromMatrix` has no equivalent. `pitch` is derived from the 2D ear, nose and
shoulder keypoints in `metrics.ts` (issue 4). The per-user baseline cancels camera angle and seat
height. When the needed keypoints are missing, `pitch` is unavailable and the check stays silent
instead of inventing a value.

## Backend (issue 2)

`server.py` is a single-file Flask app. Setup is in `requirements.txt`; run it with `python server.py`
(binds `127.0.0.1:8000`; override with `HOST`, `PORT`, `MODEL_PATH`, `MAX_FPS`, `LOG_DIR`, `DIST_DIR`).
`yolov8n-pose.pt` is downloaded by Ultralytics on first start and is not committed.

- `POST /detect`: body is a raw JPEG (`Content-Type: image/jpeg`) or a multipart `frame` field. Optional
  `?alert=slouch,shrug` is logged to the CSV (letters, digits, `_` and `,` only). Returns
  `{keypoints: [[x, y, conf] x 17], box: [x1, y1, x2, y2] | null, person_confidence, width, height, fps, cached}`
  in the frame's pixel coordinates. With nobody in frame, `keypoints` is `[]` and `box` is `null`.
- `GET /healthz`: 200 with `model_loaded: true`, otherwise 503 with the load error.
- `GET /`: serves `dist/` (run `pnpm build` first), so a single tunnel origin covers everything.
- Inference runs at 640 px and is throttled to `MAX_FPS` (default 8); calls inside the window get the last
  result with `cached: true`. `fps` is the rate of fresh inferences only.
- `logs/session-<timestamp>.csv` gets one row per request: `frame, t_s, fps, confidence, bbox, keypoints, alert`.

Measured on a CPU-only 4 GB machine: about 0.4 s per frame (roughly 2.3 fps). The 8 fps target assumes a GPU
such as Kaggle's, so thresholds and dwell times in issue 7 should be tuned against real Kaggle frame rates.
