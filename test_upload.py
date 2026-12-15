"""Exercise the rendered offline report using synthetic, multi-sheet results."""

import os
import tempfile
import unittest
from pathlib import Path

import pandas as pd

from analysis import render_report, student_sheet, summarise

try:
    from playwright.sync_api import expect, sync_playwright
except ImportError:
    sync_playwright = None


@unittest.skipUnless(sync_playwright, "Install playwright to test browser imports")
class BrowserImportTests(unittest.TestCase):
    def test_student_history_matching_export_and_pdf(self):
        with tempfile.TemporaryDirectory() as folder, sync_playwright() as playwright:
            root = Path(folder)
            path = root / "students.html"
            frame = pd.DataFrame({
                "Name": ["Alex", "Bea", "Cam", "Dan"], "Roll No": ["01", "02", "03", "04"],
                "Science": ["80", "90", "65", "77"], "Grade": ["A2", "A1", "B2", "B1"],
                "Maths": ["25", "", "80", "93"], "Grade.1": ["D2", "", "A2", "A1"],
            })
            path.write_text(render_report(summarise(frame), students=student_sheet(frame)), encoding="utf-8")
            browser = playwright.chromium.launch(channel=os.getenv("BROWSER_CHANNEL"))
            page = browser.new_page(offline=True)
            page.set_default_timeout(7000)
            page.goto(path.as_uri())
            page.click("#studentTab")
            page.click("#pastClass")
            page.fill("#examName", "Midterm")
            page.fill("#examDate", "2024-07-01")
            # Reordered students, duplicate ID, name mismatch, one subject only.
            page.set_input_files("#examFile", {
                "name": "midterm.csv", "mimeType": "text/csv",
                "buffer": (b"Roll No,Name,Science,Grade\n02,Bea,95,A1\n01,Alex,60,B2\n"
                           b"03,Cam,75,B1\n03,Cam,52,C2\n04,Someone else,99,A1\n"),
            })
            page.click("#saveExam")
            expect(page.locator("#examNotice")).to_contain_text("2 of 4")
            page.locator("#people tbody button").first.click()
            page.select_option("#benchmark", label="Bea · 02")
            page.click("#gap")
            expect(page.locator("#peerSummary")).to_contain_text("-10 points")
            expect(page.locator("#scores .scoreValue").last).to_have_text("—")
            page.click("[aria-controls=planView]")
            expect(page.locator(".advice").first).to_contain_text("8 points to the pass mark")
            page.click("[aria-controls=progressView]")
            expect(page.locator("#trendSummary")).to_contain_text("+20 points")
            page.click("#pastStudent")
            page.fill("#examName", "Pre-board")
            page.fill("#examDate", "2024-10-01")
            page.locator("#priorMarks input").first.fill("72")
            page.locator("#priorMarks input").last.fill("0")
            page.click("#saveExam")
            page.select_option("#trendSubject", label="Maths")
            expect(page.locator("#trendSummary")).to_contain_text("+25 points")
            with page.expect_download() as download:
                page.click("#downloadCard")
            self.assertTrue(download.value.path().read_bytes().startswith(b"%PDF-"))
            page.click("#profile .close")
            with page.expect_download() as download:
                page.click("#studentCSV")
            csv_path = root / "saved.csv"
            download.value.save_as(csv_path)
            page.set_input_files("#file", csv_path)
            expect(page.locator("#sample")).to_have_text("saved.csv")
            self.assertEqual(page.evaluate("students.map(p => p.history.length)"), [2, 1, 0, 0])
            self.assertEqual(page.evaluate("students[0].history[1].marks"), [72, 0])
            browser.close()

    def test_students_charts_and_edits(self):
        with tempfile.TemporaryDirectory() as folder, sync_playwright() as playwright:
            path = Path(folder) / "report.html"
            frame = pd.DataFrame({
                "Name": ["Alex", "Bea", "Cam"], "Roll No": ["01", "02", "03"],
                "English": ["100", "80", ""], "Grade": ["A1", "A2", ""],
                "Science": ["90", "70", "50"], "Grade.1": ["A1", "B2", "C2"],
            })
            path.write_text(render_report(summarise(frame), students=student_sheet(frame)), encoding="utf-8")
            browser = playwright.chromium.launch(channel=os.getenv("BROWSER_CHANNEL"))
            page = browser.new_page(offline=True)
            page.set_default_timeout(5000)
            page.goto(path.as_uri())
            page.locator(".column").first.click()
            expect(page.locator("#matches")).to_contain_text("1 of 3")
            page.click("#analyse")
            expect(page.locator("#average")).to_have_text("100.00")
            page.click("#whole")
            page.click("#studentTab")
            page.fill("#search", "02")
            page.click("#people tbody button")
            expect(page.locator("#personName")).to_have_text("Bea")
            expect(page.locator("#indicators")).to_contain_text("75.00")
            page.select_option("#benchmark", label="Alex · 01")
            expect(page.locator("#scores small").first).to_have_text("100 · A1")
            page.click("#edit")
            page.get_by_label("Science marks").fill("100")
            page.get_by_label("Science grade").select_option("A1")
            page.get_by_text("Save student").click()
            expect(page.locator("#indicators")).to_contain_text("90.00")
            page.locator(".scoreRow").last.click()
            expect(page.locator("#average")).to_have_text("80.00")
            page.click("#customize")
            page.fill("#pass", "85")
            page.get_by_label("Show English").uncheck()
            page.get_by_label("A1 weight").fill("10")
            page.get_by_text("Apply changes").click()
            expect(page.locator("#subject option")).to_have_count(1)
            expect(page.locator("#index")).to_have_text("76.67")
            page.select_option("#metric", "pass")
            expect(page.locator("#subjects b")).to_have_text("66.7%")
            page.select_option("#groupBy", "marks")
            page.select_option("#style", "donut")
            page.locator(".legend button").last.click()
            expect(page.locator("#matches")).to_contain_text("2 of 3")
            page.click("#reset")
            page.select_option("#subject", label="Science")
            expect(page.locator("#average")).to_have_text("70.00")
            browser.close()

    def test_local_uploads_and_reset(self):
        with tempfile.TemporaryDirectory() as folder, sync_playwright() as playwright:
            root = Path(folder)
            page_path = root / "index.html"
            page_path.write_text(render_report(), encoding="utf-8")
            frame = pd.DataFrame(
                [["Doe, A", 0, "e", None, None], ["Doe, B", None, None, 87, " A2 "]],
                columns=["Name", "Basic", "Grade", "Standard", "Grade"],
            )
            frame.to_csv(root / "class.csv", index=False)
            with pd.ExcelWriter(root / "class.xlsx", engine="openpyxl") as writer:
                frame.to_excel(writer, index=False, sheet_name="Combined")
                frame.iloc[:1].to_excel(writer, index=False, sheet_name="Basic")

            browser = playwright.chromium.launch(channel=os.getenv("BROWSER_CHANNEL"))
            page = browser.new_page(offline=True)
            page.goto(page_path.as_uri())
            expect(page.locator("#welcome")).to_be_visible()
            expect(page.locator("#dashboard")).to_be_hidden()
            self.assertEqual(page.evaluate("Object.keys(initial)"), ["weights"])
            page.set_input_files("#file", {
                "name": "bad.csv", "mimeType": "text/csv", "buffer": b"ID,Score\n1,54",
            })
            expect(page.locator("#status")).to_contain_text("No Grade columns")
            expect(page.locator("#status")).not_to_contain_text("previous report")
            expect(page.locator("#dashboard")).to_be_hidden()
            for name in ["class.xlsx", "class.csv", "class.csv"]:
                with page.expect_file_chooser() as picker:
                    page.click("#upload")
                picker.value.set_files(root / name)
                expect(page.locator("#upload")).to_be_enabled()
                expect(page.locator("#sample")).to_have_text(name)
                self.assertEqual(page.evaluate("({rows, weights, subjects})"), summarise(frame))
                page.select_option("#subject", label="Standard")
                expect(page.locator("#index")).to_have_text("87.50")
                self.assertNotIn("Doe", page.locator("body").inner_text())
                page.fill("#search", "Doe, B")
                page.press("#search", "Enter")
                expect(page.locator("#profile")).to_be_visible()
                expect(page.locator("#personName")).to_have_text("Doe, B")
                page.click("#profile .close")
                page.click("#overviewTab")

            page.set_input_files("#file", {
                "name": "bad.csv", "mimeType": "text/csv", "buffer": b"ID,Score\n1,54",
            })
            expect(page.locator("#status")).to_contain_text("No Grade columns")
            expect(page.locator("#index")).to_have_text("87.50")
            page.click("#reset")
            expect(page.locator("#welcome")).to_be_visible()
            expect(page.locator("#dashboard")).to_be_hidden()
            self.assertEqual(page.evaluate("[students.length,rows,matches.length,person]"), [0,0,0,None])
            self.assertNotIn("Doe, B", page.content())
            browser.close()
