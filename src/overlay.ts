import { t } from './i18n';
import type { FrameMetrics, Point, Verdict } from './types';

const COLOR_OK = '#3ddc84';
const COLOR_BAD = '#ff4d4f';
const COLOR_MUTED = '#8a90a2';
const EDGES: ReadonlyArray<readonly [number, number]> = [
  [0, 1], [0, 2], [1, 3], [2, 4], [5, 6], [5, 7], [7, 9],
  [6, 8], [8, 10], [5, 11], [6, 12], [11, 12], [11, 13],
  [13, 15], [12, 14], [14, 16],
];

export class Overlay {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas context unavailable');
    this.ctx = ctx;
  }

  resize(width: number, height: number): void {
    this.canvas.width = width;
    this.canvas.height = height;
  }

  draw(metrics: FrameMetrics | null, verdict: Verdict | null): void {
    const { ctx, canvas } = this;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!metrics) return;

    const hasAlarm = verdict ? Object.values(verdict.issues).some((issue) => issue.active) : false;
    const color = hasAlarm ? COLOR_BAD : COLOR_OK;
    ctx.lineWidth = 2;
    for (const [from, to] of EDGES) {
      const a = metrics.points[from];
      const b = metrics.points[to];
      if (a && b) this.line(a, b, color);
    }
    for (const point of metrics.points) if (point) this.dot(point, color);
    if (!metrics.points[5] || !metrics.points[6]) this.note(t('shouldersHidden'));
  }

  private note(text: string): void {
    const { ctx, canvas } = this;
    ctx.save();
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.fillStyle = COLOR_MUTED;
    ctx.font = '12px ui-monospace, Menlo, monospace';
    ctx.fillText(text, 12, canvas.height - 12);
    ctx.restore();
  }

  private dot(point: Point, color: string): void {
    this.ctx.fillStyle = color;
    this.ctx.beginPath();
    this.ctx.arc(point.x, point.y, 4, 0, Math.PI * 2);
    this.ctx.fill();
  }

  private line(a: Point, b: Point, color: string): void {
    this.ctx.strokeStyle = color;
    this.ctx.beginPath();
    this.ctx.moveTo(a.x, a.y);
    this.ctx.lineTo(b.x, b.y);
    this.ctx.stroke();
  }
}
