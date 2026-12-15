let students, originalNames, names, visible, cohort, group, stats, metrics;
let passMark, interval, accent, reportTitle, matrixPercent;
let matches, sortKey, direction, page, person;
const pageSize = 20;
const selectedSubject = () => Number(selector.value);
const meanText = n => n == null ? "—" : `${+n.toFixed(1)}%`;
const people = () => students.length > 0;
const kvsTheme = $("accent").options[0].value;
const profileBrand = $("brand").cloneNode(true);
profileBrand.removeAttribute("id");
$("profileHeader").prepend(profileBrand);

function clearStudentData() {
  matches = [];
  person = null;
  $("editForm").onsubmit = null;
  $("editForm").reset();
  $("examForm").reset();
  $("examForm").onsubmit = $("removeExam").onclick = null;
  setStudentView("scoreView");
  for (const id of ["people","editScores","personName","identity","comparisonName","scores",
                    "indicators","benchmark","subjectInputs","weightInputs","alternate","bars",
                    "priorMarks","pastList","trendChart","trendSubject","plan","trendSummary",
                    "examTitle","examNotice","examError","peerSummary","cardError"]) {
    $(id).replaceChildren();
  }
}

function resetSettings() {
  names = [...originalNames];
  visible = names.map((_, i) => i);
  weights = {...initial.weights};
  passMark = 33;
  interval = 20;
  accent = kvsTheme;
  reportTitle = "Class 10 results";
}

function applyTheme() {
  document.documentElement.dataset.theme = accent === kvsTheme ? "kvs" : "custom";
  document.documentElement.style.setProperty("--accent", accent);
  document.querySelector("meta[name=theme-color]").content = accent;
}

function recalculate() {
  group = cohort ? students.filter(p => cohort.has(p.id)) : students;
  rows = people() ? group.length : initial.rows;
  subjects = people() ? aggregate(group, names, weights) : initial.subjects.map((s,i) => {
    const points = s.counts.reduce((sum, n, j) => sum + n * weights[labels[j]], 0);
    const index = s.graded ? roundScore(100 * points / (Math.max(...Object.values(weights)) * s.graded)) : null;
    return {...s, name: names[i], index};
  });
  stats = new Map(group.map(p => [p, studentStats(p, visible)]));
  const sorted = [...stats.values()].filter(s => s.average != null).sort((a,b) => b.average-a.average);
  sorted.forEach((s,i) => {
    s.rank = i && s.average === sorted[i-1].average ? sorted[i-1].rank : i+1;
  });
  metrics = subjects.map((s,i) => {
    const values = group.map(p => mark(p.scores[i])).filter(n => n !== null);
    return {
      index: s.index, average: s.average, graded: s.graded,
      top: s.graded ? 100 * (s.counts[0] + s.counts[1]) / s.graded : null,
      pass: values.length ? 100 * values.filter(n => n >= passMark).length / values.length : null,
      highest: values.length ? values.reduce((a,b) => Math.max(a,b)) : null,
    };
  });
  applyTheme();
  $("reportHeading").textContent = reportTitle;
  document.title = `${reportTitle} · KV Gradebook`;
  $("weights").textContent = labels.map(key => `${key} = ${weights[key]}`).join(", ");
  $("subset").hidden = !cohort;
  $("subsetText").textContent = `Comparing ${rows} of ${students.length} students`;
  for (const key of ["pass", "highest"]) {
    $("metric").querySelector(`[value="${key}"]`).disabled = !people();
  }
  $("metric").querySelector('[value="pass"]').textContent = `Pass rate (≥${passMark})`;
  $("groupBy").disabled = !people();
  buildFilter();
}

function switchView(roster) {
  if (roster && !people()) {
    $("status").textContent = "This report only contains totals. Choose the original spreadsheet to view students.";
    $("file").click();
    return;
  }
  $("overview").hidden = roster;
  $("roster").hidden = !roster;
  $("overviewTab").setAttribute("aria-pressed", !roster);
  $("studentTab").setAttribute("aria-pressed", roster);
  if (roster) renderRoster();
}

function jumpToSubject(i) {
  selector.value = i;
  switchView(false);
  render();
  if (selector.getBoundingClientRect().top < 0) selector.scrollIntoView({block: "center"});
}

function drill(filter, i = selectedSubject()) {
  if (!people()) return switchView(true);
  selector.value = i;
  clearFilters();
  $("filter").value = filter;
  sortKey = filter === "graded" ? "grade" : "mark";
  direction = -1;
  render();
  switchView(true);
  document.querySelector(".hero").scrollIntoView({block: "start"});
}

$("studentTab").onclick = () => switchView(true);
$("overviewTab").onclick = () => switchView(false);
$("whole").onclick = () => { cohort = null; clearFilters(); refresh(); };
$("analyse").onclick = () => {
  cohort = new Set(matches.map(p => p.id));
  clearFilters();
  switchView(false);
  refresh();
  window.scrollTo(0,0);
};
document.querySelectorAll(".cards article").forEach((card,i) => {
  const action = element(card, "button", "cardAction");
  action.title = ["View students by grade", "View students with marks", "View A1 and A2 students", "View graded students"][i];
  action.setAttribute("aria-label", action.title);
  action.onclick = () => drill(["graded","marked","top","graded"][i]);
});

function renderComparison(selected) {
  const key = $("metric").value;
  const order = $("order").value;
  ranked = [...visible].sort((a,b) => {
    if (order === "name") return names[a].localeCompare(names[b]);
    const x = metrics[a][key], y = metrics[b][key];
    if (x == null || y == null) return (x == null) - (y == null);
    return order === "desc" ? y-x : x-y;
  });
  $("subjects").replaceChildren();
  for (const i of ranked) {
    const value = metrics[i][key];
    const button = element($("subjects"), "button", "", names[i]);
    button.setAttribute("aria-pressed", i === selected);
    const track = element(button, "span", "track");
    const width = key === "graded" ? 100 * value / rows : value;
    element(track, "i", "").style.width = `${width ?? 0}%`;
    const display = ["pass","top"].includes(key) ? meanText(value) : key === "graded" ? value : score(value);
    element(button, "b", "", display);
    button.title = `${names[i]} · ${subjects[i].graded} graded`;
    button.onclick = () => jumpToSubject(i);
  }
}

function ranges() {
  return Array.from({length: 100 / interval}, (_,j) => {
    const low = j * interval, high = low + interval;
    return {
      label: `${low}–${high === 100 ? 100 : high-1}`,
      filter: `band${j}`,
      includes: n => n !== null && n >= low && (high === 100 || n < high),
    };
  });
}

function getBins(s) {
  if ($("groupBy").value === "grade") {
    return labels.map((label,i) => ({label, count: s.counts[i], filter: label}));
  }
  return ranges().map(bin => ({
    ...bin, count: group.filter(p => bin.includes(mark(p.scores[selectedSubject()]))).length,
  }));
}

function alternateChart(bins, sum) {
  const box = $("alternate");
  box.replaceChildren();
  const donut = $("style").value === "donut";
  box.className = donut ? "donut" : "dataList";
  const colors = accent === kvsTheme
    ? [accent,"#d7b56d","#377557","#ee933d","#a15654","#97823c","#4a7984","#c88472","#824b68","#333237"]
    : [accent,"#0d9987","#f49b39","#9967e0","#ef6371","#427fad","#78ba52","#c25da8","#8a97ac","#253a57"];
  const list = element(box, "div", "legend");
  let arc = 0;
  const parts = [];
  bins.forEach((bin, i) => {
    const share = 100 * bin.count / (sum || 1);
    const btn = element(list, "button", "row");
    element(btn, "i", "").style.background = colors[i];
    element(btn, "span", "", bin.label);
    element(btn, "b", "", sum ? (percent ? meanText(share) : bin.count) : "—");
    if (!donut) element(btn, "span", "sub", sum ? (percent ? bin.count : meanText(share)) : "—");
    btn.onclick = () => drill(bin.filter);
    if (bin.count) parts.push(`${colors[i]} ${arc}% ${arc += share}%`);
  });
  if (!donut) return;
  const wheel = element(box, "button", "wheel");
  wheel.style.background = sum ? `conic-gradient(${parts.join(",")})` : "var(--line)";
  wheel.title = "Select a slice or its label to see students";
  element(wheel, "strong", "", `${sum}`);
  wheel.onclick = event => {
    if (!event.detail || !sum) return drill($("groupBy").value === "grade" ? "graded" : "marked");
    const rect = wheel.getBoundingClientRect();
    const x = event.clientX - rect.left - rect.width/2, y = event.clientY - rect.top - rect.height/2;
    if (Math.hypot(x,y) < rect.width * .31) return drill($("groupBy").value === "grade" ? "graded" : "marked");
    const fraction = (Math.atan2(x,-y) / (2 * Math.PI) + 1) % 1;
    let count = 0;
    const bin = bins.find(b => (count += b.count) > fraction * sum);
    if (bin) drill(bin.filter);
  };
}

function renderMatrix() {
  const table = $("matrix");
  table.replaceChildren();
  $("matrixMode").textContent = matrixPercent ? "Show counts" : "Show percentages";
  const head = table.createTHead().insertRow();
  for (const heading of ["Subject","Mean","Index", ...labels,"Ungraded"]) element(head, "th", "", heading);
  const body = table.createTBody();
  for (const i of ranked) {
    const s = subjects[i], row = body.insertRow();
    if (i === selectedSubject()) row.className = "selected";
    element(row.insertCell(), "button", "link", s.name).onclick = () => jumpToSubject(i);
    element(row.insertCell(), "button", "", score(s.average)).onclick = () => drill("marked", i);
    element(row.insertCell(), "button", "", score(s.index)).onclick = () => drill("graded", i);
    [...s.counts, rows-s.graded].forEach((n,j) => {
      const total = j === labels.length ? rows : s.graded;
      const part = total ? 100*n/total : null;
      const btn = element(row.insertCell(), "button", "heat", matrixPercent ? meanText(part) : n);
      btn.style.setProperty("--heat", `${Math.min(42,(part || 0)*1.3)}%`);
      btn.title = `${s.name} · ${labels[j] ?? "Ungraded"}: ${n}`;
      btn.onclick = () => drill(labels[j] ?? "missing",i);
    });
  }
}
$("matrixMode").onclick = () => { matrixPercent = !matrixPercent; renderMatrix(); };
for (const key of ["groupBy","style","metric","order"]) $(key).onchange = render;
$("exportChart").onclick = () => {
  const s = subjects[selectedSubject()], bins = getBins(s);
  const total = bins.reduce((n,b) => n+b.count,0);
  exportCSV("distribution.csv", [["Subject","Group","Students","Percent"],
    ...bins.map(b => [s.name,b.label,b.count,total ? roundScore(100*b.count/total) : null])]);
};

function buildFilter() {
  const old = $("filter").value;
  $("filter").replaceChildren();
  const options = {
    all: "All students", marked: "With marks", graded: "With grades", top: "A1 & A2",
    pass: `Pass (≥${passMark})`, below: `Below ${passMark}`, missing: "No valid grade",
    unmarked: "No valid mark",
  };
  for (const label of labels) options[label] = `Grade ${label}`;
  for (const bin of ranges()) options[bin.filter] = `Marks ${bin.label}`;
  for (const [value, label] of Object.entries(options)) $("filter").add(new Option(label,value));
  $("filter").value = Object.hasOwn(options,old) ? old : "all";
}

function clearFilters() {
  $("filter").value = "all";
  $("search").value = $("min").value = $("max").value = "";
  page = 0;
}

function matchingStudents() {
  const query = $("search").value.trim().toLowerCase();
  const filter = $("filter").value;
  const range = ranges().find(r => r.filter === filter);
  const from = $("min").value, to = $("max").value;
  return group.filter(student => {
    if (!`${student.name} ${student.roll}`.toLowerCase().includes(query)) return false;
    const cell = student.scores[selectedSubject()], n = mark(cell);
    if (from && (n == null || n < +from) || to && (n == null || n > +to)) return false;
    if (range) return range.includes(n);
    switch (filter) {
      case "all": return true;
      case "marked": return n !== null;
      case "unmarked": return n === null;
      case "graded": return labels.includes(cell.grade);
      case "missing": return !labels.includes(cell.grade);
      case "top": return ["A1","A2"].includes(cell.grade);
      case "pass": return n !== null && n >= passMark;
      case "below": return n !== null && n < passMark;
      default: return cell.grade === filter;
    }
  });
}

function renderRoster() {
  const i = selectedSubject();
  const cols = {
    name: ["Student", p => p.name], roll: ["Roll no.", p => p.roll],
    mark: [names[i], p => mark(p.scores[i])], grade: ["Grade", p => p.scores[i].grade || null],
    average: ["Average", p => stats.get(p).average], best: ["Best 5", p => stats.get(p).best],
    rank: ["Rank", p => stats.get(p).rank],
  };
  const get = cols[sortKey][1];
  matches = matchingStudents().sort((a,b) => {
    const x = get(a), y = get(b);
    if (x == null || y == null) return (x == null) - (y == null);
    return direction * (typeof x === "number" ? x-y : x.localeCompare(y,undefined,{numeric:true}));
  });
  $("matches").textContent = `${matches.length} of ${rows} students · Select a student for their full report`;
  $("analyse").disabled = !matches.length || matches.length === rows;
  $("studentCSV").disabled = !matches.length;
  $("add").disabled = !!cohort;
  $("pastClass").disabled = !!cohort;
  $("add").title = cohort ? "Show the full class to add a student" : "";
  const table = $("people");
  table.replaceChildren();
  const header = table.createTHead().insertRow();
  for (const [key, [title]] of Object.entries(cols)) {
    const cell = element(header, "th", "");
    const current = key === sortKey;
    if (current) cell.setAttribute("aria-sort", direction === 1 ? "ascending" : "descending");
    const button = element(cell,"button","",title + (current ? (direction === 1 ? " ↑" : " ↓") : " ↕"));
    button.onclick = () => {
      direction = current ? -direction : ["average","best","mark"].includes(key) ? -1 : 1;
      sortKey = key;
      page = 0;
      renderRoster();
    };
  }
  const body = table.createTBody();
  const pages = Math.max(1,Math.ceil(matches.length / pageSize));
  page = Math.min(page,pages-1);
  if (!matches.length) {
    const empty = body.insertRow().insertCell();
    empty.colSpan = Object.keys(cols).length;
    empty.textContent = "No students match. Try another grade or clear filters.";
  }
  for (const p of matches.slice(page*pageSize,(page+1)*pageSize)) {
    const row = body.insertRow();
    for (const [key,[,value]] of Object.entries(cols)) {
      const cell = row.insertCell(), n = value(p);
      if (key === "name") element(cell,"button","link",n);
      else cell.textContent = ["average","best"].includes(key) ? score(n) : n ?? "—";
      if (key === "mark" && n != null && n < passMark) cell.className = "low";
    }
    row.onclick = () => openProfile(p);
  }
  $("page").textContent = `${page+1} / ${pages}`;
  $("earlier").disabled = page === 0;
  $("later").disabled = page+1 >= pages;
  $("page").parentNode.hidden = pages === 1;
}

for (const id of ["filter","min","max"]) $(id).oninput = () => { page = 0; renderRoster(); };
$("search").oninput = () => {
  page = 0;
  if ($("roster").hidden) {
    $("filter").value = "all";
    $("min").value = $("max").value = "";
    switchView(true);
  } else renderRoster();
};
$("search").onkeydown = event => {
  if (event.key !== "Enter" || !$("search").value.trim()) return;
  event.preventDefault();
  switchView(true);
  const exact = matches.filter(p => p.roll.toLowerCase() === $("search").value.trim().toLowerCase());
  if (matches.length === 1) openProfile(matches[0]);
  else if (exact.length === 1) openProfile(exact[0]);
};
$("clear").onclick = () => { clearFilters(); renderRoster(); };
$("earlier").onclick = () => { page--; renderRoster(); };
$("later").onclick = () => { page++; renderRoster(); };
$("studentCSV").onclick = () => {
  const cols = names.flatMap(name => [name, "Grade"]);
  const history = p => JSON.stringify(p.history.map(exam => ({
    name: exam.name, date: exam.date, scores: Object.fromEntries(names.map((name,i) => [name,exam.marks[i]])),
  })));
  exportCSV("students.csv", [["Roll No","Name",...cols,"Result","Best 5 percentage","Progress history"],
    ...matches.map(p => [p.suppliedId ? p.roll : "",p.suppliedName ? p.name : "",
      ...p.scores.flatMap(c => [c.raw,c.grade]),p.outcome,p.best,history(p)])]);
};

function openProfile(p) {
  if (!$("profile").open) {
    setStudentView("scoreView");
    $("benchmark").value = "avg";
    $("gap").setAttribute("aria-pressed",false);
    $("paired").setAttribute("aria-pressed",true);
  }
  person = p;
  const summary = stats.get(p);
  $("profileTitle").textContent = `${reportTitle} · Student report`;
  $("personName").textContent = p.name;
  $("identity").textContent = [`Roll no. ${p.roll}`,p.outcome && `Recorded result: ${p.outcome}`,
    p.best && `Recorded best 5: ${p.best}`].filter(Boolean).join(" · ");
  const info = {
    Total: summary.count ? `${+summary.total.toFixed(2)} / ${summary.count * 100}` : "—",
    Average: score(summary.average), "Best 5": score(summary.best), Rank: summary.rank ?? "—",
  };
  $("indicators").replaceChildren();
  for (const [key,value] of Object.entries(info)) {
    const cell = element($("indicators"),"div","");
    element(cell,"span","sub",key);
    element(cell,"strong","",value);
  }
  $("scores").replaceChildren();
  const benchmark = $("benchmark"), previous = benchmark.value;
  benchmark.replaceChildren(new Option(cohort ? "Group average" : "Class average","avg"),new Option("No comparison","none"));
  for (const other of group) {
    if (other !== p) benchmark.add(new Option(`${other.name} · ${other.roll}`,other.id));
  }
  if (previous) benchmark.value = previous;
  if (benchmark.selectedIndex < 0) benchmark.value = "avg";
  const peer = group.find(other => String(other.id) === benchmark.value);
  const compare = benchmark.value !== "none";
  const gapMode = compare && $("gap").getAttribute("aria-pressed") === "true";
  $("comparisonMode").hidden = !compare;
  $("scores").classList.toggle("gapMode",gapMode);
  $("peerSummary").hidden = !compare;
  $("peerSummary").textContent = comparisonText(p,peer,gapMode);
  $("comparisonName").textContent = benchmark.selectedOptions[0].text;
  document.querySelector(".scoreKey").hidden = !compare || gapMode;
  for (const i of visible) {
    const cell = p.scores[i], value = mark(cell);
    const reference = peer ? mark(peer.scores[i]) : subjects[i].average;
    const row = element($("scores"),"button","scoreRow");
    row.title = `Explore ${names[i]} for the class`;
    element(row,"b","", names[i]);
    const graph = element(row,"span","miniGraph");
    if (gapMode) {
      const gap = value == null || reference == null ? null : roundScore(value-reference);
      const bar = element(graph,"i",gap < 0 ? "below" : "");
      bar.style.width = `${Math.abs(gap)/2}%`;
      bar.style.left = `${50+Math.min(0,gap)/2}%`;
      element(row,"b","scoreValue",signed(gap));
      row.onclick = () => { $("profile").close(); jumpToSubject(i); };
      continue;
    }
    element(graph,"i",value != null && value < passMark ? "below" : "").style.width = `${value ?? 0}%`;
    if (compare) element(graph,"i","benchmark").style.width = `${reference ?? 0}%`;
    const results = element(row,"span","scoreValue");
    element(results,"b","",`${value ?? (cell.raw || "—")} · ${cell.grade || "—"}`);
    if (compare) element(results,"small","",peer ? `${reference ?? "—"} · ${peer.scores[i].grade || "—"}` : `Avg ${score(reference)}`);
    row.onclick = () => { $("profile").close(); jumpToSubject(i); };
  }
  renderStudentTools(p);
  const position = matches.indexOf(p);
  $("prevStudent").disabled = position <= 0;
  $("nextStudent").disabled = position < 0 || position+1 === matches.length;
  if (!$("profile").open) $("profile").showModal();
}
$("benchmark").onchange = () => openProfile(person);
$("prevStudent").onclick = () => openProfile(matches[matches.indexOf(person)-1]);
$("nextStudent").onclick = () => openProfile(matches[matches.indexOf(person)+1]);
$("print").onclick = () => window.print();
$("oneCSV").onclick = () => exportCSV("student-report.csv", [
  ["Roll No","Name","Subject","Marks","Grade","Group average"],
  ...visible.map(i => [person.roll,person.name,names[i],person.scores[i].raw,person.scores[i].grade,subjects[i].average]),
]);

function input(parent, type, value, label) {
  const field = element(parent,"input","");
  field.type = type;
  field.value = value;
  field.setAttribute("aria-label",label);
  return field;
}

function editStudent(p) {
  $("editTitle").textContent = p ? "Edit student" : "Add student";
  $("editName").value = p?.name ?? "";
  $("editRoll").value = p?.roll ?? "";
  $("editScores").replaceChildren();
  const controls = names.map((name,i) => {
    const cell = p?.scores[i] ?? {raw:"",grade:""};
    const line = element($("editScores"), "div", "editLine");
    element(line,"span","",name);
    const raw = input(line,"text",cell.raw,`${name} marks`);
    raw.placeholder = "Mark";
    raw.inputMode = "decimal";
    raw.oninput = () => raw.setCustomValidity("");
    const grade = element(line,"select","");
    grade.setAttribute("aria-label",`${name} grade`);
    for (const key of new Set(["",...labels,cell.grade])) grade.add(new Option(key || "—",key));
    grade.value = cell.grade;
    return {raw, grade};
  });
  $("editForm").onsubmit = event => {
    event.preventDefault();
    const scores = controls.map(c => ({raw:c.raw.value.trim(),grade:c.grade.value}));
    const invalid = scores.findIndex((c,i) => c.raw && c.raw !== p?.scores[i].raw && mark(c) === null);
    if (invalid >= 0) {
      const field = controls[invalid].raw;
      field.setCustomValidity("Use a mark from 0 to 100 or leave it blank.");
      field.reportValidity();
      return;
    }
    const record = p || {id:students.length,outcome:"",best:"",history:[]};
    if (!p) students.push(record);
    record.suppliedName = !p || record.suppliedName || record.name !== $("editName").value.trim();
    record.suppliedId = !p || record.suppliedId || record.roll !== $("editRoll").value.trim();
    Object.assign(record,{name:$("editName").value.trim(),roll:$("editRoll").value.trim(),scores});
    if (!p) clearFilters();
    $("reset").hidden = false;
    $("editor").close();
    refresh();
    openProfile(record);
  };
  $("editor").showModal();
}
$("add").onclick = () => editStudent(null);
$("edit").onclick = () => editStudent(person);
$("cancelEdit").onclick = () => $("editor").close();
document.querySelectorAll(".close").forEach(button => button.onclick = () => button.closest("dialog").close());

function addSubjectInput(name, enabled) {
  const i = $("subjectInputs").childElementCount;
  const row = element($("subjectInputs"),"div","row");
  input(row,"checkbox",i,`Show ${name}`).checked = enabled;
  const field = input(row,"text",name,`Subject ${i+1}`);
  field.required = true;
  field.maxLength = 120;
  return field;
}

function populateSettings(defaults = false) {
  $("titleInput").value = defaults ? "Class 10 results" : reportTitle;
  $("pass").value = defaults ? 33 : passMark;
  $("interval").value = defaults ? 20 : interval;
  $("accent").value = defaults ? kvsTheme : accent;
  $("weightInputs").replaceChildren();
  $("settingsError").textContent = "";
  for (const key of labels) {
    const label = element($("weightInputs"),"label","",key);
    const field = input(label,"number",(defaults ? initial.weights : weights)[key],`${key} weight`);
    Object.assign(field,{required:true, min:0, max:100, step:"any"});
  }
  $("subjectInputs").replaceChildren();
  $("newSubject").hidden = !people();
  names.forEach((name,i) => addSubjectInput(defaults ? originalNames[i] : name, defaults || visible.includes(i)));
}
$("newSubject").onclick = () => addSubjectInput("",true).focus();
$("customize").onclick = () => { populateSettings(); $("settings").showModal(); };
$("defaults").onclick = () => populateSettings(true);
$("allSubjects").onclick = () => document.querySelectorAll("#subjectInputs [type=checkbox]").forEach(cb => cb.checked = true);
$("preferences").onsubmit = event => {
  event.preventDefault();
  const chosen = Array.from(document.querySelectorAll("#subjectInputs :checked"),cb => +cb.value);
  const aliases = Array.from(document.querySelectorAll("#subjectInputs [type=text]"),el => el.value.trim());
  const points = Array.from($("weightInputs").querySelectorAll("input"),el => +el.value);
  if (!chosen.length) return $("settingsError").textContent = "Select at least one subject.";
  if (!Math.max(...points)) return $("settingsError").textContent = "At least one weight must be positive.";
  if (aliases.some(n => !n || gradeHeader.test(n)) || new Set(aliases).size !== aliases.length) {
    $("settingsError").textContent = "Use unique subject names other than Grade.";
    return;
  }
  visible = chosen;
  for (const name of aliases.slice(names.length)) {
    originalNames.push(name);
    students.forEach(p => p.scores.push({raw:"", grade:""}));
    $("reset").hidden = false;
  }
  names = aliases;
  weights = Object.fromEntries(labels.map((key,i) => [key,points[i]]));
  reportTitle = $("titleInput").value.trim() || "Class 10 results";
  passMark = +$("pass").value;
  interval = +$("interval").value;
  accent = $("accent").value;
  $("settings").close();
  clearFilters();
  refresh();
};
