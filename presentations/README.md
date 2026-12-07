# UPRIGHT — Project Overview Presentation

This folder contains the five-slide academic overview deck for the UPRIGHT project.

## Files

- `upright-project-overview.pptx` — editable PowerPoint deck (16:9, five slides).
- `upright-project-overview.pdf` — PDF export for quick viewing and sharing.
- `build_deck.py` — source script used to generate the deck with python-pptx.

## Slide storyline

1. **UPRIGHT** — project vision and one-line value proposition.
2. **The problem** — unnoticed posture drift, long uninterrupted sessions, and screen-related eye habits.
3. **The solution** — personalized calibration, real-time analysis, and reminders.
4. **How it works** — webcam → MediaPipe → metrics → personal baseline → feedback; browser-side processing.
5. **Value & roadmap** — personalization, broad awareness, privacy-first design, Arabic-first experience, and validation priorities.

## Technical facts checked against the repository

- Face and pose analysis use MediaPipe Tasks Vision.
- The application uses Face Landmarker and Pose Landmarker in video mode.
- The app prefers GPU execution and falls back to CPU.
- The calibration window is three seconds.
- The application computes posture-related measurements relative to a per-user baseline.
- Camera analysis is performed in the browser; the baseline is stored in browser LocalStorage.

## Research and technical references

- [MediaPipe Pose Landmarker — Google AI Edge](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker)
- [MediaPipe Face Landmarker — Google AI Edge](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker)
- [MediaPipe Web setup guide — Google AI Edge](https://developers.google.com/edge/mediapipe/solutions/setup_web)

## Presentation caveats

- The posture dashboard on slide 3 is an illustrative concept, not a screenshot of the running application.
- The roadmap on slide 5 contains proposed validation work, not completed capabilities.
- UPRIGHT is presented as a wellness and awareness aid, not a medical diagnostic or treatment product.
- Detection accuracy and real-world user outcomes should be evaluated before making efficacy claims.
