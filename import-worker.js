// This worker receives a local File. Only aggregate results leave the worker.
const text = value => String(value ?? "").trim();
const gradeHeader = /^grade(?:\.\d+)?$/i;
const decimal = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;

function roundScore(value) {
  // Match Python's nearest-even rounding at exact half-cent ties (e.g. 60.625).
  if (Number.isInteger(value * 8) && !Number.isInteger(value * 4)) {
    return Math.round(value * 50) / 50;
  }
  return Number(value.toFixed(2));
}

function summarise(sheet, weights) {
  const [header, ...records] = sheet;
  const rows = records.filter(row => row.some(cell => text(cell) !== ""));
  if (!rows.length) throw new Error("No student rows found. Include a header and at least one student.");
  const labels = Object.keys(weights);
  const subjects = [];
  header.forEach((heading, i) => {
    if (!gradeHeader.test(text(heading))) return;
    const name = text(header[i - 1]);
    if (!name || gradeHeader.test(name) || name.startsWith("Unnamed:")) {
      throw new Error(`Column ${i + 1} needs a subject heading immediately before it.`);
    }
    const counts = labels.map(() => 0);
    let points = 0, graded = 0, total = 0, marked = 0, invalidGrades = 0, invalidMarks = 0;
    for (const row of rows) {
      const grade = text(row[i]).toUpperCase();
      const index = labels.indexOf(grade);
      if (index >= 0) {
        counts[index]++;
        points += weights[grade];
        graded++;
      } else if (grade) invalidGrades++;

      const raw = text(row[i - 1]);
      const mark = Number(raw);
      if (decimal.test(raw) && mark >= 0 && mark <= 100) {
        total += mark;
        marked++;
      } else if (raw) invalidMarks++;
    }
    subjects.push({
      name, counts, graded, marked, invalidGrades, invalidMarks,
      index: graded ? roundScore(100 * points / (Math.max(...Object.values(weights)) * graded)) : null,
      average: marked ? roundScore(total / marked) : null,
    });
  });
  if (!subjects.length) {
    throw new Error("No Grade columns found. Use paired headings like Science, Grade, English, Grade on the first sheet.");
  }
  return { subjects, rows: rows.length };
}

self.onmessage = async ({ data: { file, weights } }) => {
  let sheet;
  try {
    if (/\.xlsx$/i.test(file.name)) {
      sheet = await Readers.readSheet(file, 1);
    } else {
      const parsed = Readers.csv.parse(await file.text(), {
        skipEmptyLines: "greedy", delimitersToGuess: [",", ";", "\t"],
      });
      if (parsed.errors.some(error => error.type === "Quotes")) {
        return self.postMessage({ error: "The CSV has mismatched quotes. Check the file and try again." });
      }
      sheet = parsed.data;
      if (sheet.some(row => row.length > sheet[0].length)) {
        return self.postMessage({ error: "A CSV row has more values than the header. Check the column separators." });
      }
    }
  } catch {
    return self.postMessage({ error: "Couldn’t read this file. Use a UTF-8 CSV or an unprotected .xlsx workbook." });
  }
  try {
    self.postMessage(summarise(sheet, weights));
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
