// ตรวจข้อมูลคู่มือปลูกพืช (data/crop-guides.json) ของเวอร์ชัน 2.0
// แยกจาก validate.js (ของพืชเดิม) แต่ใช้ฟังก์ชันช่วยจากไฟล์นั้น: isPlainObject, asList, splitSourceCodes
// หลักการ: รายการไหนผิด ตัดทิ้งเฉพาะรายการนั้น / ถ้า cropId ผิด ตัดทิ้งทั้งคู่มือ / แอปต้องไม่พัง

// ค่าที่ยอมรับ ต้องตรงกับที่อธิบายไว้ใน "_schema" ของ data/crop-guides.json
const GUIDE_FIX_WHEN = ["low", "high", "heavy", "medium", "light", "poor", "any"];
const GUIDE_STAGES = ["prepare", "plant", "care", "fertilize", "harvest"];
const GUIDE_PROBLEM_TYPES = ["deficiency", "pest", "disease", "weather"];

// ตารางปุ๋ยมี 3 ตาราง แต่ละขั้นของตารางต้องมีตัวเลขปุ๋ยตามช่องนี้
const FERTILIZER_TABLES = { om: "n", p: "p2o5", k: "k2o" };

function isFilledText(value) {
  return typeof value === "string" && value.trim() !== "";
}

// ---------- รหัสแหล่ง ----------

// ทุกรายการที่มีข้อความต้องมี source และรหัสต้องอยู่ใน SOURCES.md
// ถ้า sourceCodes เป็น null (อ่าน SOURCES.md ไม่ได้) ตรวจแค่ว่ามี source แบบเดียวกับพืชเดิม
function checkGuideSource(item, sourceCodes) {
  if (!isFilledText(item.source)) return ["ไม่มี source"];
  if (!sourceCodes) return [];
  return splitSourceCodes(item.source)
    .filter((code) => !sourceCodes.has(code))
    .map((code) => `อ้างรหัสแหล่งที่ไม่มี: ${code}`);
}

// ---------- ตรวจรายการแต่ละชนิด (คืนรายการปัญหา ว่าง = ผ่าน) ----------

function checkSummary(item) {
  return isFilledText(item.text) ? [] : ["ไม่มี text"];
}

// factor ต้องเป็นหนึ่งใน 7 ปัจจัยของ FACTORS (js/data.js) เพื่อให้หน้าคู่มือจับคู่กับคะแนนได้
function checkFix(item) {
  const errors = [];
  if (!FACTORS.some((f) => f.key === item.factor)) errors.push(`factor ไม่รู้จัก: ${item.factor}`);
  if (!GUIDE_FIX_WHEN.includes(item.when)) errors.push(`when ไม่รู้จัก: ${item.when}`);
  if (!isFilledText(item.text)) errors.push("ไม่มี text");
  return errors;
}

function checkStep(item) {
  const errors = [];
  if (!GUIDE_STAGES.includes(item.stage)) errors.push(`stage ไม่รู้จัก: ${item.stage}`);
  if (!isFilledText(item.text)) errors.push("ไม่มี text");
  return errors;
}

function checkQuality(item) {
  return isFilledText(item.text) ? [] : ["ไม่มี text"];
}

// fix เป็น null ได้ ถ้าแหล่งไม่ได้บอกวิธีแก้ (ดู _schema)
function checkProblem(item) {
  const errors = [];
  if (!GUIDE_PROBLEM_TYPES.includes(item.type)) errors.push(`type ไม่รู้จัก: ${item.type}`);
  if (!isFilledText(item.name)) errors.push("ไม่มี name");
  if (!isFilledText(item.sign)) errors.push("ไม่มี sign");
  if (item.fix != null && !isFilledText(item.fix)) errors.push("fix ต้องเป็นข้อความหรือ null");
  return errors;
}

// ตรวจ 1 รายการ: รูปแบบของชนิดนั้น + รหัสแหล่ง
function findItemErrors(item, checkItem, sourceCodes) {
  if (!isPlainObject(item)) return ["ไม่ใช่ข้อมูลที่ถูกรูปแบบ"];
  return [...checkItem(item), ...checkGuideSource(item, sourceCodes)];
}

// เก็บเฉพาะรายการที่ผ่าน ที่ผิดเตือนใน console แล้วตัดทิ้ง
// ถ้าไม่ใช่รายการเลย ได้รายการว่าง (หน้าจอจะแสดง "ยังไม่มีข้อมูล")
function keepValidItems(cropId, listName, list, checkItem, sourceCodes) {
  if (!Array.isArray(list)) {
    if (list != null) console.warn(`คู่มือ ${cropId}: ${listName} ต้องเป็นรายการ จึงตัดทิ้ง`);
    return [];
  }
  return list.filter((item, i) => {
    const errors = findItemErrors(item, checkItem, sourceCodes);
    if (errors.length > 0) console.warn(`คู่มือ ${cropId}: ข้าม ${listName}[${i}]: ${errors.join("; ")}`);
    return errors.length === 0;
  });
}

// summary เป็นรายการเดียว ไม่ใช่ลิสต์ ถ้าผิดให้เป็น null
function keepValidSummary(cropId, summary, sourceCodes) {
  if (summary == null) return null;
  const errors = findItemErrors(summary, checkSummary, sourceCodes);
  if (errors.length === 0) return summary;
  console.warn(`คู่มือ ${cropId}: ข้าม summary: ${errors.join("; ")}`);
  return null;
}

// ---------- ตารางปุ๋ยตามค่าวิเคราะห์ดิน (ใช้จริงใน task 25 ตอนนี้แค่ตรวจรูปแบบ) ----------

// ขั้นในตารางเรียงจากน้อยไปมาก: ขั้นแรก min เป็น null, ขั้นสุดท้าย max เป็น null
// และ max ของขั้นก่อนต้องเท่ากับ min ของขั้นถัดไป เพื่อให้ค่าดินทุกค่าตกอยู่ในขั้นเดียวพอดี
// (ช่วงของขั้น: min ≤ ค่า < max ตาม _schema)
function checkTierLinks(tiers) {
  const errors = [];
  if (tiers[0].min !== null) errors.push("ขั้นแรก min ต้องเป็น null");
  if (tiers[tiers.length - 1].max !== null) errors.push("ขั้นสุดท้าย max ต้องเป็น null");
  for (let i = 0; i < tiers.length - 1; i++) {
    const { max } = tiers[i];
    const nextMin = tiers[i + 1].min;
    if (typeof max !== "number" || max !== nextMin) {
      errors.push(`ขั้นที่ ${i + 1} ถึง ${i + 2} มีช่องว่างหรือทับกัน (max ${max} ≠ min ${nextMin})`);
    }
  }
  return errors;
}

// ขั้นกลาง min ต้องน้อยกว่า max และทุกขั้นต้องมีตัวเลขปุ๋ย
function checkTierValues(tiers, amountKey) {
  const errors = [];
  tiers.forEach((tier, i) => {
    if (typeof tier.min === "number" && typeof tier.max === "number" && tier.min >= tier.max) {
      errors.push(`ขั้นที่ ${i + 1} min ต้องน้อยกว่า max`);
    }
    if (typeof tier[amountKey] !== "number") errors.push(`ขั้นที่ ${i + 1} ไม่มีตัวเลข ${amountKey}`);
  });
  return errors;
}

function checkFertilizerTable(name, tiers) {
  if (!Array.isArray(tiers) || tiers.length === 0) return [`ไม่มีตาราง ${name}`];
  if (!tiers.every(isPlainObject)) return [`ตาราง ${name} มีขั้นที่ไม่ถูกรูปแบบ`];
  const amountKey = FERTILIZER_TABLES[name];
  return [...checkTierLinks(tiers), ...checkTierValues(tiers, amountKey)]
    .map((error) => `${name}: ${error}`);
}

// task 25: ช่องเสริมที่ไม่บังคับ ถ้ามีต้องถูกรูปแบบ
// lateRainNFactor = ตัวคูณไนโตรเจนเมื่อปลูกปลายฝน/ให้น้ำ ต้องเป็นตัวเลขบวก
// splitRule = เกณฑ์เลือกข้อความ "ใส่ครั้งเดียว/แบ่งใส่" maxOnce เป็นตัวเลขบวก และ onceNote/splitNote ชี้ข้อความที่มีอยู่จริงใน notes
function checkFertilizerExtras(fertilizer) {
  const errors = [];
  const factor = fertilizer.lateRainNFactor;
  if (factor !== undefined && !(typeof factor === "number" && factor > 0)) errors.push("lateRainNFactor ต้องเป็นตัวเลขบวก");
  const rule = fertilizer.splitRule;
  if (rule === undefined) return errors;
  const notes = asList(fertilizer.notes);
  const isNoteIndex = (index) => Number.isInteger(index) && typeof notes[index] === "string";
  const goodRule = isPlainObject(rule) && typeof rule.maxOnce === "number" && rule.maxOnce > 0
    && Array.isArray(rule.nutrients) && rule.nutrients.length > 0
    && rule.nutrients.every((key) => Object.values(FERTILIZER_TABLES).includes(key))
    && isNoteIndex(rule.onceNote) && isNoteIndex(rule.splitNote);
  if (!goodRule) errors.push("splitRule ไม่ถูกรูปแบบ");
  return errors;
}

function findFertilizerErrors(fertilizer, sourceCodes) {
  if (!isPlainObject(fertilizer)) return ["ไม่ใช่ข้อมูลที่ถูกรูปแบบ"];
  const tableErrors = Object.keys(FERTILIZER_TABLES)
    .flatMap((name) => checkFertilizerTable(name, fertilizer[name]));
  return [...tableErrors, ...checkFertilizerExtras(fertilizer), ...checkGuideSource(fertilizer, sourceCodes)];
}

// ตารางปุ๋ยใช้ทั้งก้อน (ต้องมีทั้ง N P K) ถ้าส่วนไหนผิด ตัดทั้งตารางเป็น null ไม่ให้แนะนำปุ๋ยผิด ๆ
function keepValidFertilizer(cropId, fertilizer, sourceCodes) {
  if (fertilizer == null) return null;
  const errors = findFertilizerErrors(fertilizer, sourceCodes);
  if (errors.length === 0) return fertilizer;
  console.warn(`คู่มือ ${cropId}: ข้ามตารางปุ๋ย: ${errors.join("; ")}`);
  return null;
}

// ---------- ทั้งคู่มือ ----------

// คืนคู่มือฉบับใหม่ที่เหลือเฉพาะรายการที่ผ่าน (ไม่แก้ข้อมูลเดิม)
function cleanGuide(guide, sourceCodes) {
  const id = guide.cropId;
  return {
    ...guide,
    summary: keepValidSummary(id, guide.summary, sourceCodes),
    fixes: keepValidItems(id, "fixes", guide.fixes, checkFix, sourceCodes),
    steps: keepValidItems(id, "steps", guide.steps, checkStep, sourceCodes),
    quality: keepValidItems(id, "quality", guide.quality, checkQuality, sourceCodes),
    problems: keepValidItems(id, "problems", guide.problems, checkProblem, sourceCodes),
    soilTestFertilizer: keepValidFertilizer(id, guide.soilTestFertilizer, sourceCodes),
  };
}

// cropId ต้องมีอยู่ในรายการพืชที่โหลดได้ และห้ามซ้ำ ไม่อย่างนั้นตัดทั้งคู่มือ
function findGuideIdError(guide, cropIds, seenIds) {
  if (!isPlainObject(guide)) return "ไม่ใช่ข้อมูลคู่มือ";
  if (!cropIds.has(guide.cropId)) return `ไม่มีพืชรหัส ${guide.cropId} ใน crops.json`;
  if (seenIds.has(guide.cropId)) return "คู่มือของพืชนี้ซ้ำ";
  return null;
}

// try/catch กันข้อมูลแปลก ๆ ที่นึกไม่ถึง คู่มือเล่มเดียวต้องไม่ทำให้แอปล้มทั้งหมด
function cleanOneGuide(guide, cropIds, sourceCodes, seenIds) {
  try {
    const idError = findGuideIdError(guide, cropIds, seenIds);
    if (idError) {
      console.warn(`ข้ามคู่มือ ${guide?.cropId ?? "ไม่ทราบชื่อ"}: ${idError}`);
      return null;
    }
    seenIds.add(guide.cropId);
    return cleanGuide(guide, sourceCodes);
  } catch (err) {
    console.warn(`ข้ามคู่มือ ${guide?.cropId ?? "ไม่ทราบชื่อ"}: ตรวจไม่ได้: ${err.message}`);
    return null;
  }
}

// guides = รายการคู่มือจากไฟล์, crops = พืชที่ผ่านการตรวจแล้ว, sourceCodes = รหัสจาก SOURCES.md (หรือ null)
function keepValidGuides(guides, crops, sourceCodes = null) {
  const cropIds = new Set(asList(crops).map((crop) => crop.id));
  const seenIds = new Set();
  return asList(guides)
    .map((guide) => cleanOneGuide(guide, cropIds, sourceCodes, seenIds))
    .filter((guide) => guide !== null);
}
