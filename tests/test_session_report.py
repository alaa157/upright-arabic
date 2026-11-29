import csv
import html
import json
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from scripts.session_report import _alert_label, build_report_html, write_report


COLUMNS = ["frame", "t_s", "fps", "confidence", "bbox", "keypoints", "alert"]
POINTS = [[float(i), float(i), 0.9] for i in range(17)]
ALERT_WORDING = {
    "tooClose": "قريب جدًا من الشاشة",
    "headDown": "الرأس منخفض",
    "headTilt": "إمالة الرأس",
    "slouch": "انحناء الظهر",
    "sideLean": "ميل الجسم جانبًا",
    "shrug": "الكتفان مرتفعان",
    "headForward": "الرأس مائل للأمام",
    "blink": "تذكير بالرمش",
    "sitting": "جلوس طويل",
    "lookAway": "تذكير بالنظر بعيدًا",
}


def visible_text(report: str) -> str:
    """Rough extraction of user-visible text, without markup or CSS."""
    without_style = re.sub(r"<style\b.*?</style>", "", report, flags=re.S | re.I)
    without_tags = re.sub(r"<[^>]+>", " ", without_style)
    return html.unescape(without_tags)


class SessionReportTests(unittest.TestCase):
    def make_csv(self, directory: Path, rows: list[dict[str, object]]) -> Path:
        path = directory / "session-test.csv"
        with path.open("w", encoding="utf-8", newline="") as handle:
            writer = csv.DictWriter(handle, fieldnames=COLUMNS)
            writer.writeheader()
            writer.writerows(rows)
        return path

    def test_report_summarizes_frames_detection_and_alerts(self):
        with tempfile.TemporaryDirectory() as directory:
            path = self.make_csv(Path(directory), [
                {"frame": 1, "t_s": 0.2, "fps": 0, "confidence": 0.91, "bbox": "[]", "keypoints": json.dumps(POINTS), "alert": "slouch"},
                {"frame": 2, "t_s": 3.5, "fps": 7.8, "confidence": 0.82, "bbox": "[]", "keypoints": json.dumps(POINTS), "alert": "slouch,sideLean"},
            ])
            report = build_report_html(path)
            self.assertIn("2", report)
            self.assertIn("3.5 ث", report)
            self.assertIn("7.80", report)
            self.assertIn("100.0%", report)
            self.assertIn("انحناء الظهر", report)
            self.assertIn("ميل الجسم جانبًا", report)
            self.assertIn("<svg", report)
            self.assertIn('class="series"', report)

    def test_report_is_arabic_rtl_and_self_contained(self):
        with tempfile.TemporaryDirectory() as directory:
            path = self.make_csv(Path(directory), [
                {"frame": 1, "t_s": 1.0, "fps": 5, "confidence": 0.9, "bbox": "[]",
                 "keypoints": json.dumps(POINTS), "alert": ""},
            ])
            report = build_report_html(path)
            self.assertIn('<html lang="ar" dir="rtl">', report)
            self.assertIn("<title>مظبوط — تقرير الجلسة</title>", report)
            self.assertIn('dir="ltr"', report)
            self.assertIn("Tahoma", report)
            self.assertNotIn('lang="en"', report)
            self.assertNotIn("fonts.googleapis", report)
            self.assertNotIn("@import", report)

            # Only numbers, the CSV file name and CSV column names may be Latin.
            text = visible_text(report).replace("session-test.csv", "")
            self.assertNotRegex(text, r"[A-Za-z]")

    def test_alert_labels_use_app_wording(self):
        with tempfile.TemporaryDirectory() as directory:
            path = self.make_csv(Path(directory), [
                {"frame": 1, "t_s": 1.0, "fps": 5, "confidence": 0.9, "bbox": "[]",
                 "keypoints": json.dumps(POINTS), "alert": ",".join(ALERT_WORDING)},
            ])
            report = build_report_html(path)
            for label, arabic in ALERT_WORDING.items():
                with self.subTest(label=label):
                    self.assertIn(arabic, report)
                    self.assertNotIn(f">{label}<", report)

    def test_unknown_alert_label_is_kept_and_escaped(self):
        self.assertEqual(_alert_label("mystery_alert"), "mystery_alert")
        self.assertEqual(
            _alert_label("<script>alert(1)</script>"),
            "&lt;script&gt;alert(1)&lt;/script&gt;",
        )
        with tempfile.TemporaryDirectory() as directory:
            path = self.make_csv(Path(directory), [
                {"frame": 1, "t_s": 1.0, "fps": 5, "confidence": 0.9, "bbox": "[]",
                 "keypoints": json.dumps(POINTS), "alert": "mystery_alert,slouch"},
            ])
            report = build_report_html(path)
            self.assertIn("mystery_alert", report)
            self.assertIn("انحناء الظهر", report)

    def test_empty_session_renders_arabic_empty_state(self):
        with tempfile.TemporaryDirectory() as directory:
            path = self.make_csv(Path(directory), [])
            report = build_report_html(path)
            self.assertIn("0.0 ث", report)
            self.assertIn("لا توجد عينات إطارات في هذه الجلسة.", report)
            self.assertIn("لم تُرسل أي تنبيهات مع الإطارات", report)
            self.assertIn("0.0%", report)

    def test_bad_keypoint_json_is_treated_as_no_detection(self):
        with tempfile.TemporaryDirectory() as directory:
            path = self.make_csv(Path(directory), [
                {"frame": 1, "t_s": 2, "fps": 1, "confidence": 0.99, "bbox": "[]", "keypoints": "not-json", "alert": ""},
            ])
            report = build_report_html(path)
            self.assertIn("0.0%", report)
            self.assertIn("0.000", report)

    def test_write_report_creates_html_next_to_csv_by_default(self):
        with tempfile.TemporaryDirectory() as directory:
            path = self.make_csv(Path(directory), [])
            output = write_report(path)
            self.assertEqual(output.name, "session-test-report.html")
            self.assertTrue(output.is_file())
            self.assertIn("مظبوط — تقرير الجلسة", output.read_text(encoding="utf-8"))

    def test_cli_messages_are_arabic(self):
        script = Path(__file__).resolve().parents[1] / "scripts" / "session_report.py"
        help_result = subprocess.run(
            [sys.executable, str(script), "--help"],
            capture_output=True, text=True, cwd=script.parents[1],
        )
        self.assertEqual(help_result.returncode, 0, help_result.stderr)
        self.assertIn("إنشاء تقرير جلسة مستقل", help_result.stdout)
        self.assertIn("مسار ملف التقرير الناتج", help_result.stdout)
        self.assertIn("إظهار رسالة المساعدة والخروج", help_result.stdout)

        with tempfile.TemporaryDirectory() as directory:
            path = self.make_csv(Path(directory), [])
            result = subprocess.run(
                [sys.executable, str(script), str(path)],
                capture_output=True, text=True, cwd=script.parents[1],
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("تم إنشاء التقرير في:", result.stdout)
            self.assertIn("مظبوط — تقرير الجلسة", path.with_name("session-test-report.html").read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
