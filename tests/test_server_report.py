"""Flask-level checks for the Arabic session-report endpoints.

The YOLO model is stubbed before importing ``server`` so importing the app never
downloads weights. If the interpreter lacks Flask (e.g. the system ``python3``),
the tests skip instead of breaking the existing unittest discovery run.
"""

import sys
import unittest
from unittest import mock

try:
    import flask  # noqa: F401 - import probe only
except ImportError:
    flask = None

if flask is not None:
    fake_ultralytics = mock.MagicMock()
    fake_ultralytics.YOLO.side_effect = RuntimeError("model disabled in tests")
    with mock.patch.dict(sys.modules, {"ultralytics": fake_ultralytics}):
        import server
else:
    server = None


@unittest.skipIf(server is None, "Flask is not installed; run with .venv/bin/python")
class ServerReportTests(unittest.TestCase):
    def setUp(self):
        server.app.config["TESTING"] = True
        self.client = server.app.test_client()

    def test_report_returns_utf8_html(self):
        response = self.client.get("/report")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.content_type, "text/html; charset=utf-8")
        self.assertIn("<html", response.get_data(as_text=True))

    def test_report_error_is_arabic_json(self):
        with mock.patch.object(server, "build_report_html", side_effect=ValueError("bad csv")):
            response = self.client.get("/report")
        self.assertEqual(response.status_code, 500)
        body = response.get_json()
        self.assertEqual(set(body), {"error", "detail"})
        self.assertRegex(body["error"], r"[\u0600-\u06ff]")
        self.assertEqual(body["detail"], "bad csv")

    def test_detect_records_alert_names_from_query_parameter(self):
        detection = {
            "keypoints": [], "box": None, "person_confidence": 0.0,
            "width": 640, "height": 480,
        }
        with (
            mock.patch.object(server.detector, "model", object()),
            mock.patch.object(server, "read_frame", return_value=object()),
            mock.patch.object(server.detector, "detect", return_value=(detection, 4.0)),
            mock.patch.object(server.logger, "log") as log,
        ):
            response = self.client.post(
                "/detect?alert=slouch%2CsideLean",
                data=b"fake-jpeg",
                content_type="image/jpeg",
            )
        self.assertEqual(response.status_code, 200)
        log.assert_called_once_with(detection, 4.0, "slouch,sideLean")

    def test_detect_rejects_alert_values_longer_than_128_characters(self):
        with (
            mock.patch.object(server.detector, "model", object()),
            mock.patch.object(server, "read_frame", return_value=object()),
        ):
            response = self.client.post("/detect?alert=" + "a" * 129, data=b"fake", content_type="image/jpeg")
        self.assertEqual(response.status_code, 400)
        self.assertIn("alert", response.get_json()["error"])

    def test_session_csv_downloads_the_log(self):
        response = self.client.get("/session.csv")
        try:
            self.assertEqual(response.status_code, 200)
            self.assertIn("text/csv", response.content_type)
        finally:
            response.close()

    def test_session_csv_error_is_arabic_json(self):
        with mock.patch.object(server, "send_file", side_effect=OSError("missing log")):
            response = self.client.get("/session.csv")
        self.assertEqual(response.status_code, 500)
        body = response.get_json()
        self.assertEqual(set(body), {"error", "detail"})
        self.assertRegex(body["error"], r"[\u0600-\u06ff]")
        self.assertEqual(body["detail"], "missing log")

    def test_healthz_keeps_its_machine_readable_keys(self):
        response = self.client.get("/healthz")
        self.assertIn(response.status_code, (200, 503))
        body = response.get_json()
        self.assertEqual(
            set(body),
            {"status", "model_loaded", "model", "imgsz", "max_fps", "csv", "error"},
        )


if __name__ == "__main__":
    unittest.main()
