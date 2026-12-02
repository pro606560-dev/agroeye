// หน้าคู่มือปลูก ส่วนที่ 3–5 (task 24): วิธีแก้ ปุ๋ย (เว้นไว้ task 25) ขั้นตอนปลูก คุณภาพ ปัญหาที่พบบ่อย
// ข้อความทุกบรรทัดมาจาก crop-guides.json หรือ crops.json พร้อม "ที่มา: แหล่ง N" ห้ามเติมคำแนะนำเอง
// เลขแหล่งใช้ createCitations() ตัวเดียวกันทั้งหน้า (ส่งเข้ามาเป็น citations)

const ASK_DISTRICT_TEXT = "ปรึกษาเกษตรอำเภอแม่ทะ";
const GUIDE_SOURCE_NOTE = "คำแนะนำในคู่มือมาจากผลทดลองของกรมวิชาการเกษตรในพื้นที่อื่น ไม่ใช่ลำปางโดยตรง";

function factorLabel(key) {
  const info = FACTORS.find((f) => f.key === key);
  return info.plainLabel ?? info.label;
}

// ---------- ส่วนที่ 3 ----------

function fixItemHtml(fix, citations) {
  return `<li>${escapeHtml(fix.text)}${citeHtml(citations.cite(fix.source))}</li>`;
}

// 1 กล่องต่อ 1 ปัจจัยที่ต้องแก้ ถ้าไม่มีวิธีแก้ในไฟล์ บอกตรง ๆ ว่ายังไม่มีข้อมูล
function fixGroupHtml(group, citations) {
  const body = group.fixes.length > 0
    ? `<ul class="detail-list">${group.fixes.map((fix) => fixItemHtml(fix, citations)).join("")}</ul>`
    : noDataHtml();
  return `
    <li class="fix-group">
      <div class="why-head"><h4>${group.label}</h4><span class="verdict ${VERDICT_CLASSES[group.verdict] ?? ""}"><span class="visually-hidden">ผล: </span>${group.verdict}</span></div>
      ${body}
    </li>`;
}

// ยังไม่ได้เลือกแปลง: วิธีแก้ทั้งหมดของพืชนี้ แยกตามปัจจัย พับไว้ (<details> บอกสถานะเปิด/ปิดให้โปรแกรมอ่านหน้าจอเอง)
function allFixesHtml(guide, citations) {
  if (guide.fixes.length === 0) return noDataHtml();
  const keys = [...new Set(guide.fixes.map((fix) => fix.factor))];
  const groups = keys.map((key) => `
    <li><strong>${factorLabel(key)}</strong>
      <ul class="detail-list">${guide.fixes.filter((fix) => fix.factor === key).map((fix) => fixItemHtml(fix, citations)).join("")}</ul>
    </li>`).join("");
  return `
    <p>เลือกแปลงด้านบน แล้วจะเห็นเฉพาะข้อที่แปลงนั้นต้องแก้</p>
    <details class="guide-more">
      <summary>ถ้าแปลงมีปัญหา… ดูวิธีแก้ทั้งหมด</summary>
      <ul class="detail-list">${groups}</ul>
    </details>`;
}

// เนื้อในส่วนที่ 3 (หน้าจอเรียกใหม่ทุกครั้งที่เลือกแปลง) compare = null ถ้ายังไม่ได้เลือกแปลง
function fixesBodyHtml(guide, compare, citations) {
  if (!compare) return allFixesHtml(guide, citations);
  const groups = guideFixGroups(guide, compare);
  if (groups.length === 0) return `<p class="all-pass">${ALL_PASS_TEXT}</p>`;
  return `<ul class="fix-list">${groups.map((group) => fixGroupHtml(group, citations)).join("")}</ul>`;
}

// ให้เลขแหล่งของวิธีแก้ทุกข้อไว้ก่อน เลขแหล่งจะไม่เปลี่ยนเมื่อเลือกแปลงใหม่ และรายการแหล่งท้ายหน้าครบเสมอ
function fixesSectionHtml(guide, compare, citations) {
  guide.fixes.forEach((fix) => citations.cite(fix.source));
  return `
    <section class="detail" aria-labelledby="fixes-title">
      <h3 id="fixes-title">วิธีแก้ให้แปลงเหมาะขึ้น</h3>
      <div id="fixes-body">${fixesBodyHtml(guide, compare, citations)}</div>
    </section>`;
}

// ---------- ส่วนที่ 4 (ทำจริงใน task 25) ----------

function fertilizerSoonHtml() {
  return sectionHtml("ปุ๋ยตามผลตรวจดิน", `<p class="muted">เร็ว ๆ นี้</p>`);
}

// ---------- ส่วนที่ 5 ----------

function stepGroupHtml(group, citations) {
  const items = group.steps.map((step) => `<li>${escapeHtml(step.text)}${citeHtml(citations.cite(step.source))}</li>`);
  return `<h4>${group.label}</h4><ol class="detail-list step-list">${items.join("")}</ol>`;
}

// ขั้นตอนจากคู่มือ แล้วต่อด้วยข้อมูลเดิมของหน้าพืช (careHtml, cycleHtml ใน js/views/crop.js)
// วิธีดูแลใน crops.json ที่ว่าง ไม่แสดงกล่อง "ยังไม่มีข้อมูล" เพราะขั้นตอนดูแลจากคู่มืออยู่ด้านบนแล้ว
function stepsSectionHtml(guide, crop, citations) {
  const groups = guideStepGroups(guide.steps);
  const steps = groups.length > 0 ? groups.map((group) => stepGroupHtml(group, citations)).join("") : noDataHtml();
  const care = crop.care.length > 0 ? careHtml(crop.care, citations) : "";
  return `
    ${sectionHtml("ขั้นตอนปลูกและดูแล", steps)}
    ${care}
    ${cycleHtml(crop, citations)}
    <a class="btn btn-secondary" href="#/calendar">ดูในปฏิทินปลูก</a>`;
}

function qualitySectionHtml(guide, citations) {
  if (guide.quality.length === 0) return sectionHtml("ได้ผลผลิตคุณภาพ", noDataHtml());
  const items = guide.quality.map((item) => `<li>${escapeHtml(item.text)}${citeHtml(citations.cite(item.source))}</li>`);
  return sectionHtml("ได้ผลผลิตคุณภาพ", `<ul class="detail-list">${items.join("")}</ul>`);
}

// การ์ด: ชื่อ / อาการที่เห็น / วิธีแก้ (ไม่มีวิธีแก้ในแหล่ง → ให้ปรึกษาเกษตรอำเภอ)
function problemCardHtml(card, citations) {
  return `
    <li class="problem-card">
      <h4>${escapeHtml(card.name)}</h4>
      ${card.sign ? `<p>อาการที่เห็น: ${escapeHtml(card.sign)}</p>` : ""}
      <p${card.fix ? "" : ` class="no-data"`}>วิธีแก้: ${escapeHtml(card.fix ?? ASK_DISTRICT_TEXT)}</p>
      ${citeHtml(citations.cite(card.source))}
    </li>`;
}

function problemsSectionHtml(guide, crop, citations) {
  const cards = guideProblemCards(guide, crop);
  if (cards.length === 0) return sectionHtml("ปัญหาที่พบบ่อย", noDataHtml());
  return sectionHtml("ปัญหาที่พบบ่อย", `<ul class="problem-list">${cards.map((card) => problemCardHtml(card, citations)).join("")}</ul>`);
}

// ส่วนที่ 3–5 ต่อจากส่วนที่ 2 ตามลำดับในแผน (docs/V2-HANDOFF.md)
function guideLowerSectionsHtml(guide, crop, compare, citations) {
  return [
    fixesSectionHtml(guide, compare, citations),
    fertilizerSoonHtml(),
    stepsSectionHtml(guide, crop, citations),
    qualitySectionHtml(guide, citations),
    problemsSectionHtml(guide, crop, citations),
  ].join("");
}
