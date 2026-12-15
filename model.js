// Student rows stay in memory. The same model drives imports and private reports.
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

function parseSheet(sheet) {
  const [header, ...records] = sheet;
  const rows = records.filter(row => row.some(cell => text(cell) !== ""));
  if (!rows.length) throw new Error("No student rows found. Include a header and at least one student.");
  const fields = header.map(h => text(h).toLowerCase().replace(/[^a-z0-9]/g, ""));
  const field = (...names) => fields.findIndex(key => names.includes(key));
  const identity = field("name", "studentname");
  const roll = field("roll", "rollno", "rollnumber", "studentid", "id");
  const outcome = field("result");
  const best = field("best5percentage", "best5");
  const history = field("progresshistory");
  const columns = [];
  header.forEach((heading, i) => {
    if (!gradeHeader.test(text(heading))) return;
    const name = text(header[i - 1]);
    if (!name || gradeHeader.test(name) || name.startsWith("Unnamed:")) {
      throw new Error(`Column ${i + 1} needs a subject heading immediately before it.`);
    }
    columns.push({name, i});
  });
  if (!columns.length) {
    throw new Error("No Grade columns found. Use paired headings like Science, Grade, English, Grade on the first sheet.");
  }
  const students = rows.map((row, id) => ({
    id, name: text(row[identity]) || `Student ${String(id + 1).padStart(2, "0")}`,
    roll: text(row[roll]) || String(id + 1),
    suppliedId: !!text(row[roll]), suppliedName: !!text(row[identity]),
    history: parseHistory(text(row[history]), columns),
    outcome: text(row[outcome]), best: text(row[best]),
    scores: columns.map(({i}) => ({
      raw: text(row[i - 1]), grade: text(row[i]).toUpperCase(),
    })),
  }));
  return {students, names: columns.map(c => c.name)};
}

function parseHistory(raw, columns) {
  if (!raw) return [];
  try {
    return JSON.parse(raw).map(exam => {
      if (typeof exam.name !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(exam.date)) throw Error();
      const marks = columns.map(({name}) => {
        const value = exam.scores[name];
        return typeof value === "number" && value >= 0 && value <= 100 ? value : null;
      });
      return {name:exam.name, date:exam.date, marks};
    }).sort((a,b) => a.date.localeCompare(b.date));
  } catch {
    throw new Error("Invalid progress history. Use the exported CSV or remove the Progress history column.");
  }
}

function mark(cell) {
  const value = Number(cell.raw);
  return decimal.test(cell.raw) && value >= 0 && value <= 100 ? value : null;
}

function aggregate(students, names, weights) {
  const labels = Object.keys(weights);
  return names.map((name, i) => {
    const counts = labels.map(() => 0);
    let points = 0, graded = 0, total = 0, marked = 0, invalidGrades = 0, invalidMarks = 0;
    for (const student of students) {
      const cell = student.scores[i];
      const {grade} = cell;
      const index = labels.indexOf(grade);
      if (index >= 0) {
        counts[index]++;
        points += weights[grade];
        graded++;
      } else if (grade) invalidGrades++;

      const value = mark(cell);
      if (value !== null) {
        total += value;
        marked++;
      } else if (cell.raw) invalidMarks++;
    }
    return {
      name, counts, graded, marked, invalidGrades, invalidMarks,
      index: graded ? roundScore(100 * points / (Math.max(...Object.values(weights)) * graded)) : null,
      average: marked ? roundScore(total / marked) : null,
    };
  });
}

function studentStats(student, visible) {
  const marks = visible.map(i => mark(student.scores[i])).filter(n => n !== null);
  const total = marks.reduce((a, b) => a + b, 0);
  const bestFive = marks.sort((a,b) => b-a).slice(0, 5);
  return {
    total, count: marks.length, average: marks.length ? roundScore(total / marks.length) : null,
    best: bestFive.length === 5 ? roundScore(bestFive.reduce((a,b) => a+b) / 5) : null,
  };
}
