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
