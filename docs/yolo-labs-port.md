# YOLO + labs port — work plan

Branch: `yolo-labs-port` (created from `main`).

## Target architecture

```
browser camera -> canvas JPEG -> POST /detect -> Flask + yolov8n-pose.pt
    -> 17 COCO keypoints JSON -> metrics.ts -> judge.ts -> same Arabic RTL UI
```

The Arabic UI, i18n table (109 keys), CSS, alerts, gauges and calibration flow stay.
The perception layer now runs through the local Flask/YOLO service; browser frames are
sent to that service rather than processed with MediaPipe in the browser.

## Files that change

- `src/landmarkers.ts` — offscreen 640 px JPEG capture, `/healthz` readiness check and `/detect` POST.
- `src/metrics.ts` — COCO-17 metrics (0 nose, 1/2 eyes, 3/4 ears, 5/6 shoulders).
- `src/types.ts`, `src/overlay.ts` — YOLO keypoint and skeleton types.
- `src/main.ts` — non-blocking 120 ms UI tick; displays server inference FPS.
- `src/calibration.ts`, `src/signals.ts` — nullable pitch when the head/shoulder proxy is unavailable.
- `vite.config.ts` — dev proxy for `/detect` and `/healthz` to the local Flask service.
- `server.py` — Flask `/detect` and pandas CSV logging (issue 2).

## Files that remain unchanged

`judge.ts`, `alerts.ts`, `ui.ts`, `i18n.ts`, `style.css`, `storage.ts`, `theme.ts`,
`pip.ts`, `camera.ts`, and `index.html`.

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
- The browser-side `PostureJudge` sends the currently active issue IDs (for example, `slouch,sideLean`) on subsequent frame requests as `/detect?alert=...`. The CSV therefore records the issue names active at the time of each request; the report counts affected frames per issue, not unique alert events.

Measured on a CPU-only 4 GB machine: about 0.4 s per frame (roughly 2.3 fps). The 8 fps target assumes a GPU such as Kaggle's. The YOLO-derived scalar thresholds are calibrated and regression-tested in issue 7; the 2-minute
synthetic stability test is not a substitute for a real seated-camera capture.

## Browser transport (issue 3)

On start, the browser checks `GET /healthz` and refuses to begin if `model_loaded` is false.
Each 120 ms UI tick returns the latest successful server response immediately while a background
request captures the current video into an unattached canvas. The longest frame edge is capped
at 640 px, encoded with `toDataURL('image/jpeg', 0.7)`, and POSTed as a raw `image/jpeg` body
to `/detect`. Only one request is in flight at a time. A successful result is reused between
requests for up to three seconds; failed uploads never overwrite a good result.

The COCO-17 coordinates are scaled back to the video size before metrics/overlay use. The
backend-reported inference FPS is shown in the UI. Run `pnpm build` for the production bundle;
run `python server.py` to serve the bundle and same-origin detector API. For Vite development,
run the backend on port 8000 and start `pnpm dev` separately.

## COCO-17 metrics (issue 4)

`computeMetrics` maps the model's 17 points into the camera video's pixel space. Eye distance
(1/2) supplies `ipd` and roll; ears (3/4), shoulders (5/6) and nose (0) supply the calibrated
head/shoulder proxies; shoulders also provide width, tilt, midline, torso ratio, lateral offset
and head-forward ratio. Hip points (11/12) and the remaining body points are preserved in the
17-point array for the overlay. `faceHeight` uses nose-to-shoulder-midpoint distance, with a
face-only fallback when shoulders are not visible. Blink remains unavailable (`eyeClosed: null`).

Points below 0.5 confidence, non-finite points, and points outside the submitted frame are treated
as missing. Missing face anchors produce no frame metrics; missing shoulders disable shoulder
signals; missing ears make the head-down proxy `null` rather than substituting a fabricated angle.
The head-down proxy uses `atan2` over the nose-to-ear vertical offset and ear-to-shoulder
distance, so it is bounded and can be compared with the per-user calibration baseline.

Run `pnpm test:metrics` for the COCO index mapping, scale invariance, finite portable posture
signals, confidence/frame-boundary handling, missing-landmark fallbacks, and empty-frame cases.
These are deterministic synthetic-frame tests; verification against live YOLO output should be
performed with the real Flask backend and camera before merging.

## COCO-17 types and overlay (issue 5)

`FrameMetrics.points` is a 17-entry pixel-space array in the detector's COCO order (nose, eyes,
ears, shoulders, elbows, wrists, hips, knees, ankles); each entry may be `null` when that point
is missing or below the confidence threshold. `Overlay.draw` connects only edges whose endpoints
are both available, draws each visible point, and shows the shoulders-hidden note when either
shoulder is unavailable. `Issue`, `IssueState`, `Verdict`, and the calibration `Baseline` retain
their existing state-machine and persistence meanings; the only baseline field made nullable is
`pitch`, because the 2D head-down proxy can be unavailable.

Run `pnpm test` for both the COCO metric checks and the canvas-overlay regression checks. The
overlay tests exercise the real `Overlay` implementation with a recording canvas, covering the
complete 16-edge skeleton, missing points, missing shoulders, alarm coloring, and clearing an
empty frame.

## Session tick integration (issue 6)

`main.ts`'s 120 ms `tick()` reads the most recent successful detector result synchronously from
`Landmarkers.detect(video)`. It does not pass MediaPipe timestamps or gate processing on blink
frame rate. The remaining flow is preserved: calibration collects metrics, `PostureJudge.update`
handles posture and break state, the overlay/gauges/metrics render, and alert/log transitions are
updated. The FPS label uses the backend's throttled inference rate (`raw.fps`), not the UI timer rate.

Run `pnpm test:e2e` with Chromium available (`pnpm exec playwright install chromium`, or set
`CHROME_PATH` to an installed Chrome executable). The browser test starts Vite, supplies a fake
camera, and mocks the YOLO API. It verifies JPEG frame POSTs, the detector FPS label, calibration,
pause/camera release, resume, and the break countdown advancing. The 20-minute screen-time and
20-second break constants are shortened only in the test's intercepted config response; production
settings are unchanged.

## YOLO scalar thresholds (issue 7)

The v1 posture cutoffs are relative to the user's upright calibration, not absolute camera pixels:

- Slouch with shoulders: a 16% reduction in ear-to-shoulder / shoulder-width torso ratio.
- Slouch without shoulders: a nose drop of 50% of the calibrated nose-to-face-proxy distance.
- Side lean: a 16-degree shoulder-line change or a lateral nose shift of 0.20 shoulder widths.

The corresponding normalization constants live in `config.ts`; the existing enter/exit thresholds,
hysteresis and dwell durations in `RULES` are unchanged. `HEAD_PITCH_SIGN` is not needed because
the ear/nose/shoulder metric already returns a signed calibrated angle. Blink is dropped in v1, so
its former close/open blendshape thresholds and timer are removed; the dormant `blink` issue shape
continues to report no signal (`null`).

`pnpm test:thresholds` exercises the real `PostureJudge` and YOLO metric pipeline. It replays 120
seconds of deterministic small head/shoulder keypoint motion (with and without visible shoulders),
checks that no alarms fire, and confirms sustained slouch and side-lean inputs still cross their
thresholds after the existing dwell times. This is a synthetic stability regression, not an
empirical 2-minute camera session. The two local lab CSV traces available during this change were
only about 2–3 seconds long, so they are insufficient to establish real-world false-alarm rates;
record a full seated session on the target camera/backend before treating these defaults as final.

## Kaggle session report (issue 8)

`server.py` writes one row to `logs/session-<timestamp>.csv` for each `/detect` request. The
same-origin `GET /report` endpoint reads the current run's CSV and renders a self-contained HTML
summary with inline SVG plots for inference FPS and person confidence, plus frame count, duration,
detection coverage, and any alert labels supplied with requests. `GET /session.csv` downloads the
raw log. The report is in Arabic and laid out right-to-left (RTL); `/report` is served as
`text/html; charset=utf-8`. The report remains usable with an empty session and does not need a
plotting package.

For offline generation, run:

```bash
python scripts/session_report.py logs/session-<timestamp>.csv
```

The script writes `logs/session-<timestamp>-report.html`. Its CSV parser and chart output are
covered by `python -m unittest discover -s tests -p 'test_*.py'`.

The companion Kaggle deployment notebook is `alaa157/ai-colab-notebooks` →
`upright-posture-kaggle-webapp.ipynb`. It clones the merged `yolo-labs-port` branch, builds the
frontend, starts Flask/YOLO on the Kaggle runtime, and exposes the same-origin app through a
Cloudflare HTTPS quick tunnel. The printed root URL is the app; append `/report` or `/session.csv`
for session artifacts. The notebook requires Internet access and a Kaggle GPU accelerator. Quick
tunnel URLs rotate and are public while the notebook's keep-alive cell is running.

The integration acceptance requires a full camera session. A successful backend health check and
synthetic/short report test alone are not evidence of a real user session; keep the Kaggle notebook
running, use the shared HTTPS URL in Chrome with camera permission, and then inspect `/report` and
`/session.csv`.
