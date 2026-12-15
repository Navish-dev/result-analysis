# Gradebook · CBSE Class 10 result analysis

Turn an Excel or CSV mark sheet into an interactive report. Compare subjects, switch between grade counts and percentages, and download a summary CSV. The report contains subject totals and statistics, without student names or roll numbers.

**[Explore the live demo](https://navish-dev.github.io/result-analysis/)** · [Read the notebook](Result%20analysis.ipynb) · [Get the sample CSV](examples/class10.csv)

[![Gradebook dashboard showing Science results for 60 synthetic students and a comparison across seven subjects](examples/dashboard.png)](https://navish-dev.github.io/result-analysis/)

## Use your own marks in the browser

1. [Open Gradebook](https://navish-dev.github.io/result-analysis/) and choose **Upload CSV or Excel**.
2. Select a `.csv` or `.xlsx` file up to 10 MB. For Excel, put the combined class results on the **first sheet**. Extra sheets are ignored so subject tabs don't count students twice.
3. Select a subject or **Download CSV** for the full summary. **Restore sample** clears your imported results.

The browser reads your file on your device. It never sends the file to a server or saves it in browser storage. Reloading returns to the original report. To save a standalone HTML report with your own results preloaded, use Python below.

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

### Input format

Use a UTF-8 CSV or the first sheet of an `.xlsx` workbook. Start with a header row, then one row per student. Each subject heading contains **marks** and is immediately followed by a **Grade** column. Repeated headers such as `Grade`, `Grade.1` and `Grade.2` are supported.

| Student ID | Science | Grade | Maths Standard | Grade | Maths Basic | Grade |
|---|---:|---|---:|---|---:|---|
| DEMO-01 | 86 | A2 | 94 | A1 | | |
| DEMO-02 | 74 | B1 | | | 68 | B2 |

Leave both cells blank for a subject the student didn't take. Other columns such as ID and overall result are ignored. Keep personal records outside the repository and use the sample when saving notebook outputs for publication.

### Calculation rules

| Grade | A1 | A2 | B1 | B2 | C1 | C2 | D1 | D2 | E |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Weight | 8 | 7 | 6 | 5 | 4 | 3 | 2 | 1 | 0 |

- **Performance index** = `100 × sum of grade weights / (8 × valid grade count)`. This is the school project's scoring scale. Grades come from the sheet, not from inferred mark cutoffs.
- **Grade shares** use the same valid grades. An E counts; blanks and unrecognised codes do not. Unknown codes are flagged.
- **Average marks** use numeric scores from 0 to 100, including zero, independently of grade availability. Missing metrics display as a dash.

## Explore or contribute

```sh
python -m pip install -r requirements-notebook.txt
python -m jupyter lab "Result analysis.ipynb"
```

The notebook and initial report use [`analysis.py`](analysis.py). Browser imports run in a local [worker](import-worker.js) using the same grade weights. Papa Parse and read-excel-file are bundled for offline use. To rebuild the parsers after dependency changes, run `npm ci` and `npm run bundle`.

Run `python -m unittest -v` to check both input formats, optional subjects, invalid data and report contents. For the browser test, first run `python -m pip install playwright` and `python -m playwright install chromium --only-shell`. GitHub Actions runs these tests and publishes the sample report from `main`.

This began as a school group assignment. I wrote most of the original notebook and later expanded it into a reusable analysis tool.
