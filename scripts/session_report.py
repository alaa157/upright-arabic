#!/usr/bin/env python3
"""Render a self-contained HTML report from one Flask YOLO session CSV."""

from __future__ import annotations

import argparse
import csv
import html
import json
import math
import sys
from collections import Counter
from pathlib import Path
from statistics import fmean
from typing import Any

REQUIRED_COLUMNS = {"frame", "t_s", "fps", "confidence", "bbox", "keypoints", "alert"}

# Alert wording mirrors src/i18n.ts (issueSlouch, issueSideLean, ...).
ALERT_LABELS: dict[str, str] = {
    "tooClose": "قريب جدًا من الشاشة",
    "headDown": "الرأس منخفض",
    "headTilt": "إمالة الرأس",
    "headForward": "الرأس مائل للأمام",
    "slouch": "انحناء الظهر",
    "shrug": "الكتفان مرتفعان",
    "sideLean": "ميل الجسم جانبًا",
    "blink": "تذكير بالرمش",
    "sitting": "جلوس طويل",
    "lookAway": "تذكير بالنظر بعيدًا",
}


def _alert_label(name: str) -> str:
    """Translate a stored alert name, escaping labels the app does not know."""
    return html.escape(ALERT_LABELS.get(name, name))


def _number(row: dict[str, str], key: str, default: float = 0.0) -> float:
    try:
        value = float(row.get(key, ""))
        return value if math.isfinite(value) else default
    except (TypeError, ValueError):
        return default


def _visible_keypoints(raw: str) -> int:
    try:
        points: Any = json.loads(raw or "[]")
    except (TypeError, json.JSONDecodeError):
        return 0
    if not isinstance(points, list):
        return 0
    visible = 0
    for point in points:
        if not isinstance(point, list) or len(point) < 3:
            continue
        try:
            x, y, confidence = map(float, point[:3])
        except (TypeError, ValueError):
            continue
        if all(math.isfinite(v) for v in (x, y, confidence)) and confidence >= 0.5:
            visible += 1
    return visible


def _load_rows(csv_path: Path) -> list[dict[str, Any]]:
    with csv_path.open("r", encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        columns = set(reader.fieldnames or [])
        missing = REQUIRED_COLUMNS - columns
        if missing:
            raise ValueError("CSV is missing required columns: " + ", ".join(sorted(missing)))

        rows: list[dict[str, Any]] = []
        for row in reader:
            alert_names = [
                name.strip()
                for name in (row.get("alert") or "").split(",")
                if name.strip() and name.strip().replace("_", "").isalnum()
            ]
            rows.append({
                "frame": int(_number(row, "frame")),
                "t_s": max(0.0, _number(row, "t_s")),
                "fps": max(0.0, _number(row, "fps")),
                "confidence": max(0.0, min(1.0, _number(row, "confidence"))),
                "visible_keypoints": _visible_keypoints(row.get("keypoints", "")),
                "alerts": alert_names,
            })
    return rows


def _chart(title: str, y_label: str, values: list[tuple[float, float]], maximum: float | None = None) -> str:
    width, height = 900, 260
    left, right, top, bottom = 62, 22, 38, 48
    plot_w, plot_h = width - left - right, height - top - bottom
    if not values:
        return (
            f'<section class="chart"><h2>{html.escape(title)}</h2>'
            '<div class="empty">لا توجد عينات إطارات في هذه الجلسة.</div></section>'
        )

    x_max = max((x for x, _ in values), default=1.0)
    x_max = max(x_max, 1.0)
    y_max = maximum if maximum is not None else max((y for _, y in values), default=1.0)
    y_max = max(y_max, 1e-6) * (1.08 if maximum is None else 1.0)

    def x_pos(value: float) -> float:
        return left + (value / x_max) * plot_w

    def y_pos(value: float) -> float:
        return top + plot_h - (max(0.0, value) / y_max) * plot_h

    grid: list[str] = []
    for tick in range(5):
        value = y_max * tick / 4
        y = y_pos(value)
        grid.append(
            f'<line x1="{left}" y1="{y:.1f}" x2="{width-right}" y2="{y:.1f}" class="grid"/>'
            f'<text x="{left-10}" y="{y+4:.1f}" text-anchor="end" class="axis">{value:.2f}</text>'
        )

    polyline = " ".join(f"{x_pos(x):.1f},{y_pos(y):.1f}" for x, y in values)
    start = values[0][0]
    end = values[-1][0]
    return f"""
<section class="chart">
  <h2>{html.escape(title)}</h2>
  <div dir="ltr">
    <svg viewBox="0 0 {width} {height}" role="img" aria-label="مخطط {html.escape(title)}">
      {''.join(grid)}
      <line x1="{left}" y1="{top}" x2="{left}" y2="{top+plot_h}" class="axis-line"/>
      <line x1="{left}" y1="{top+plot_h}" x2="{width-right}" y2="{top+plot_h}" class="axis-line"/>
      <polyline points="{polyline}" class="series"/>
      <text x="{left}" y="{height-12}" class="axis">{start:.1f} ث</text>
      <text x="{width-right}" y="{height-12}" text-anchor="end" class="axis">{end:.1f} ث</text>
      <text x="18" y="{top+plot_h/2:.1f}" transform="rotate(-90 18 {top+plot_h/2:.1f})" class="axis">{html.escape(y_label)}</text>
    </svg>
  </div>
</section>"""


def build_report_html(csv_path: Path) -> str:
    csv_path = Path(csv_path)
    rows = _load_rows(csv_path)
    frame_count = len(rows)
    duration = max((row["t_s"] for row in rows), default=0.0)
    detected = sum(1 for row in rows if row["visible_keypoints"] >= 5)
    fps_values = [row["fps"] for row in rows if row["fps"] > 0]
    confidence_values = [row["confidence"] for row in rows if row["visible_keypoints"] >= 5]
    keypoint_values = [row["visible_keypoints"] for row in rows]
    alerts = Counter(name for row in rows for name in row["alerts"])

    fps_avg = fmean(fps_values) if fps_values else 0.0
    conf_avg = fmean(confidence_values) if confidence_values else 0.0
    kp_avg = fmean(keypoint_values) if keypoint_values else 0.0
    detection_rate = (detected / frame_count * 100) if frame_count else 0.0

    fps_chart = _chart("معدل معالجة الإطارات", "إطار/ث", [(r["t_s"], r["fps"]) for r in rows])
    confidence_chart = _chart(
        "ثقة اكتشاف الشخص", "الثقة",
        [(r["t_s"], r["confidence"]) for r in rows if r["visible_keypoints"] >= 5],
        maximum=1.0,
    )
    alert_rows = "".join(
        f"<tr><td>{_alert_label(name)}</td><td>{count}</td></tr>"
        for name, count in sorted(alerts.items(), key=lambda item: (-item[1], item[0]))
    ) or '<tr><td colspan="2">لم تُرسل أي تنبيهات مع الإطارات</td></tr>'

    return f"""<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>مظبوط — تقرير الجلسة</title>
<style>
:root {{ color-scheme: light; font: 15px/1.6 "Noto Naskh Arabic", "Noto Sans Arabic", "Segoe UI", Tahoma, Arial, system-ui, sans-serif; color: #172033; background: #f4f6fa; }}
body {{ margin: 0; padding: 32px 18px 56px; }}
main {{ max-width: 1040px; margin: auto; }}
h1 {{ margin: 0 0 4px; font-size: 28px; }}
.sub {{ color: #5b6475; margin: 0 0 24px; }}
.cards {{ display: grid; grid-template-columns: repeat(auto-fit,minmax(160px,1fr)); gap: 12px; }}
.card,.chart,.alerts {{ background: white; border: 1px solid #e0e5ee; border-radius: 12px; padding: 16px; margin: 12px 0; }}
.metric {{ font-size: 27px; font-weight: 700; direction: ltr; unicode-bidi: isolate; }}
.label {{ color: #677287; font-size: 13px; }}
.chart h2,.alerts h2 {{ margin: 0 0 8px; font-size: 17px; }}
svg {{ width: 100%; height: auto; display: block; }}
.grid {{ stroke: #e8edf4; stroke-width: 1; }}
.axis-line {{ stroke: #8b95a7; stroke-width: 1; }}
.axis {{ fill: #687488; font-size: 11px; direction: ltr; unicode-bidi: isolate; }}
.series {{ fill: none; stroke: #3569b8; stroke-width: 2.5; stroke-linecap: round; stroke-linejoin: round; }}
table {{ width: 100%; border-collapse: collapse; }}
td,th {{ padding: 8px 10px; border-bottom: 1px solid #edf0f5; text-align: right; }}
.empty {{ color: #788397; padding: 32px; text-align: center; }}
footer {{ margin-top: 20px; color: #788397; font-size: 12px; }}
</style>
</head>
<body><main>
<h1>مظبوط — تقرير الجلسة</h1>
<p class="sub">المصدر: {html.escape(csv_path.name)} · مُنشأ من بيانات القياس المسجَّلة لكل إطار</p>
<div class="cards">
  <div class="card"><div class="metric">{frame_count:,}</div><div class="label">طلبات الإطارات</div></div>
  <div class="card"><div class="metric">{duration:.1f} ث</div><div class="label">مدة الجلسة</div></div>
  <div class="card"><div class="metric">{fps_avg:.2f}</div><div class="label">متوسط معدل معالجة الإطارات (إطار/ث)</div></div>
  <div class="card"><div class="metric">{detection_rate:.1f}%</div><div class="label">إطارات بها 5 نقاط جسم أو أكثر بثقة عالية</div></div>
  <div class="card"><div class="metric">{conf_avg:.3f}</div><div class="label">متوسط ثقة اكتشاف الشخص</div></div>
  <div class="card"><div class="metric">{kp_avg:.1f}/17</div><div class="label">متوسط نقاط الجسم الظاهرة</div></div>
</div>
{fps_chart}
{confidence_chart}
<section class="alerts">
  <h2>التنبيهات المسجَّلة</h2>
  <table><thead><tr><th>التنبيه</th><th>الإطارات</th></tr></thead><tbody>{alert_rows}</tbody></table>
</section>
<footer>يُؤخذ معدل معالجة الإطارات من معدل الاستدلال الجديد المُبطَّأ في الكاشف، وتُضمَّن النتائج المخزَّنة مؤقتًا في عدد الطلبات والإطارات.</footer>
</main></body></html>"""


def write_report(csv_path: Path, output_path: Path | None = None) -> Path:
    csv_path = Path(csv_path)
    if output_path is None:
        output_path = csv_path.with_name(csv_path.stem + "-report.html")
    output_path = Path(output_path)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(build_report_html(csv_path), encoding="utf-8")
    return output_path


class _ArabicArgumentParser(argparse.ArgumentParser):
    """Parser whose generated help and error text is Arabic too."""

    def format_usage(self) -> str:
        return super().format_usage().replace("usage:", "الاستخدام:", 1)

    def format_help(self) -> str:
        return super().format_help().replace("usage:", "الاستخدام:", 1)

    def error(self, message: str) -> None:
        self.print_usage(sys.stderr)
        self.exit(2, f"{self.prog}: خطأ: {message}\n")


def main() -> None:
    parser = _ArabicArgumentParser(
        description="إنشاء تقرير جلسة مستقل من ملف بيانات الجلسة.",
        add_help=False,
    )
    parser._positionals.title = "الحجج"
    parser._optionals.title = "الخيارات"
    parser.add_argument("-h", "--help", action="help", help="إظهار رسالة المساعدة والخروج")
    parser.add_argument("csv", nargs="?", type=Path, help="ملف بيانات الجلسة؛ الافتراضي هو أحدث ملف جلسة محفوظ محليًا")
    parser.add_argument("--output", type=Path, help="مسار ملف التقرير الناتج")
    args = parser.parse_args()

    csv_path = args.csv
    if csv_path is None:
        candidates = sorted(Path("logs").glob("session-*.csv"), key=lambda p: p.stat().st_mtime)
        if not candidates:
            parser.error("لم يُعثر على ملفات للجلسة؛ حدِّد مسار ملف الجلسة")
        csv_path = candidates[-1]

    output = write_report(csv_path, args.output)
    print(f"تم إنشاء التقرير في: {output.resolve()}")


if __name__ == "__main__":
    main()
