import tempfile
import unittest
from pathlib import Path

import pandas as pd

from analysis import load_results, render_report, summarise


class ResultAnalysisTests(unittest.TestCase):
    def test_repeated_headers_and_optional_subjects(self):
        frame = pd.DataFrame(
            [
                ["First", 96, "A1", None, None, 78, "B1"],
                ["Second", None, None, 80, "B1", 91, "A1"],
                ["Third", None, None, 30, "E", 67, "B2"],
            ],
            columns=["Name", "Standard", "Grade", "Basic", "Grade", "Science", "Grade"],
        )
        with tempfile.TemporaryDirectory() as folder:
            for ext in ("csv", "xlsx"):
                with self.subTest(ext=ext):
                    path = Path(folder) / f"results.{ext}"
                    writer = frame.to_excel if ext == "xlsx" else frame.to_csv
                    writer(path, index=False)
                    report = summarise(load_results(path))
                    standard, basic, science = report["subjects"]
                    self.assertEqual(standard["index"], 100)
                    self.assertEqual(basic["index"], 37.5)
                    self.assertEqual(basic["average"], 55)
                    self.assertEqual(science["index"], 79.17)
                    self.assertEqual(science["counts"], [1, 0, 1, 1, 0, 0, 0, 0, 0])

    def test_grades_and_marks_are_validated_independently(self):
        frame = pd.DataFrame({
            "Science": ["0", "101", "AB", "", "100"],
            " Grade ": [" e ", "a2", "AB", None, "A1"],
        })
        subject = summarise(frame)["subjects"][0]
        self.assertEqual(subject["graded"], 3)
        self.assertEqual(subject["invalidGrades"], 1)
        self.assertEqual(subject["index"], 62.5)
        self.assertEqual(subject["invalidMarks"], 2)
        self.assertEqual(subject["average"], 50)

    def test_no_valid_scores_is_not_zero(self):
        missing = summarise(pd.DataFrame({"Hindi": [None], "Grade": [None]}))
        subject = missing["subjects"][0]
        self.assertIsNone(subject["index"])
        self.assertIsNone(subject["average"])

    def test_rejects_missing_subject_and_grade_columns(self):
        for columns in [["Grade"], ["English"], ["Maths", "Grade", "Grade.1"]]:
            with self.subTest(columns=columns), self.assertRaises(ValueError):
                summarise(pd.DataFrame([[""] * len(columns)], columns=columns))

    def test_report_excludes_personal_fields_and_escapes_headers(self):
        frame = pd.DataFrame({
            "Name": ["Example Person"], "Roll No": ["7654321"],
            "Music</script>": [85], "Grade": ["A2"],
        })
        html = render_report(summarise(frame))
        self.assertNotIn("Example Person", html)
        self.assertNotIn("7654321", html)
        self.assertNotIn("Music</script>", html)
        self.assertIn(r"Music\u003c/script>", html)


if __name__ == "__main__":
    unittest.main()
