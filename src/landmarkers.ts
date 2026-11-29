import { TICK_MS } from './config';
import type { Issue } from './types';

/** One COCO-17 keypoint: x/y in submitted-frame pixels and detector confidence. */
export type CocoKeypoint = [number, number, number];

/** JSON response returned by the Flask /detect endpoint. */
export interface RawDetection {
  keypoints: CocoKeypoint[];
  box: [number, number, number, number] | null;
  person_confidence: number;
  width: number;
  height: number;
  fps: number;
  cached: boolean;
}

interface HealthResponse {
  model_loaded?: boolean;
  error?: string | null;
}

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isDetection(value: unknown): value is RawDetection {
  if (typeof value !== 'object' || value === null) return false;
  const body = value as Record<string, unknown>;
  if (
    !Array.isArray(body.keypoints) ||
    !isNumber(body.person_confidence) ||
    !isNumber(body.width) ||
    !isNumber(body.height) ||
    !isNumber(body.fps) ||
    typeof body.cached !== 'boolean'
  ) return false;

  if (body.width <= 0 || body.height <= 0) return false;
  if (body.box !== null && (
    !Array.isArray(body.box) ||
    body.box.length !== 4 ||
    !body.box.every(isNumber)
  )) return false;

  if (body.keypoints.length !== 0 && body.keypoints.length !== 17) return false;
  return body.keypoints.every((point) =>
    Array.isArray(point) &&
    point.length === 3 &&
    isNumber(point[0]) &&
    isNumber(point[1]) &&
    isNumber(point[2])
  );
}

/**
 * Browser capture adapter for the YOLO backend.
 *
 * The 120 ms UI loop reads the latest successful response synchronously while this class
 * captures and uploads frames in the background. Slow inference therefore never blocks the UI.
 */
export class Landmarkers {
  readonly delegate = 'YOLO server';
  private readonly canvas = document.createElement('canvas');
  private readonly context: CanvasRenderingContext2D;
  private latest: RawDetection | null = null;
  private latestAt = 0;
  private requestPending = false;
  private lastRequestAt = 0;
  private activeAlerts: string[] = [];
  private errorValue: string | null = null;

  private constructor() {
    const context = this.canvas.getContext('2d');
    if (!context) throw new Error('Offscreen 2D canvas context unavailable');
    this.context = context;
  }

  get lastError(): string | null {
    return this.errorValue;
  }

  /** Attach the currently active browser-side posture checks to the next frame upload. */
  setAlerts(issues: readonly Issue[]): void {
    this.activeAlerts = [...new Set(issues)];
  }

  /** Fail early with a useful message when the local Flask/YOLO server is unavailable. */
  static async load(onAttempt: (delegate: string) => void): Promise<Landmarkers> {
    onAttempt('YOLO server');
    let response: Response;
    try {
      response = await fetch('/healthz', { headers: { Accept: 'application/json' } });
    } catch {
      throw new Error('Cannot reach the YOLO server at /healthz. Start server.py and open its URL.');
    }

    const health = (await response.json().catch(() => ({}))) as HealthResponse;
    if (!response.ok || health.model_loaded !== true) {
      const detail = typeof health.error === 'string' ? ': ' + health.error : '';
      throw new Error('YOLO server is not ready (GET /healthz returned ' + response.status + ')' + detail);
    }
    return new Landmarkers();
  }

  /**
   * Returns the last good frame immediately and starts a background POST when the previous
   * request has completed. A failed request never replaces a successful result with empty data.
   */
  detect(video: HTMLVideoElement): RawDetection | null {
    const now = performance.now();
    if (
      video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
      video.videoWidth > 0 &&
      video.videoHeight > 0 &&
      !this.requestPending &&
      now - this.lastRequestAt >= TICK_MS
    ) {
      this.lastRequestAt = now;
      this.requestPending = true;
      void this.postFrame(video);
    }
    return this.latest && now - this.latestAt <= 3000 ? this.latest : null;
  }

  private async postFrame(video: HTMLVideoElement): Promise<void> {
    try {
      // Preserve the camera aspect ratio while limiting the longest edge to 640 pixels.
      const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
      const width = Math.max(1, Math.round(video.videoWidth * scale));
      const height = Math.max(1, Math.round(video.videoHeight * scale));
      this.canvas.width = width;
      this.canvas.height = height;
      this.context.drawImage(video, 0, 0, width, height);

      const dataUrl = this.canvas.toDataURL('image/jpeg', 0.7);
      const jpeg = await fetch(dataUrl).then((result) => result.blob());
      const query = this.activeAlerts.length
        ? '?alert=' + encodeURIComponent(this.activeAlerts.join(','))
        : '';
      const response = await fetch('/detect' + query, {
        method: 'POST',
        headers: { 'Content-Type': 'image/jpeg', Accept: 'application/json' },
        body: jpeg,
      });
      if (!response.ok) {
        const detail = await response.text().catch(() => '');
        throw new Error('POST /detect failed (' + response.status + ')' + (detail ? ': ' + detail : ''));
      }

      const payload: unknown = await response.json();
      if (!isDetection(payload)) throw new Error('POST /detect returned an invalid YOLO response');
      this.latest = payload;
      this.latestAt = performance.now();
      this.errorValue = null;
    } catch (error) {
      this.errorValue = error instanceof Error ? error.message : String(error);
      console.warn('YOLO frame detection failed; retaining the last successful result', error);
    } finally {
      this.requestPending = false;
    }
  }
}
