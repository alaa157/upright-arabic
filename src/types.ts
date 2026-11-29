/** Posture problems the demo can flag. */
export type Issue =
  | 'tooClose'
  | 'headDown'
  | 'headTilt'
  | 'headForward'
  | 'slouch'
  | 'shrug'
  | 'sideLean'
  /** Dormant in the YOLO port: COCO-17 has no eye-closure signal, so this never fires. */
  | 'blink'
  | 'sitting'
  | 'lookAway';

/** Hysteresis + dwell-time rule for one issue (see config.ts). */
export interface IssueRule {
  enter: number;
  exit: number;
  enterMs: number;
  exitMs: number;
}

export type Sensitivity = 'low' | 'normal' | 'high';

export interface Point {
  x: number;
  y: number;
}

/** Shoulder-based measurements; only available when both shoulders are in frame. */
export interface ShoulderMetrics {
  width: number;
  tilt: number;
  midY: number;
  torsoRatio: number;
  headY: number;
  usesEars: boolean;
  lateral: number;
  headForward: number;
}

/** Scale-free posture measurements extracted from one YOLO COCO-17 frame. */
export interface FrameMetrics {
  ipd: number;
  /** Ear/nose-to-shoulder proxy; null when the required keypoints are not visible. */
  pitch: number | null;
  roll: number;
  noseY: number;
  faceHeight: number;
  /** COCO-17 has no eye-closure output. */
  eyeClosed: number | null;
  shoulders: ShoulderMetrics | null;
  /** Pixel-space COCO-17 points for the overlay; null means low confidence or missing. */
  points: Array<Point | null>;
}

/** Per-user reference values captured while sitting upright. */
export interface Baseline {
  ipd: number;
  pitch: number | null;
  roll: number;
  noseY: number;
  faceHeight: number;
  shoulders: ShoulderMetrics | null;
  createdAt: number;
}

export interface IssueState {
  value: number | null;
  threshold: number;
  active: boolean;
  activeSince: number | null;
}

export interface Verdict {
  issues: Record<Issue, IssueState>;
  alarm: boolean;
  severity: number;
  breakLeftMs: number | null;
}
