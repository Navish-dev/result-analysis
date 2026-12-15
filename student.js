// Only the built-in demonstration gets simulated earlier exams.
function addSampleHistory(roster) {
  for (const p of roster) {
    p.history = ["Unit test","Midterm","Pre-board"].map((name,j) => ({
      name, date: ["2025-07-16","2025-09-25","2025-12-12"][j],
      marks: p.scores.map((cell,i) => {
        const n = mark(cell);
        return n == null ? null : Math.max(0,Math.min(100,n-12+j*4+((p.id+1)*(i+3)+7*j)%15-7));
      }),
    }));
  }
}

function setStudentView(id) {
  for (const button of $("studentViews").children) {
    const selected = button.getAttribute("aria-controls") === id;
    button.setAttribute("aria-pressed",selected);
    $(button.getAttribute("aria-controls")).hidden = !selected;
  }
}
for (const button of $("studentViews").children) {
  button.onclick = () => setStudentView(button.getAttribute("aria-controls"));
}
for (const mode of ["paired","gap"]) {
  $(mode).onclick = () => {
    $("paired").setAttribute("aria-pressed",mode === "paired");
    $("gap").setAttribute("aria-pressed",mode === "gap");
    openProfile(person);
  };
}
const signed = n => n == null ? "—" : `${n > 0 ? "+" : ""}${roundScore(n)}`;
const averageOf = values => values.length ? roundScore(values.reduce((a,b) => a+b,0)/values.length) : null;

function comparisonText(p,peer,gapMode) {
  const gaps = [];
  for (const i of visible) {
    const n = mark(p.scores[i]), ref = peer ? mark(peer.scores[i]) : subjects[i].average;
    if (n != null && ref != null) gaps.push(n-ref);
  }
  if (!gaps.length) return "No subjects have scores on both sides.";
  const target = peer ? peer.name : (cohort ? "group average" : "class average");
  return `${signed(averageOf(gaps))} points vs ${target} across ${plural(gaps.length,"shared subject")}.` +
    (gapMode ? " Left of centre is lower; right is higher." : "");
}

function practiceTask(name) {
  if (/math|algebra|geometry/i.test(name)) return "Solve five mixed problems. Mark the first incorrect step and redo those questions tomorrow.";
  if (/social|history|geography|civic/i.test(name)) return "Write a three-point answer from memory. Check dates, places and causes against the chapter.";
  if (/science|physics|chemistry|biology/i.test(name)) return "Explain one concept with a labelled diagram, then answer three application questions without notes.";
  if (/english|hindi|sanskrit|language/i.test(name)) return "Read a short passage and write a summary. Check five sentences for grammar and spelling.";
  if (/computer|technology|informatics/i.test(name)) return "Recreate one practical exercise without instructions. Record where you needed help and repeat that step.";
  return "Review two missed questions, explain each correction and retry them without notes in two days.";
}

function studyPlan(p) {
  const items = [];
  for (const i of visible) {
    const n = mark(p.scores[i]);
    if (n == null) continue;
    const previous = p.history.findLast(exam => exam.marks[i] != null)?.marks[i];
    const change = previous == null ? null : roundScore(n-previous);
    const target = n < passMark ? passMark : Math.min(100, Math.max(Math.ceil(n+5),previous ?? 0));
    const reason = n < passMark ? `${roundScore(passMark-n)} points to the pass mark.` :
      change != null && change < 0 ? `Down ${-change} from ${previous}.` :
      change > 0 ? `Up ${change} from ${previous}.` : n === 100 ? "Full marks." : `Aim for ${target} next.`;
    items.push({i, n, target, change, reason, task:practiceTask(originalNames[i])});
  }
  // Prioritise below-threshold subjects, then declines and the lowest marks.
  return items.sort((a,b) => Number(b.n < passMark)-Number(a.n < passMark) ||
    Math.min(0,a.change)-Math.min(0,b.change) || a.n-b.n);
}

function renderStudentTools(p) {
  $("cardError").textContent = "";
  $("plan").replaceChildren();
  const items = studyPlan(p);
  if (!items.length) element($("plan"),"p","sub","Add valid marks to get a study plan.");
  items.forEach((item,position) => {
    const block = element($("plan"),"div","advice");
    const title = element(block,"div","between");
    element(title,"b","",`${position+1}. ${names[item.i]}`);
    element(title,"span","goal",`${item.n} → ${item.target}`);
    element(block,"p","",`${item.reason} ${item.task}`);
  });
  const choice = $("trendSubject").value;
  $("trendSubject").replaceChildren(new Option("Overall average","overall"));
  for (const i of visible) $("trendSubject").add(new Option(names[i],i));
  if (choice && visible.includes(Number(choice))) $("trendSubject").value = choice;
  renderProgress();
}

function progressSeries(p,selection) {
  const exams = [...p.history,{name:"Current",date:"",marks:p.scores.map(mark)}];
  const indices = selection === "overall"
    ? visible.filter(i => exams.every(exam => exam.marks[i] != null))
    : [+selection];
  const points = exams.map(exam => ({
    ...exam, value:averageOf(indices.map(i => exam.marks[i]).filter(n => n != null)),
  }));
  const last = points.at(-1).value, prior = points.at(-2)?.value;
  return {points, count:indices.length, change:last == null || prior == null ? null : roundScore(last-prior)};
}

function trendGraph(points) {
  const width = Math.max(500,points.length*105);
  const graph = document.createElementNS("http://www.w3.org/2000/svg","svg");
  graph.setAttribute("viewBox",`0 0 ${width} 206`);
  graph.setAttribute("aria-hidden","true");
  graph.style.minWidth = `${points.length*65}px`;
  function shape(tag,attrs,text="") {
    const el = document.createElementNS(graph.namespaceURI,tag);
    for (const [k,v] of Object.entries(attrs)) el.setAttribute(k,v);
    el.textContent = text;
    graph.append(el);
  }
  const y = n => 162 - n*1.33;
  for (const n of [0,25,50,75,100]) {
    shape("line",{x1:39,x2:width-14,y1:y(n),y2:y(n),stroke:"var(--line)"});
    shape("text",{x:29,y:y(n)+4,"text-anchor":"end"},n);
  }
  let previous;
  points.forEach(({value,name},j) => {
    const x = 76+(width-132)*j/(points.length-1);
    shape("text",{x,y:190,"text-anchor":"middle"},name.length > 13 ? `${name.slice(0,12)}…` : name);
    if (value == null) { previous = null; return; }
    if (previous) shape("line",{x1:previous.x,y1:previous.y,x2:x,y2:y(value),stroke:"var(--accent)","stroke-width":3});
    shape("circle",{cx:x,cy:y(value),r:5,fill:"var(--accent)",stroke:"var(--accent)","stroke-width":2});
    shape("text",{x,y:y(value)-12,"text-anchor":"middle","font-weight":700},value);
    previous = {x,y:y(value)};
  });
  return graph;
}

function renderProgress() {
  const selection = $("trendSubject").value;
  const {points,count,change} = progressSeries(person,selection);
  const context = selection === "overall" ? ` across ${plural(count,"subject")} scored in every exam` : "";
  $("trendSummary").textContent = !person.history.length ?
    "Only the current exam is available. Add earlier marks here or import a past exam for the class." :
    change == null ? "No comparable scores for the latest two exams. Select an individual subject." :
    `${signed(change)} points since ${points.at(-2).name}${context}.`;
  $("trendChart").replaceChildren();
  if (points.length > 1 && points.some(point => point.value != null)) {
    $("trendChart").append(trendGraph(points));
  }
  $("pastList").replaceChildren();
  points.forEach((exam,index) => {
    const current = index === points.length-1;
    const row = element($("pastList"),current ? "div" : "button","between examRow");
    const title = element(row,"span","",exam.name);
    if (!current) {
      element(title,"small","sub",`${exam.date} · Edit`);
      row.onclick = () => openExam(false,person.history[index]);
    }
    element(row,"b","",score(exam.value));
  });
}
$("trendSubject").onchange = renderProgress;

const matchKey = value => value.toLowerCase().trim().replace(/\s+/g," ");
function uniqueIds(roster) {
  const map = new Map();
  for (const p of roster) {
    if (!p.suppliedId) continue;
    const key = matchKey(p.roll);
    map.set(key,map.has(key) ? null : p);
  }
  return map;
}
const sameExam = (a,b) => a.date === b.date && matchKey(a.name) === matchKey(b.name);
const sortExams = p => p.history.sort((a,b) => a.date.localeCompare(b.date));

function importExam(sheet,exam) {
  const previous = parseSheet(sheet);
  const byId = uniqueIds(previous.students);
  const columns = previous.names.map(matchKey);
  const mapping = names.map((name,i) => {
    const keys = [name, originalNames[i]].map(matchKey);
    const j = columns.findIndex(key => keys.includes(key));
    return j >= 0 && columns.lastIndexOf(columns[j]) === j ? j : -1;
  });
  const updates = [];
  for (const [id,p] of uniqueIds(students)) {
    const other = byId.get(id);
    if (!p || !other || p.history.some(item => sameExam(item,exam))) continue;
    if (p.suppliedName && other.suppliedName && matchKey(p.name) !== matchKey(other.name)) continue;
    const marks = mapping.map(i => i === -1 ? null : mark(other.scores[i]));
    if (marks.some(n => n != null)) updates.push({p,marks});
  }
  if (!updates.length) throw Error("No new matches. Check unique roll numbers, names, subjects and the exam date.");
  for (const {p,marks} of updates) {
    p.history.push({...exam,marks});
    sortExams(p);
  }
  $("examNotice").textContent = `${exam.name} added for ${updates.length} of ${students.length} students. Unmatched or duplicate records were skipped. Export students to keep history.`;
}

function openExam(wholeClass,existing=null) {
  const form = $("examForm");
  form.reset();
  $("examError").textContent = "";
  $("examTitle").textContent = wholeClass ? "Import past exam" : `Past exam · ${person.name}`;
  $("examName").value = existing?.name ?? "";
  const now = new Date();
  $("examDate").max = new Date(now-now.getTimezoneOffset()*60000).toISOString().slice(0,10);
  $("examDate").value = existing?.date ?? "";
  $("examUpload").hidden = !wholeClass;
  $("examFile").required = wholeClass;
  $("priorMarks").replaceChildren();
  const marks = wholeClass ? [] : names.map((name,i) => {
    const label = element($("priorMarks"),"label","",name);
    const field = input(label,"number",existing?.marks[i] ?? "",name);
    Object.assign(field,{min:0,max:100,step:"any",placeholder:"—"});
    return field;
  });
  $("removeExam").hidden = !existing;
  $("removeExam").onclick = () => {
    person.history = person.history.filter(item => item !== existing);
    $("examDialog").close();
    $("reset").hidden = false;
    renderStudentTools(person);
  };
  form.onsubmit = async event => {
    event.preventDefault();
    const exam = {name:$("examName").value.trim(),date:$("examDate").value};
    $("saveExam").disabled = true;
    try {
      if (!exam.name) throw Error("Enter an exam name.");
      if (wholeClass) {
        const file = $("examFile").files[0];
        const data = await readFile(file);
        if (!$("examDialog").open || file !== $("examFile").files[0]) return;
        importExam(data.sheet,exam);
      } else {
        exam.marks = marks.map(field => field.value === "" ? null : +field.value);
        if (exam.marks.every(n => n == null)) throw Error("Enter at least one mark.");
        if (person.history.some(item => item !== existing && sameExam(item,exam))) throw Error("That exam already exists. Select it to edit.");
        if (existing) Object.assign(existing,exam);
        else person.history.push(exam);
        sortExams(person);
        renderStudentTools(person);
      }
      $("reset").hidden = false;
      $("examDialog").close();
    } catch (error) {
      $("examError").textContent = error.message;
    } finally {
      $("saveExam").disabled = false;
    }
  };
  $("examDialog").showModal();
}
$("pastClass").onclick = () => openExam(true);
$("pastStudent").onclick = () => openExam(false);
