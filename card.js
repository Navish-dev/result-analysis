// Build a standalone A4 report for one student, independent of the comparison UI.
async function reportCard(p) {
  const {PDFDocument, StandardFonts, rgb} = ReportPDF;
  const doc = await PDFDocument.create();
  const normal = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  doc.setTitle(`${reportTitle} - ${p.name}`);
  doc.setCreator("KV Gradebook");
  const color = hex => rgb(...hex.slice(1).match(/../g).map(pair => parseInt(pair,16)/255));
  const ink = color("#292328"), brand = color(accent), muted = color("#6d6261");
  const gold = color("#d7b56d"), white = rgb(1,1,1), paper = color("#faf6ef"), line = color("#e3d9cc");
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const logo = $("brand").querySelector("img");
  await logo.decode();
  canvas.width = 344;
  canvas.height = 276;
  ctx.drawImage(logo,0,0,344,276);
  const emblem = await doc.embedPng(canvas.toDataURL());
  const height = 842;
  let page;
  const rect = (x,y,w,h,fill) => page.drawRectangle({x,y:height-y-h,width:w,height:h,color:fill});
  // Keep ordinary text selectable. Use the browser's shaping for Indic scripts.
  async function write(value,x,y,size,font=normal,fill=ink,maxWidth=510,align="left") {
    const str = String(value).replace(/\s+/g," ").trim();
    if (!str) return;
    let width;
    try {
      width = font.widthOfTextAtSize(str,size);
    } catch {
      const cssFont = `${font === bold ? "bold " : ""}${size*4}px "Nirmala UI",sans-serif`;
      ctx.font = cssFont;
      canvas.width = Math.ceil(Math.min(ctx.measureText(str).width + 8, maxWidth*4));
      canvas.height = Math.ceil(size*7);
      ctx.font = cssFont;
      ctx.fillStyle = `rgb(${[fill.red,fill.green,fill.blue].map(n => Math.round(n*255)).join(",")})`;
      ctx.fillText(str,2,size*5,canvas.width-4);
      const image = await doc.embedPng(canvas.toDataURL());
      page.drawImage(image,{x:align === "right" ? x-canvas.width/4 : x, y:height-y-size/2,
        width:canvas.width/4,height:canvas.height/4});
      return;
    }
    if (width > maxWidth) { size *= maxWidth/width; width = maxWidth; }
    page.drawText(str,{x:align === "right" ? x-width : x,y:height-y,size,font,color:fill});
  }

  const statsForCard = stats.get(p);
  const summary = [
    ["TOTAL",statsForCard.count ? `${+statsForCard.total.toFixed(2)} / ${100*statsForCard.count}` : "—"],
    ["AVERAGE",score(statsForCard.average)],["BEST FIVE",score(statsForCard.best)],
    [cohort ? "GROUP RANK" : "CLASS RANK",statsForCard.rank ?? "—"],
  ];
  const perPage = 11;
  const pages = Math.ceil(visible.length/perPage);
  const previous = p.history.at(-1);
  const plan = studyPlan(p).slice(0,2);
  for (let number=0; number<pages; number++) {
    page = doc.addPage([595,height]);
    rect(0,0,595,7,brand);
    rect(0,7,595,3,gold);
    page.drawImage(emblem,{x:39,y:height-90,width:75,height:60});
    await write("केन्द्रीय विद्यालय संगठन",126,52,14,bold,brand);
    await write("Kendriya Vidyalaya Sangathan",126,72,14,bold,brand);
    await write("STUDENT REPORT",555,48,10,bold,brand,155,"right");
    await write(reportTitle,555,68,11,normal,muted,174,"right");
    rect(40,100,515,1,line);
    await write(p.name,40,132,21,bold,ink,337);
    await write(`Roll no. ${p.roll}`,555,131,11,bold,brand,164,"right");
    const details = [p.outcome && `Recorded result: ${p.outcome}`,p.best && `Recorded best 5: ${p.best}`,
      `${visible.length} visible subjects`,`${group.length} students in group`].filter(Boolean);
    await write(details.join("   /   "),40,152,9,normal,muted);
    summary.forEach((_,i) => rect(40+i*130,169,125,57,i===0 ? brand : paper));
    for (const [i,[label,value]] of summary.entries()) {
      await write(label,51+i*130,188,8,bold,i===0 ? white : muted);
      await write(value,51+i*130,212,16,bold,i===0 ? white : brand,106);
    }
    rect(40,246,515,26,brand);
    const headings = ["Subject","Mark / 100","Grade","Group avg.",previous ? "Change" : "vs avg."];
    const pos = [49,321,384,463,545];
    for (let j=0;j<headings.length;j++) await write(headings[j],pos[j],263,9,bold,white,80,j ? "right" : "left");
    let y = 272;
    for (const i of visible.slice(number*perPage,(number+1)*perPage)) {
      const cell = p.scores[i], value = mark(cell), mean = subjects[i].average;
      const ref = previous ? previous.marks[i] : mean;
      const diff = value == null || ref == null ? null : roundScore(value-ref);
      const cells = [names[i],value ?? (cell.raw || "—"),cell.grade || "—",score(mean),signed(diff)];
      for (const [j,item] of cells.entries()) {
        const hue = j === 4 && diff ? color(diff > 0 ? "#126444" : "#a13535") : ink;
        await write(item,pos[j],y+17,10,j===1 ? bold : normal,hue,j ? 53 : 190,j ? "right" : "left");
      }
      rect(40,y+26,515,.6,line);
      y += 27;
    }
    await write(previous ? `Change in marks since ${previous.name} (${previous.date}).` :
      "vs avg. is the mark minus the group average.",40,y+17,8,normal,muted);
    await write("A dash means no comparable result. Best five requires five scores. Rank uses the average of available marks.",40,y+30,8,normal,muted);
    if (number === pages-1 && plan.length) {
      y += 60;
      await write("Study priorities",40,y,13,bold,brand);
      for (const item of plan) {
        await write(`${names[item.i]}   /   ${item.n} to ${item.target}`,40,y+20,10,bold,ink);
        await write(item.task,40,y+34,9,normal,muted);
        y += 42;
      }
    }
    rect(40,763,148,1,line);
    rect(406,763,149,1,line);
    await write("Parent / guardian",40,777,9,normal,muted);
    await write("Class teacher",406,777,9,normal,muted);
    rect(40,795,515,1,gold);
    await write("KV Gradebook   /   Personal progress report",40,812,8,bold,brand);
    await write(`${new Date().toISOString().slice(0,10)}   /   ${number+1} of ${pages}`,555,812,8,normal,muted,140,"right");
  }
  return doc.save();
}

$("downloadCard").onclick = async () => {
  const button = $("downloadCard"), student = person;
  button.disabled = true;
  $("cardError").textContent = "";
  try {
    const bytes = await reportCard(student);
    const roll = student.roll.replace(/[^\p{L}\p{N}_-]/gu,"-").slice(0,60);
    downloadBlob(`Report-card-${roll}.pdf`,new Blob([bytes],{type:"application/pdf"}));
  } catch {
    $("cardError").textContent = "PDF generation failed. Choose Print and use Save as PDF.";
  } finally {
    button.disabled = false;
  }
};
