// หน้าคู่มือปลูก #/guide/<รหัสพืช> (task 23) ส่วนที่ 1 "พืชนี้ต้องการ" และส่วนที่ 2 "เทียบกับแปลงของฉัน"
// ตรรกะอยู่ใน js/guide-logic.js ช่วงค่าอ่านจาก crops.json ผลเทียบมาจาก scoreCrop() เดิม
// ส่วนที่ 3–5 (task 24) อยู่ใน js/views/guide-sections.js / ส่วนที่ 4 ปุ๋ย (task 25) อยู่ใน js/views/guide-fertilizer.js

const JUST_CHECKED_PLOT = "แปลงที่เพิ่งตรวจ";
const NOT_ENOUGH_SCORE_TEXT = "ข้อมูลยังไม่พอคิดคะแนนรวม";

// แปลงที่เลือกเทียบล่าสุดจากรายการแปลงที่บันทึกไว้ { cropId, id, plot, title }
let guideSelection = null;
// เลขแหล่งของหน้าคู่มือที่เปิดอยู่ ใช้ตัวเดียวกันตอนเลือกแปลงใหม่ เลขจึงไม่ซ้ำกันระหว่างส่วน
let guideCitations = null;

async function renderGuide(container, cropId) {
  container.innerHTML = `<h2 tabindex="-1">กำลังเปิดคู่มือ</h2>`;
  const [guides, crops, sources, climate] = await Promise.all([getGuides(), getCrops(), getSources(), getClimate()]);
  if (matchRoute(window.location.hash)?.param !== cropId) return; // ผู้ใช้ออกจากหน้านี้ระหว่างรอโหลด
  const guide = guideByCropId(guides, cropId);
  const crop = guide ? cropById(crops, cropId) : null;
  if (!crop) {
    container.innerHTML = guideNotFoundHtml();
  } else {
    container.innerHTML = guidePageHtml(crop, guide, sources, climate);
    setupFertilizer(container, crop, guide);
    setupCompare(container, crop, guide, climate);
    container.querySelector("#speech-slot").innerHTML = speakButtonHtml("ฟังคู่มือนี้");
    setupSpeakButton(container.querySelector(".speak-btn"), () => guideSpeech(crop, guide, climate));
  }
  container.querySelector("h2").focus({ preventScroll: true });
}

// ผลเทียบของแปลงที่เลือกอยู่ตอนนี้ ถ้ายังไม่ได้เลือกแปลงคืน null
function currentGuideCompare(crop, climate) {
  const chosen = comparePlotFor(crop.id);
  return chosen ? guideCompare(chosen.plot, crop, climate) : null;
}

// ปุ่มฟัง: ชื่อพืช → ข้อที่ต้องแก้และวิธีแก้ (ถ้าเลือกแปลงแล้ว) → ผลปุ๋ย (ถ้ากดคำนวณแล้ว task 25) → ขั้นตอนปลูก
function guideSpeech(crop, guide, climate) {
  const compare = currentGuideCompare(crop, climate);
  const fixGroups = compare ? guideFixGroups(guide, compare) : null;
  return guideSpeechSentences(crop, fixGroups, guideStepGroups(guide.steps), currentFertilizerResult(crop.id));
}

function guidePageHtml(crop, guide, sources, climate) {
  const citations = createCitations();
  guideCitations = citations;
  const needs = guideNeedsHtml(crop, citations);
  const lower = guideLowerSectionsHtml(guide, crop, currentGuideCompare(crop, climate), citations);
  return `
    <h2 class="crop-title" tabindex="-1">${escapeHtml(crop.nameTh)}</h2>
    <p class="muted">${escapeHtml(crop.group)}</p>
    <div id="speech-slot" class="slot"></div>
    ${needs}
    <section class="detail" aria-labelledby="compare-title">
      <h3 id="compare-title">เทียบกับแปลงของฉัน</h3>
      <p>เลือกแปลง แล้วดูว่าข้อไหนผ่าน ข้อไหนต้องแก้</p>
      <div id="compare-choices"></div>
      <div id="compare-result"></div>
    </section>
    ${lower}
    ${sourcesHtml(citations.codes, sources)}
    <p class="disclaimer">${DISCLAIMER}</p>
    <p class="disclaimer">${GUIDE_SOURCE_NOTE}</p>`;
}

// ---------- ส่วนที่ 1 ----------

function guideNeedsHtml(crop, citations) {
  const items = guideNeedRows(crop, citations).map((row) => `
    <li>
      <strong>${row.label}</strong>
      <p class="${row.needText === NO_VALUE_TEXT ? "no-data" : ""}">${row.needText}</p>
      ${citeHtml(row.cite)}
    </li>`).join("");
  return sectionHtml("พืชนี้ต้องการ",
    `<p>ดินและอากาศที่เหมาะกับ${escapeHtml(crop.nameTh)}</p><ul class="detail-list">${items}</ul>`);
}

// ---------- ส่วนที่ 2 ----------

function setupCompare(container, crop, guide, climate) {
  const saved = loadSavedPlots();
  container.querySelector("#compare-choices").innerHTML = compareChoicesHtml(saved);
  container.querySelector("#guide-new-check").addEventListener("click", () => {
    guideSelection = null; // กลับมาแล้วให้เห็นแปลงที่เพิ่งตรวจ
    startDraftFromGuide(crop.id);
  });
  container.querySelectorAll(".plot-pick").forEach((button) => {
    button.addEventListener("click", () => {
      const record = saved.find((item) => item.id === button.dataset.plotId);
      guideSelection = { cropId: crop.id, id: record.id, plot: record.plot, title: record.name ?? UNNAMED_PLOT };
      showGuideCompare(container, crop, guide, climate, true);
    });
  });
  showGuideCompare(container, crop, guide, climate, false);
}

// แปลงที่จะเทียบ: แปลงที่เลือกจากรายการ หรือแปลงที่เพิ่งกรอกเสร็จจากปุ่ม "ตรวจแปลงใหม่" ของคู่มือนี้
function comparePlotFor(cropId) {
  if (guideSelection?.cropId === cropId) return guideSelection;
  if (guideReturnCropId === cropId && currentPlot) {
    return { cropId, plot: currentPlot, title: currentPlot.name ?? JUST_CHECKED_PLOT, justChecked: true };
  }
  return null;
}

function showGuideCompare(container, crop, guide, climate, moveFocus) {
  const chosen = comparePlotFor(crop.id);
  const compare = chosen ? guideCompare(chosen.plot, crop, climate) : null;
  const box = container.querySelector("#compare-result");
  container.querySelectorAll(".plot-pick").forEach((button) => {
    button.setAttribute("aria-pressed", String(!chosen?.justChecked && button.dataset.plotId === chosen?.id));
  });
  box.innerHTML = chosen ? compareResultHtml(chosen, compare) : "";
  container.querySelector("#fixes-body").innerHTML = fixesBodyHtml(guide, compare, guideCitations);
  refreshFertilizer(container, crop, guide, chosen); // task 25: เติมผลแล็บของแปลงนี้ และกล่องค่าประมาณจากเซนเซอร์
  if (chosen && moveFocus) {
    const title = box.querySelector("h4");
    title.focus({ preventScroll: true });
    title.scrollIntoView({ block: "start" });
  }
}

// ถ้ายังไม่มีแปลงบันทึกเลย แสดงเฉพาะปุ่ม "ตรวจแปลงใหม่"
function compareChoicesHtml(saved) {
  const options = guideCompareOptions(saved);
  const savedHtml = options.includes("saved") ? `
    <p class="pick-title" id="plot-pick-title"><strong>เลือกแปลงที่บันทึกไว้</strong></p>
    <ul class="plot-pick-list" aria-labelledby="plot-pick-title">${saved.map(plotPickHtml).join("")}</ul>` : "";
  return `${savedHtml}
    <button type="button" class="btn ${savedHtml ? "btn-secondary" : "btn-primary"}" id="guide-new-check">ตรวจแปลงใหม่</button>
    <p class="muted">ตอบคำถามเรื่องดิน แล้วแอปจะพากลับมาหน้านี้</p>`;
}

function plotPickHtml(record) {
  return `<li><button type="button" class="btn btn-secondary plot-pick" data-plot-id="${escapeHtml(record.id)}" aria-pressed="false">
    <span>${escapeHtml(record.name ?? UNNAMED_PLOT)}</span>
    <span class="plot-pick-date">ตรวจเมื่อ ${thaiDate(record.date)}</span>
  </button></li>`;
}

// คำผลมีตัวอักษรกำกับเสมอ สีเป็นแค่ตัวช่วย
const VERDICT_CLASSES = { "ผ่าน": "verdict-ok", "ไม่ผ่าน": "verdict-bad", "ไม่ค่อยดี": "verdict-bad" };

function compareRowHtml(row) {
  return `
    <li class="why-row">
      <div class="why-head"><strong>${row.label}</strong><span class="verdict ${VERDICT_CLASSES[row.verdict] ?? ""}"><span class="visually-hidden">ผล: </span>${row.verdict}</span></div>
      <div>แปลงของคุณ: ${escapeHtml(row.plotText)}</div>
      <div>พืชต้องการ: ${row.needText}</div>
    </li>`;
}

function compareResultHtml(chosen, compare) {
  const { result, rows, enoughData } = compare;
  const score = enoughData
    ? `คะแนนรวม ${result.score} จาก 100 ความมั่นใจ${CONFIDENCE_LABELS[result.confidence]}`
    : NOT_ENOUGH_SCORE_TEXT;
  const hasProblem = rows.some((row) => row.verdict === "ไม่ผ่าน" || row.verdict === "ไม่ค่อยดี");
  const more = chosen.justChecked ? `<a class="btn btn-secondary" href="#/result">ดูพืชอื่นที่เหมาะกับแปลงนี้</a>` : "";
  return `
    <h4 class="compare-title" tabindex="-1">ผลเทียบกับ${escapeHtml(chosen.title)}</h4>
    <ul class="why-list compare-list">${rows.map(compareRowHtml).join("")}</ul>
    <p class="compare-score">${score}</p>
    ${hasProblem ? `<p><strong>ข้อที่ไม่ผ่าน ดูวิธีแก้ด้านล่าง</strong></p>` : ""}
    ${more}`;
}

function guideNotFoundHtml() {
  return `
    <h2 tabindex="-1">ไม่พบคู่มือพืชนี้</h2>
    <p>พืชนี้ยังไม่มีคู่มือปลูก หรือโหลดคู่มือไม่สำเร็จ</p>
    <a class="btn btn-primary" href="#/guides">กลับไปเลือกพืช</a>`;
}
