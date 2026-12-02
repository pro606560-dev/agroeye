// ข้อสอบเฉลยของผู้ใช้ และตารางกรณีทดสอบ ในหน้า tests.html
// อ่าน tests/expected.json อย่างเดียว ห้ามเขียนหรือแก้ไฟล์นั้น

const EXPECTED_URL = "tests/expected.json";
const SCORE_ALLOWED_DIFF = 1; // ยอมให้ต่างได้ ±1 จากการปัดเศษ

function checkScoreCase(oneCase, settings, scenarios, crops) {
  const label = `${oneCase.id}: ${oneCase.scenario} × ${oneCase.cropId}`;
  if (oneCase.expectedScore === null) return { status: "pending", text: `${label} รอผู้ใช้กรอก` };
  const scenario = scenarios.find((s) => s.id === oneCase.scenario);
  const crop = crops.find((c) => c.id === oneCase.cropId);
  if (!scenario || !crop) return { status: "fail", text: `${label} ไม่พบกรณีหรือพืช` };
  const plot = plotFromScenario(scenario, settings.month);
  const actual = scoreCrop(plot, crop, settings.climate).score;
  const passed = Math.abs(actual - oneCase.expectedScore) <= SCORE_ALLOWED_DIFF;
  return { status: passed ? "pass" : "fail", text: `${label} ได้ ${actual} เฉลย ${oneCase.expectedScore}` };
}

function rankAllScenarios(settings, scenarios, crops) {
  return scenarios.map((scenario) => ({
    scenario,
    ranked: rankCrops(plotFromScenario(scenario, settings.month), crops, settings.climate),
  }));
}

function usedFactorCount(result) {
  return result.factors.filter((factor) => factor.used).length;
}

// r1: พืชที่ข้อมูลน้อยต้องมี coverage น้อยกว่า (ใช้มะขาม ตาม tests/expected.json ที่ผู้ใช้แก้ 2 ธ.ค. 2569 เดิมใช้ลำไย)
function checkRuleR1(settings, scenarios, crops) {
  const plot = plotFromScenario(scenarios.find((s) => s.id === "hs"), settings.month);
  const coverageOf = (id) => scoreCrop(plot, crops.find((c) => c.id === id), settings.climate).coverage;
  return coverageOf("tamarind") < coverageOf("cassava");
}

// r2: ทุกกรณี พืชใน top ต้องใช้ปัจจัยได้อย่างน้อย 2 ตัว
function checkRuleR2(settings, scenarios, crops) {
  return rankAllScenarios(settings, scenarios, crops)
    .every(({ ranked }) => ranked.top.every((result) => usedFactorCount(result) >= 2));
}

// r3: scoring.js ต้องไม่อ้างถึง AI และ rankCrops ต้องไม่เรียกเน็ต
async function checkRuleR3(settings, scenarios, crops) {
  const source = await fetchText("js/scoring.js");
  if (/gemini|ai\.js|callAi|askAi/i.test(source)) return false;
  const originalFetch = window.fetch;
  let fetchCount = 0;
  window.fetch = () => { fetchCount++; return Promise.reject(new Error("ปิดเน็ตเพื่อทดสอบ")); };
  try {
    rankAllScenarios(settings, scenarios, crops);
  } finally {
    window.fetch = originalFetch;
  }
  return fetchCount === 0;
}

// r4 (task 25): มีแต่ค่าเซนเซอร์/ชุดตรวจดิน (ไม่มีผลแล็บ) ต้องไม่ได้ตัวเลขปุ๋ยเลย ทุกคู่มือ
// ลอง 2 แบบ: ผลแล็บว่างทั้งหมด และส่งข้อมูลแปลงที่มีแต่ค่าเซนเซอร์ (N/P/K mg/kg, pH, EC) เข้าไปแทนผลแล็บ
async function checkRuleR4(settings, scenarios, crops) {
  const guides = await loadCropGuides(CROP_GUIDES_URL, crops);
  const emptyLab = { om: null, p: null, k: null };
  const sensorOnlyPlot = { nitrogen: 40, phosphorus: 12, potassium: 80, sensorPh: 6.2, sensorEc: 350 };
  const noAmount = (result) => result.n === null && result.p2o5 === null && result.k2o === null;
  return guides.length > 0 && guides.every((guide) => noAmount(recommendFertilizer(guide, emptyLab, {}))
    && noAmount(recommendFertilizer(guide, sensorOnlyPlot, { lateRainOrIrrigated: true })));
}

const RULE_CHECKS = { r1: checkRuleR1, r2: checkRuleR2, r3: checkRuleR3, r4: checkRuleR4 };

// เฉลยปุ๋ย f1–f10 (task 25): n, p2o5, k2o, unit ต้องตรงทุกค่า ไม่มีค่ายอมคลาด (null ต้องเป็น null)
const FERTILIZER_KEYS = ["n", "p2o5", "k2o", "unit"];

function fertilizerText(values) {
  const amount = (value) => (value === null ? "ไม่มีข้อมูล" : value);
  return `${amount(values.n)}–${amount(values.p2o5)}–${amount(values.k2o)} ${values.unit}`;
}

function checkFertilizerCase(oneCase, guides) {
  const { om, p, k } = oneCase.lab;
  const label = `${oneCase.id}: ปุ๋ย ${oneCase.cropId} OM ${om} / P ${p} / K ${k}`;
  const guide = guideByCropId(guides, oneCase.cropId);
  if (!guide?.soilTestFertilizer) return { status: "fail", text: `${label} ไม่พบตารางปุ๋ย` };
  const actual = recommendFertilizer(guide, oneCase.lab, oneCase.options ?? {});
  const passed = FERTILIZER_KEYS.every((key) => actual[key] === oneCase.expected[key]);
  return { status: passed ? "pass" : "fail", text: `${label} ได้ ${fertilizerText(actual)} เฉลย ${fertilizerText(oneCase.expected)}` };
}

async function checkRuleCase(oneCase, settings, scenarios, crops) {
  const label = `${oneCase.id}: ${oneCase.rule}`;
  const check = RULE_CHECKS[oneCase.id];
  if (!check) return { status: "pending", text: `${label} (ยังไม่มีตัวตรวจข้อนี้)` };
  const passed = await check(settings, scenarios, crops);
  return { status: passed ? "pass" : "fail", text: label };
}

const STATUS_ICONS = { pass: "✅", fail: "❌", pending: "⬜" };

function showExamItems(items) {
  const list = document.getElementById("exam-results");
  for (const item of items) {
    const row = document.createElement("li");
    row.className = item.status;
    row.textContent = `${STATUS_ICONS[item.status]} ${item.text}`;
    list.appendChild(row);
  }
}

function showExamSummary(items) {
  const answered = items.filter((item) => item.status !== "pending");
  const passedCount = answered.filter((item) => item.status === "pass").length;
  const summary = document.getElementById("exam-summary");
  summary.textContent = `ข้อสอบเฉลย ผ่าน ${passedCount} / ${answered.length}`;
  const allPassed = answered.length > 0 && passedCount === answered.length;
  summary.className = allPassed ? "pass" : "fail";
}

function showScenarioTable(settings, scenarios, crops, bodyId = "scenario-body") {
  const nameOf = (result) => crops.find((crop) => crop.id === result.cropId).nameTh;
  const body = document.getElementById(bodyId);
  for (const { scenario, ranked } of rankAllScenarios(settings, scenarios, crops)) {
    const row = document.createElement("tr");
    addCell(row, scenario.name);
    for (const result of ranked.top) {
      addCell(row, `${nameOf(result)} ${result.score} (มั่นใจ${CONFIDENCE_LABELS[result.confidence]})`);
    }
    body.appendChild(row);
  }
}

async function showExam() {
  const expected = await fetchJson(EXPECTED_URL);
  if (!expected) {
    document.getElementById("exam-summary").textContent = "อ่าน tests/expected.json ไม่ได้";
    document.getElementById("exam-summary").className = "fail";
    return;
  }
  const crops = await loadCrops();
  const scenarios = await loadScenarios();
  const { settings } = expected;
  const items = expected.scoreCases.map((c) => checkScoreCase(c, settings, scenarios, crops));
  for (const oneCase of expected.ruleCases) {
    items.push(await checkRuleCase(oneCase, settings, scenarios, crops));
  }
  const guides = await loadCropGuides(CROP_GUIDES_URL, crops);
  for (const oneCase of expected.fertilizerCases ?? []) items.push(checkFertilizerCase(oneCase, guides));
  showExamSummary(items);
  showExamItems(items);
  showScenarioTable(settings, scenarios, crops);
  // ตารางที่ 2 ใช้ข้อมูลอากาศจริง (task 10) ข้อสอบเฉลยด้านบนยังไม่ใช้ข้อมูลอากาศเหมือนเดิม
  const withClimate = { ...settings, climate: await getClimate() };
  showScenarioTable(withClimate, scenarios, crops, "scenario-climate-body");
}
