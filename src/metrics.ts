import type { RawDetection } from './landmarkers';
import type { FrameMetrics, Point, ShoulderMetrics } from './types';

const COCO = {
  nose: 0,
  leftEye: 1,
  rightEye: 2,
  leftEar: 3,
  rightEar: 4,
  leftShoulder: 5,
  rightShoulder: 6,
} as const;

const MIN_CONFIDENCE = 0.5;
const RAD_TO_DEG = 180 / Math.PI;

function dist(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function mid(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function lineTiltDeg(a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (dx === 0) return dy === 0 ? 0 : 90;
  return Math.atan(dy / dx) * RAD_TO_DEG;
}

/** Convert a confident detector point into the original camera/video pixel coordinate space. */
function toPoint(
  raw: RawDetection,
  index: number,
  width: number,
  height: number,
): Point | null {
  const landmark = raw.keypoints[index];
  if (
    !landmark ||
    landmark[2] < MIN_CONFIDENCE ||
    !Number.isFinite(landmark[0]) ||
    !Number.isFinite(landmark[1])
  ) return null;

  return {
    x: (landmark[0] / raw.width) * width,
    y: (landmark[1] / raw.height) * height,
  };
}

function shoulderMetrics(
  nose: Point,
  ipd: number,
  leftShoulder: Point,
  rightShoulder: Point,
  ears: [Point, Point] | null,
): { metrics: ShoulderMetrics; shoulders: [Point, Point] } | null {
  const shoulderWidth = dist(leftShoulder, rightShoulder);
  if (shoulderWidth <= 1) return null;
  const shoulderMid = mid(leftShoulder, rightShoulder);
  const head = ears ? mid(ears[0], ears[1]) : nose;

  return {
    metrics: {
      width: shoulderWidth,
      tilt: lineTiltDeg(leftShoulder, rightShoulder),
      midY: shoulderMid.y,
      torsoRatio: (shoulderMid.y - head.y) / shoulderWidth,
      headY: head.y,
      usesEars: ears !== null,
      lateral: (nose.x - shoulderMid.x) / shoulderWidth,
      headForward: ipd / shoulderWidth,
    },
    shoulders: [leftShoulder, rightShoulder],
  };
}

/**
 * Extracts posture measurements from the server's 17 COCO keypoints.
 * All returned coordinates are scaled back to the actual video size for overlay alignment.
 */
export function computeMetrics(raw: RawDetection, width: number, height: number): FrameMetrics | null {
  if (!raw.keypoints.length || width <= 0 || height <= 0) return null;

  const points = Array.from({ length: 17 }, (_, index) => toPoint(raw, index, width, height));
  const nose = points[COCO.nose];
  const leftEye = points[COCO.leftEye];
  const rightEye = points[COCO.rightEye];
  if (!nose || !leftEye || !rightEye) return null;

  const ipd = dist(leftEye, rightEye);
  if (ipd <= 1) return null;

  const leftEar = points[COCO.leftEar];
  const rightEar = points[COCO.rightEar];
  const ears: [Point, Point] | null = leftEar && rightEar ? [leftEar, rightEar] : null;
  const leftShoulder = points[COCO.leftShoulder];
  const rightShoulder = points[COCO.rightShoulder];
  const shoulders =
    leftShoulder && rightShoulder
      ? shoulderMetrics(nose, ipd, leftShoulder, rightShoulder, ears)
      : null;

  const earMid = ears ? mid(ears[0], ears[1]) : null;
  const shoulderMid = shoulders
    ? mid(shoulders.shoulders[0], shoulders.shoulders[1])
    : null;
  const pitch =
    earMid && shoulderMid && shoulderMid.y > earMid.y
      ? Math.atan2(nose.y - earMid.y, shoulderMid.y - earMid.y) * RAD_TO_DEG
      : null;

  const eyeMid = mid(leftEye, rightEye);
  const faceHeight = shoulderMid
    ? dist(nose, shoulderMid)
    : earMid
      ? dist(nose, earMid) * 2
      : dist(nose, eyeMid) * 2;
  if (!Number.isFinite(faceHeight) || faceHeight <= 1) return null;

  return {
    ipd,
    pitch,
    roll: lineTiltDeg(leftEye, rightEye),
    noseY: nose.y,
    faceHeight,
    eyeClosed: null,
    shoulders: shoulders?.metrics ?? null,
    points,
  };
}
