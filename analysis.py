"""Analyse a CBSE-style Class 10 mark sheet without exporting student records."""

import argparse
import base64
import json
import re
from pathlib import Path

import pandas as pd


ROOT = Path(__file__).resolve().parent
SAMPLE = ROOT / "examples" / "class10.csv"
WEIGHTS = {"A1": 8, "A2": 7, "B1": 6, "B2": 5, "C1": 4, "C2": 3, "D1": 2, "D2": 1, "E": 0}


def load_results(path):
    """Read the first sheet, preserving grade codes and repeated Grade headers."""
    path = Path(path)
    if path.suffix.lower() == ".xlsx":
        read = pd.read_excel
    elif path.suffix.lower() == ".csv":
        read = pd.read_csv
    else:
        raise ValueError("Choose an .xlsx workbook or a UTF-8 .csv file.")
    frame = read(path, keep_default_na=False, dtype=str)
    return frame.replace(r"^\s*$", pd.NA, regex=True).dropna(how="all")


def summarise(frame):
    """Pair each Grade column with the marks column immediately to its left."""
    if frame.empty:
        raise ValueError("There are no student rows to analyse.")
    headers = [str(col).strip() for col in frame.columns]
    grade_columns = [
        i for i, name in enumerate(headers)
        if re.fullmatch(r"Grade(?:\.\d+)?", name, re.IGNORECASE)
    ]
    if not grade_columns:
        raise ValueError("Expected a subject column followed by Grade, e.g. Science,Grade.")

    subjects = []
    for i in grade_columns:
        if i == 0 or i - 1 in grade_columns or headers[i - 1].startswith("Unnamed:"):
            raise ValueError(f"Column {i + 1} needs a subject heading immediately before it.")
        name = headers[i - 1]
        grades = frame.iloc[:, i].astype("string").str.strip().str.upper().fillna("")
        counts = grades.value_counts().reindex(WEIGHTS, fill_value=0).astype(int).tolist()
        graded = sum(counts)
        points = sum(count * weight for count, weight in zip(counts, WEIGHTS.values()))
        raw = frame.iloc[:, i - 1].astype("string").str.strip().fillna("")
        marks = pd.to_numeric(raw, errors="coerce")
        marks = marks[marks.between(0, 100)]
        subjects.append({
            "name": name,
            "counts": counts,
            "graded": graded,
            "index": round(100 * points / (max(WEIGHTS.values()) * graded), 2) if graded else None,
            "average": round(float(marks.mean()), 2) if len(marks) else None,
            "marked": len(marks),
            "invalidGrades": int(grades.ne("").sum()) - graded,
            "invalidMarks": int(raw.ne("").sum()) - len(marks),
        })
    return {"rows": len(frame), "weights": WEIGHTS, "subjects": subjects}


def student_sheet(frame):
    """Include only identity, outcome and paired subject columns in a private report."""
    keep = set()
    for i, column in enumerate(frame.columns):
        key = re.sub(r"[\W_]", "", str(column).lower())
        if key in {"roll", "rollno", "rollnumber", "studentid", "id", "name", "studentname",
                   "result", "best5percentage", "best5", "progresshistory"}:
            keep.add(i)
        if re.fullmatch(r"Grade(?:\.\d+)?", str(column).strip(), re.IGNORECASE):
            keep.update((i - 1, i))
    fields = frame.iloc[:, sorted(keep)].fillna("").astype(str)
    return [list(fields.columns), *fields.values.tolist()]


def render_report(summary=None, *, sample=False, students=None):
    """Build an empty upload page, or a report for an explicitly supplied sheet."""
    payload = {"weights": WEIGHTS} if summary is None else {**summary, "sample": sample, "sheet": students}
    data = json.dumps(payload, allow_nan=False).replace("<", r"\u003c")
    template = (ROOT / "report.html").read_text(encoding="utf-8")
    logo = base64.b64encode((ROOT / "kvs.svg").read_bytes()).decode("ascii")
    template = template.replace("{{KVS_LOGO}}", "data:image/svg+xml;base64," + logo)
    parsers = (ROOT / "vendor" / "parsers.min.js").read_text(encoding="utf-8")
    worker = (ROOT / "import-worker.js").read_text(encoding="utf-8")
    template = template.replace("{{IMPORT_WORKER}}", parsers + "\n" + worker)
    for asset in ("dashboard.css", "model.js", "dashboard.js", "student.js", "card.js", "vendor/pdf.min.js"):
        template = template.replace("{{" + asset + "}}", (ROOT / asset).read_text(encoding="utf-8"))
    return template.replace("{{REPORT_DATA}}", data)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("file", type=Path, nargs="?", help="Optional CSV or XLSX mark sheet to preload")
    parser.add_argument("-o", "--output", type=Path, default=Path("report/index.html"))
    parser.add_argument("--include-students", action="store_true",
                        help="Embed student identities and scores in a private local report")
    args = parser.parse_args()
    if args.output.suffix.lower() != ".html":
        parser.error("Use an .html output filename.")
    try:
        if args.file is None:
            html = render_report()
        else:
            frame = load_results(args.file)
            summary = summarise(frame)
            sample = args.file.resolve() == SAMPLE
            students = student_sheet(frame) if sample or args.include_students else None
            html = render_report(summary, sample=sample, students=students)
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(html, encoding="utf-8")
    except (ValueError, OSError) as error:
        parser.error(str(error))
    print(f"Saved Gradebook to {args.output}")


if __name__ == "__main__":
    main()
