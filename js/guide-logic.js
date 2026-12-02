// ตรรกะของหน้าคู่มือปลูก ส่วนที่ 1–2 (task 23) ไม่แตะหน้าจอ จึงทดสอบใน tests.html ได้
// ห้ามเขียนสูตรใหม่: ช่วงค่าที่พืชต้องการอ่านจาก crops.json ผ่าน FACTOR_RULES (js/scoring.js)
// ผลเทียบมาจาก scoreCrop() เดิม แล้วแปลงเป็นคำด้วย factorRows() (js/crop-logic.js)

// ลำดับแถวในผลเทียบ: ข้อที่ไม่ผ่านขึ้นก่อน เพราะหน้านี้เน้นว่า "ต้องแก้อะไร"
// ข้อที่ยังไม่มีข้อมูลไว้ท้ายสุด
const GUIDE_VERDICT_ORDER = ["ไม่ผ่าน", "ไม่ค่อยดี", "พอได้", "ผ่าน", NO_VALUE_TEXT];

// ส่วนที่ 1 "พืชนี้ต้องการ": 7 ปัจจัยตามลำดับใน FACTORS (js/config.js)
// คืน [{ key, label, needText, cite }] ปัจจัยที่เป็น null ได้ "ยังไม่มีข้อมูล" และไม่มีบรรทัดที่มา
function guideNeedRows(crop, citations) {
  return FACTOR_RULES.map((rule) => {
    const info = FACTORS.find((f) => f.key === rule.key);
    const range = rule.cropRange(crop);
    const need = range == null ? null : FACTOR_TEXTS[rule.key].need(range);
    return {
      key: rule.key,
      label: info.plainLabel ?? info.label,
      needText: need ?? NO_VALUE_TEXT,
      cite: need ? citations.cite(crop[rule.key]?.source) : "",
    };
  });
}

function verdictRank(row) {
  const rank = GUIDE_VERDICT_ORDER.indexOf(row.verdict);
  return rank === -1 ? GUIDE_VERDICT_ORDER.length : rank;
}

// ส่วนที่ 2 "เทียบกับแปลงของฉัน": คะแนนรวมและความมั่นใจมาจาก scoreCrop เหมือนหน้าผล
// enoughData = false ถ้าใช้ได้น้อยกว่า MIN_USED_FACTORS ปัจจัย (หน้าผลก็ไม่ให้คะแนนพืชแบบนี้)
function guideCompare(plot, crop, climate) {
  const result = scoreCrop(plot, crop, climate);
  const rows = factorRows(result).sort((a, b) => verdictRank(a) - verdictRank(b)); // sort แบบคงลำดับเดิมเมื่อผลเท่ากัน
  return { result, rows, enoughData: hasEnoughData(result) };
}

// ทางเลือกในส่วนที่ 2: ถ้ายังไม่มีแปลงบันทึกเลย มีแค่ "ตรวจแปลงใหม่"
function guideCompareOptions(savedPlots) {
  return savedPlots.length > 0 ? ["saved", "new"] : ["new"];
}

// หน้ากรอกข้อมูลเรียกตอนกรอกเสร็จ: ถ้าเริ่มจากคู่มือพืชไหน ให้กลับไปคู่มือนั้น ไม่อย่างนั้นไปหน้าผลเดิม
function guideFinishHash(returnCropId) {
  return returnCropId ? `#/guide/${encodeURIComponent(returnCropId)}` : "#/result";
}
