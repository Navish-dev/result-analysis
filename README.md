# KV Gradebook · CBSE Class 10 result analysis

Turn an Excel or CSV mark sheet into an interactive class dashboard. Select a grade to see who earned it, open an individual report, and compare that student's marks with a classmate or the class average.

**[Explore the live demo](https://navish-dev.github.io/result-analysis/)** · [Read the notebook](Result%20analysis.ipynb) · [Get the sample CSV](examples/class10.csv)

[![Gradebook dashboard showing Science results for 60 synthetic students and a comparison across seven subjects](examples/dashboard.png)](https://navish-dev.github.io/result-analysis/)

## Use your own marks in the browser

1. [Open Gradebook](https://navish-dev.github.io/result-analysis/) and choose **Upload CSV or Excel**.
2. Select a `.csv` or `.xlsx` file up to 10 MB. For Excel, put the combined class results on the **first sheet**. Extra sheets are ignored so subject tabs don't count students twice.
3. Select **Students** and search by name or roll number. Select a student to view marks, grades, rank, best five and a printable report.

The browser reads your file on your device. It never sends the file to a server or saves it in browser storage. Reloading returns to the original report. To save a standalone HTML report with your own results preloaded, use Python below.

### Explore and customize

- **Subjects:** Switch between grades and mark ranges, counts and percentages, bars, donuts and tables. Select a chart segment or heatmap cell to open the matching students. Compare subjects by performance index, mean, top-grade share, pass rate, highest mark or graded count.
- **Students:** Sort the table, filter by grade or marks and choose **Compare this group** to recalculate the dashboard for those students. **Show full class** clears the group.
- **Customize:** Set the title, accent, grade weights, pass mark and mark intervals. Add, rename or hide subjects. Edit individual marks and grades in the student report.
- **Export:** The header CSV contains visible subject summaries. **Export students** includes names, roll numbers and all subject columns for matching students. Use it before refreshing to keep edits. The individual report offers CSV and **Print / PDF**. The original spreadsheet is never modified.

## Why the denominator matters

In the sample class, 40 students take Standard Mathematics and 20 take Basic. Standard earns 182 grade points. Dividing by the maximum for all 60 students gives **37.92**. Using the 40 actual grades gives **56.88**. The notebook walks through this difference, and the dashboard shows how many grades each subject uses.

## Run locally

Use Python 3.11 or newer. From the repository folder:

```sh
python -m pip install -r requirements.txt
python analysis.py
```

Open `report/index.html` in your browser. With no arguments, the script uses the **synthetic** sample. To analyse your own file and choose a different output path:

```sh
python analysis.py "results.xlsx" -o report/my-class.html
```

By default, reports for your own file contain only aggregates. To preload individual records, create a **private** copy with `python analysis.py "results.xlsx" --include-students -o report/private.html`. Anyone with this file can read the embedded names, roll numbers and marks.

### Input format

Use a UTF-8 CSV or the first sheet of an `.xlsx` workbook. Start with a header row, then one row per student. Each subject heading contains **marks** and is immediately followed by a **Grade** column. Repeated headers such as `Grade`, `Grade.1` and `Grade.2` are supported.

| Student ID | Science | Grade | Maths Standard | Grade | Maths Basic | Grade |
|---|---:|---|---:|---|---:|---|
| DEMO-01 | 86 | A2 | 94 | A1 | | |
| DEMO-02 | 74 | B1 | | | 68 | B2 |

Leave both cells blank for a subject the student didn't take. Optional identity columns include `Name`, `Roll No` and `Student ID`. Rows without identifiers get numbered labels. `Result` and `Best 5 percentage` appear as originally recorded values, separate from recalculated metrics.

### Calculation rules

| Grade | A1 | A2 | B1 | B2 | C1 | C2 | D1 | D2 | E |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Weight | 8 | 7 | 6 | 5 | 4 | 3 | 2 | 1 | 0 |

- **Performance index** = `100 × sum of grade weights / (highest weight × valid grade count)`. The default highest weight is 8. Grades come from the sheet, not from inferred mark cutoffs.
- **Grade shares** use the same valid grades. An E counts; blanks and unrecognised codes do not. Unknown codes are flagged.
- **Average marks** use numeric scores from 0 to 100, including zero, independently of grade availability. Missing metrics display as a dash.
- **Student ranks** use the average of valid marks in visible subjects within the current group. Ties share a rank. Best five uses the five highest marks and requires at least five scores.

## Explore or contribute

```sh
python -m pip install -r requirements-notebook.txt
python -m jupyter lab "Result analysis.ipynb"
```

The notebook and initial report use [`analysis.py`](analysis.py). A local [worker](import-worker.js) parses browser imports, and [model.js](model.js) computes live metrics. Papa Parse and read-excel-file are bundled for offline use. To rebuild the parsers after dependency changes, run `npm ci` and `npm run bundle`.

Run `python -m unittest -v` to check both input formats, optional subjects, invalid data and report contents. For the browser test, first run `python -m pip install playwright` and `python -m playwright install chromium --only-shell`. GitHub Actions runs these tests and publishes the sample report from `main`.

This began as a school group assignment. I wrote most of the original notebook and later expanded it into a reusable analysis tool.

The default theme uses the [Kendriya Vidyalaya Sangathan emblem](https://cdnbbsr.s3waas.gov.in/s32d2ca7eedf739ef4c3800713ec482e1a/uploads/2023/04/2023042118.svg) and the maroon and gold palette from the [KVS visual identity guide](https://cdnbbsr.s3waas.gov.in/s32d2ca7eedf739ef4c3800713ec482e1a/uploads/2026/02/2026022745.pdf). The emblem is embedded for offline viewing and printing. Choose **Customize → Theme** to change the colours.
