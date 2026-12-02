// หน้าคู่มือปลูก ส่วนที่ 4 "ปุ๋ยตามผลตรวจดิน" (task 25)
// ตัวเลขปุ๋ยทุกตัวมาจาก recommendFertilizer() ใน js/fertilizer-logic.js ซึ่งอ่านตารางใน crop-guides.json
// ค่าจากเซนเซอร์/ชุดตรวจดินแสดงในกล่องแยกเป็นระดับโดยประมาณเท่านั้น ห้ามนำไปคำนวณปุ๋ย (กฎ r4)

const SOIL_LAB_HINT = "ส่งดินตรวจได้ที่สถานีพัฒนาที่ดินลำปาง";
const SENSOR_APPROX_WARNING = "ค่าจากเซนเซอร์เป็นค่าประมาณ ใช้ดูแนวโน้มเท่านั้น ห้ามใช้คำนวณปุ๋ย วัดตอนดินชื้นพอ ๆ กันทุกครั้ง ส่งดินตรวจที่สถานีพัฒนาที่ดินก่อนใส่ปุ๋ย";
const N_FROM_OM_TEXT = "ไนโตรเจนดูจากอินทรียวัตถุในผลแล็บ";
const LATE_RAIN_LABEL = "ปลูกปลายฝน (ก.ค.–ส.ค.) หรือมีการให้น้ำ";
const NOT_ENTERED_TEXT = "ยังไม่ได้กรอก";
const NOT_MEASURED_TEXT = "ไม่ได้วัด";

// ช่องกรอกผลแล็บ (id ของช่อง = lab-<key>)
const LAB_FORM_FIELDS = [
  { key: "om", label: "อินทรียวัตถุ (%)" },
  { key: "p", label: "ฟอสฟอรัส (mg/kg)" },
  { key: "k", label: "โพแทสเซียม (mg/kg)" },
];

// ผลปุ๋ยที่คำนวณล่าสุด ใช้ตอนกดฟังเสียง { cropId, result } ล้างทุกครั้งที่เปลี่ยนแปลงหรือเปิดหน้าใหม่
let guideFertilizerResult = null;

// ---------- HTML ส่วนที่ 4 (สร้างตอนเปิดหน้า) ----------

// จองเลขแหล่งของตารางปุ๋ยและวิธีใส่ปุ๋ยไว้ก่อน รายการแหล่งท้ายหน้าจะครบแม้ยังไม่กดคำนวณ
function fertilizerSectionHtml(guide, citations) {
  const table = guide.soilTestFertilizer;
  if (!table) return sectionHtml("ปุ๋ยตามผลตรวจดิน", noDataHtml());
  citations.cite(table.source);
  fertilizeSteps(guide).forEach((step) => citations.cite(step.source));
  return `
    <section class="detail" aria-labelledby="fert-title">
      <h3 id="fert-title">ปุ๋ยตามผลตรวจดิน</h3>
      <p>กรอกผลตรวจดินจากห้องแล็บ แล้วแอปจะบอกว่าควรใส่ธาตุอาหารเท่าไร</p>
      ${basisHtml(table)}
      <form id="lab-form" novalidate>
        <fieldset class="lab-fieldset">
          <legend>ผลตรวจดินจากห้องแล็บ</legend>
          ${LAB_FORM_FIELDS.map(labFieldHtml).join("")}
          ${typeof table.lateRainNFactor === "number" ? lateRainHtml() : ""}
        </fieldset>
        <p class="muted">กรอกไม่ครบก็ได้ ช่องที่ว่างไว้ แอปจะบอกว่ายังไม่มีข้อมูล</p>
        <button type="submit" class="btn btn-primary">คำนวณ</button>
      </form>
      <div id="lab-status" role="status"></div>
      <div id="fert-result"></div>
      <div id="sensor-approx"></div>
    </section>`;
}

// ตารางใช้ได้กับกรณีไหน (basis ในไฟล์) ต้นไม้ผล (หน่วยต่อต้น) แสดงเป็นกล่องเตือน เพราะใช้ได้กับต้นขนาดเดียว
// ห้ามย่อหรือขยายตัวเลขตามขนาดต้นเอง
function basisHtml(table) {
  if (!table.basis) return "";
  const text = `ตารางนี้ใช้กับ${escapeHtml(table.basis)}`;
  return table.unit === "g/tree/year"
    ? `<div class="alert alert-warn"><span class="alert-title">โปรดทราบ</span>${text}</div>`
    : `<p class="muted">${text}</p>`;
}

function labFieldHtml(field) {
  return `
    <div class="field">
      <label for="lab-${field.key}">${field.label}</label>
      <input class="input" id="lab-${field.key}" type="text" inputmode="decimal" autocomplete="off">
    </div>`;
}

function lateRainHtml() {
  return `
    <label class="check-row">
      <input type="checkbox" id="lab-late-rain">
      <span>${LATE_RAIN_LABEL}</span>
    </label>`;
}

function fertilizeSteps(guide) {
  return guide.steps.filter((step) => step.stage === "fertilize");
}

// ---------- ผลคำนวณ ----------

// 1 แถวต่อ 1 ธาตุ: ชื่อธาตุ / ระดับในดิน / ควรใส่ (ค่าที่ไม่ได้กรอกบอก "ยังไม่มีข้อมูล")
function fertilizerRowHtml(row, lab, result) {
  const band = result.bands[row.labKey];
  const amount = result[row.amountKey];
  const soilText = band
    ? `${row.soilName} ${formatAmount(lab[row.labKey])}${row.soilUnit} (ขั้น ${escapeHtml(band.label ?? "")})`
    : NOT_ENTERED_TEXT;
  const extra = row.amountKey === "n" && result.nFactor !== null
    ? ` (เพิ่มเป็น ${formatAmount(result.nFactor)} เท่า เพราะปลูกปลายฝนหรือมีการให้น้ำ)` : "";
  const amountHtml = amount === null
    ? `<span class="no-data">${NO_VALUE_TEXT}</span>`
    : `<strong>${formatAmount(amount)} ${fertilizerUnitText(result.unit)}</strong>${extra}`;
  return `
    <li class="why-row">
      <div class="why-head"><strong>${row.name}</strong></div>
      <div>ระดับในดิน: ${soilText}</div>
      <div>ควรใส่: ${amountHtml}</div>
    </li>`;
}

function fertilizerResultHtml(guide, lab, result, citations) {
  const table = guide.soilTestFertilizer;
  const cite = citeHtml(citations.cite(table.source));
  const notes = result.notes.map((note) => `<li>${escapeHtml(note)}${cite}</li>`).join("");
  const steps = fertilizeSteps(guide)
    .map((step) => `<li>${escapeHtml(step.text)}${citeHtml(citations.cite(step.source))}</li>`).join("");
  return `
    <h4 class="compare-title" id="fert-result-title" tabindex="-1">ปริมาณที่ควรใส่</h4>
    <ul class="why-list">${LAB_TABLES.map((row) => fertilizerRowHtml(row, lab, result)).join("")}</ul>
    <p class="muted">อ่านจาก${escapeHtml(table.table ?? "ตารางปุ๋ย")}</p>
    ${cite}
    <div class="alert"><span class="alert-title">ยังไม่ใช่สูตรปุ๋ย</span>${NOT_SACK_TEXT}</div>
    ${notes ? `<h4>ข้อควรรู้</h4><ul class="detail-list">${notes}</ul>` : ""}
    ${steps ? `<h4>วิธีใส่ปุ๋ย</h4><ol class="detail-list step-list">${steps}</ol>` : ""}`;
}

// ---------- กล่องค่าจากเซนเซอร์ (ค่าประมาณ ไม่มีตัวเลขปุ๋ย) ----------

function approxRowHtml(name, valueText, detail) {
  return `
    <li class="why-row">
      <div class="why-head"><strong>${name}</strong><span>${valueText}</span></div>
      <div>${detail}</div>
    </li>`;
}

function sensorApproxHtml(guide, plot) {
  const rows = sensorApproxRows(guide, plot);
  if (!rows) return "";
  const measured = (value) => (value === null ? NOT_MEASURED_TEXT : `ค่าที่วัดได้ ${formatAmount(value)} mg/kg`);
  const level = (item) => (item.level ? `${item.level} (โดยประมาณ)` : NOT_MEASURED_TEXT);
  return `
    <div class="sensor-approx">
      <h4>ค่าจากเซนเซอร์หรือชุดตรวจดิน (ค่าประมาณ)</h4>
      <div class="alert alert-warn"><span class="alert-title">ใช้ดูแนวโน้มเท่านั้น</span>${SENSOR_APPROX_WARNING}</div>
      <ul class="why-list">
        ${approxRowHtml("ไนโตรเจน", rows.n === null ? NOT_MEASURED_TEXT : `${formatAmount(rows.n)} mg/kg`, N_FROM_OM_TEXT)}
        ${approxRowHtml("ฟอสฟอรัส", level(rows.p), measured(rows.p.value))}
        ${approxRowHtml("โพแทสเซียม", level(rows.k), measured(rows.k.value))}
      </ul>
    </div>`;
}

// ---------- การทำงานของฟอร์ม ----------

function setupFertilizer(container, crop, guide) {
  const form = container.querySelector("#lab-form");
  if (!form) return;
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    calculateFromForm(container, crop, guide);
  });
  // ติ๊ก/เอาติ๊กออกหลังคำนวณแล้ว ให้คำนวณใหม่ทันที ผลบนจอและเสียงอ่านจะได้ไม่ใช่ค่าเก่า
  container.querySelector("#lab-late-rain")?.addEventListener("change", () => {
    if (guideFertilizerResult) calculateFromForm(container, crop, guide);
  });
}

// เรียกทุกครั้งที่แปลงที่เลือกเปลี่ยน: เติมผลแล็บที่บันทึกไว้ของแปลงนั้น (ถ้ามี) และแสดงกล่องค่าประมาณของแปลงนั้น
function refreshFertilizer(container, crop, guide, chosen) {
  const form = container.querySelector("#lab-form");
  if (!form) return;
  guideFertilizerResult = null;
  const savedLab = chosen?.id ? latestLab(findSavedPlot(chosen.id)) : null;
  LAB_FORM_FIELDS.forEach(({ key }) => {
    const value = savedLab?.[key];
    form.querySelector(`#lab-${key}`).value = value === null || value === undefined ? "" : String(value);
  });
  container.querySelector("#lab-status").replaceChildren();
  container.querySelector("#sensor-approx").innerHTML = sensorApproxHtml(guide, chosen?.plot);
  if (hasLabValue(savedLab)) {
    showFertilizerResult(container, crop, guide, savedLab, false);
    const when = savedLab.savedAt ? `เมื่อ ${thaiDate(savedLab.savedAt)} ` : "";
    showLabStatus(container, "alert-ok", `เติมผลตรวจที่บันทึกไว้${when}ให้แล้ว`);
  } else {
    container.querySelector("#fert-result").innerHTML = `<p><strong>ยังไม่มีผลตรวจดิน?</strong> ${SOIL_LAB_HINT}</p>`;
  }
}

function labFormTexts(container) {
  return Object.fromEntries(LAB_FORM_FIELDS.map(({ key }) => [key, container.querySelector(`#lab-${key}`).value]));
}

function calculateFromForm(container, crop, guide) {
  const { lab, error, field } = parseLabForm(labFormTexts(container));
  LAB_FORM_FIELDS.forEach(({ key }) => container.querySelector(`#lab-${key}`).removeAttribute("aria-invalid"));
  if (error) {
    // บอกว่าช่องไหนผิด แล้วพาไปที่ช่องนั้น ให้แก้ได้ทันที
    const box = container.querySelector(`#lab-${field}`);
    box.setAttribute("aria-invalid", "true");
    box.focus();
    return showLabStatus(container, "alert-warn", error);
  }
  if (!hasLabValue(lab)) {
    return showLabStatus(container, "alert-warn", `ยังไม่ได้กรอกผลตรวจ กรอกอย่างน้อย 1 ช่อง ถ้ายังไม่มีผลตรวจ ${SOIL_LAB_HINT}`);
  }
  showFertilizerResult(container, crop, guide, lab, true);
  saveLabForChosenPlot(container, crop, lab);
}

function showFertilizerResult(container, crop, guide, lab, moveFocus) {
  const options = { lateRainOrIrrigated: container.querySelector("#lab-late-rain")?.checked ?? false };
  const result = recommendFertilizer(guide, lab, options);
  guideFertilizerResult = { cropId: crop.id, result };
  const box = container.querySelector("#fert-result");
  box.innerHTML = fertilizerResultHtml(guide, lab, result, guideCitations);
  if (moveFocus) {
    const title = box.querySelector("#fert-result-title");
    title.focus({ preventScroll: true });
    title.scrollIntoView({ block: "start" });
  }
}

// บันทึกผลแล็บกับแปลงที่เลือกจากรายการ (แปลงที่เพิ่งตรวจแต่ยังไม่บันทึก เก็บไม่ได้ เพราะยังไม่มีในเครื่อง)
function saveLabForChosenPlot(container, crop, lab) {
  const chosen = comparePlotFor(crop.id);
  if (!chosen?.id) {
    showLabStatus(container, "", "ผลนี้ยังไม่ได้บันทึก ถ้าอยากให้แอปจำ เลือกแปลงที่บันทึกไว้ด้านบนก่อน แล้วกดคำนวณอีกครั้ง");
  } else if (saveLabResult(chosen.id, lab)) {
    showLabStatus(container, "alert-ok", `บันทึกผลตรวจไว้กับ${chosen.title}แล้ว ครั้งหน้าแอปจะเติมให้เอง`);
  } else {
    showLabStatus(container, "alert-warn", "บันทึกผลตรวจไม่สำเร็จ เครื่องนี้เก็บข้อมูลไม่ได้ แต่ผลด้านล่างยังใช้ได้");
  }
}

function showLabStatus(container, kind, message) {
  const alert = document.createElement("div");
  alert.className = `alert ${kind}`.trim(); // kind ว่าง = กล่องข้อความธรรมดา
  alert.textContent = message;
  container.querySelector("#lab-status").replaceChildren(alert);
}

// ผลปุ๋ยที่จะอ่านออกเสียง (null = ยังไม่ได้คำนวณในหน้านี้)
function currentFertilizerResult(cropId) {
  return guideFertilizerResult?.cropId === cropId ? guideFertilizerResult.result : null;
}
