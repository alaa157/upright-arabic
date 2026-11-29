import csv
import json
import tempfile
import unittest
from pathlib import Path

from scripts.session_report import build_report_html, write_report


COLUMNS = ["frame", "t_s", "fps", "confidence", "bbox", "keypoints", "alert"]
POINTS = [[float(i), float(i), 0.9] for i in range(17)]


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
            self.assertIn("3.5s", report)
            self.assertIn("7.80", report)
            self.assertIn("100.0%", report)
            self.assertIn("slouch", report)
            self.assertIn("sideLean", report)
            self.assertIn("<svg", report)
            self.assertIn('class="series"', report)

    def test_empty_session_renders_without_chart_errors(self):
        with tempfile.TemporaryDirectory() as directory:
            path = self.make_csv(Path(directory), [])
            report = build_report_html(path)
            self.assertIn("0.0s", report)
            self.assertIn("No frame samples", report)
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
            self.assertIn("YOLO session report", output.read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
