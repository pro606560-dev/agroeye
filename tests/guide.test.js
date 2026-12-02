// เทสต์หน้าคู่มือปลูก ส่วนที่ 1–2 (task 23): js/guide-logic.js และ js/views/guide.js

const GUIDE_PAGE_CROP_IDS = ["maize", "cassava", "longan"];

// ทุกกรณีใน test-scenarios.json (5 กรณี) × 3 พืชที่มีคู่มือ ใช้ข้อมูลอากาศในเครื่องเหมือนหน้าจริง
async function guideTestCases() {
  const [crops, scenarios, climate] = await Promise.all([loadCrops(), loadScenarios(), getClimate()]);
  const cases = [];
  scenarios.forEach((scenario) => GUIDE_PAGE_CROP_IDS.forEach((cropId) => {
    cases.push({ name: `${scenario.id}/${cropId}`, plot: plotFromScenario(scenario, PROOF_MONTH), crop: cropById(crops, cropId), climate });
  }));
  return cases;
}

test("คู่มือ ส่วน 2: ผลเทียบเท่ากับ scoreCrop() ทุกปัจจัย (5 กรณี × 3 พืช)", async () => {
  const cases = await guideTestCases();
  assertTrue(cases.length >= 9, "กรณีทดสอบน้อยกว่า 3 × 3");
  cases.forEach(({ name, plot, crop, climate }) => {
    const expected = scoreCrop(plot, crop, climate);
    const { result, rows } = guideCompare(plot, crop, climate);
    assertEqual(result, expected, `${name} คะแนนไม่ตรง`);
    assertEqual(rows.length, expected.factors.length, `${name} จำนวนแถว`);
    expected.factors.forEach((factor) => {
      const row = rows.find((r) => r.key === factor.key);
      const verdict = factor.used ? VERDICT_WORDS[factor.factorScore] : NO_VALUE_TEXT;
      assertEqual(row.verdict, verdict, `${name} ปัจจัย ${factor.key}`);
      assertEqual(row, factorRow(factor), `${name} แถว ${factor.key}`);
    });
  });
});

test("คู่มือ ส่วน 2: แถวที่ไม่ผ่านขึ้นก่อน ยังไม่มีข้อมูลอยู่ท้าย", async () => {
  let failCases = 0;
  (await guideTestCases()).forEach(({ name, plot, crop, climate }) => {
    const ranks = guideCompare(plot, crop, climate).rows.map((row) => GUIDE_VERDICT_ORDER.indexOf(row.verdict));
    ranks.forEach((rank, i) => {
      assertTrue(rank !== -1, `${name} คำผลไม่รู้จัก`);
      if (i > 0) assertTrue(ranks[i - 1] <= rank, `${name} ลำดับผิดที่แถว ${i + 1}`);
    });
    if (ranks.includes(0)) failCases++;
  });
  assertTrue(failCases > 0, "ไม่มีกรณีไหนมีข้อไม่ผ่าน เทสต์ลำดับจึงไม่ได้ตรวจอะไร");
});

test("คู่มือ ส่วน 2: เรียงแล้วข้อไม่ผ่านขึ้นก่อน แม้ในรายการเดิมจะอยู่ท้าย", () => {
  const crop = { id: "x", ph: { optimal: [5, 6], tolerable: null }, texture: { good: [], ok: [] },
    drainage: { value: "good" }, plantingMonths: { months: [5] }, tempC: { optimal: null, tolerable: null },
    rainMmYear: { optimal: null, tolerable: null }, light: { value: "full-sun" } };
  const plot = { ph: 5.5, texture: null, drainage: "good", month: 5, light: "shade" };
  const rows = guideCompare(plot, crop, null).rows;
  assertEqual(rows[0].key, "light");
  assertEqual(rows[0].verdict, "ไม่ผ่าน");
  assertEqual(rows.slice(1, 4).map((r) => r.verdict), ["ผ่าน", "ผ่าน", "ผ่าน"]);
});

test("คู่มือ ส่วน 1: ช่วงค่ามาจาก crops.json และลำไยปัจจัยแสงขึ้น \"ยังไม่มีข้อมูล\"", async () => {
  const crops = await loadCrops();
  const maize = guideNeedRows(cropById(crops, "maize"), createCitations());
  assertEqual(maize.length, 7);
  assertTrue(maize.find((r) => r.key === "ph").needText.includes("5–7"), "pH ข้าวโพดไม่ตรงกับ crops.json");
  const citations = createCitations();
  const longan = guideNeedRows(cropById(crops, "longan"), citations);
  const light = longan.find((r) => r.key === "light");
  assertEqual(light.needText, NO_VALUE_TEXT);
  assertEqual(light.cite, "", "ปัจจัยที่ไม่มีข้อมูลไม่ควรมีบรรทัดที่มา");
  assertTrue(longan.find((r) => r.key === "ph").cite.startsWith("ที่มา: แหล่ง"), "pH ลำไยไม่มีบรรทัดที่มา");
  assertTrue(citations.codes.includes("DOA-FRUIT-2566"), "ไม่มีแหล่ง DOA-FRUIT-2566 ในรายการแหล่ง");
});

test("คู่มือ ส่วน 2: ลำไยกับแปลงที่ตอบเรื่องแสง ปัจจัยแสงยังขึ้น \"ยังไม่มีข้อมูล\"", async () => {
  const longan = cropById(await loadCrops(), "longan");
  const rows = guideCompare({ ph: 6, texture: "medium", drainage: "good", month: 5, light: "full-sun" }, longan, null).rows;
  assertEqual(rows.find((r) => r.key === "light").verdict, NO_VALUE_TEXT);
  assertEqual(rows[rows.length - 1].verdict, NO_VALUE_TEXT);
});

test("คู่มือ ส่วน 2: ไม่มีแปลงบันทึก มีแค่ปุ่มตรวจแปลงใหม่ / มีแปลง มีปุ่มเลือกแปลงด้วย", () => {
  assertEqual(guideCompareOptions([]), ["new"]);
  const box = document.createElement("div");
  box.innerHTML = compareChoicesHtml([]);
  assertEqual(box.querySelectorAll("button").length, 1);
  assertTrue(box.querySelector("#guide-new-check") !== null, "ไม่พบปุ่มตรวจแปลงใหม่");
  const saved = [{ id: "p1", name: "แปลงหลังบ้าน", date: "2026-11-05T03:00:00.000Z", plot: {} }];
  assertEqual(guideCompareOptions(saved), ["saved", "new"]);
  box.innerHTML = compareChoicesHtml(saved);
  assertEqual(box.querySelectorAll(".plot-pick").length, 1);
  assertTrue(box.querySelector(".plot-pick").textContent.includes("แปลงหลังบ้าน"), "ไม่พบชื่อแปลง");
});

test("คู่มือ: กรอกเสร็จจากคู่มือกลับไปคู่มือเดิม ถ้าเริ่มแบบปกติไปหน้าผลเหมือนเดิม", () => {
  assertEqual(guideFinishHash(null), "#/result");
  assertEqual(guideFinishHash("longan"), "#/guide/longan");
});

// ---------- task 24: ส่วนที่ 3–5 ----------

async function guideAndCrop(cropId) {
  const [guides, crops] = await Promise.all([getGuides(), loadCrops()]);
  return { guide: guideByCropId(guides, cropId), crop: cropById(crops, cropId) };
}

// คืนรายการ "factor/when" ของวิธีแก้ที่แอปเลือกให้แปลงนี้
function chosenFixKeys(guide, plot, crop, climate) {
  return guideFixGroups(guide, guideCompare(plot, crop, climate)).flatMap((group) => group.fixes.map((fix) => `${fix.factor}/${fix.when}`));
}

test("คู่มือ ส่วน 3: ข้าวโพด แปลง pH 4.5 ดินเหนียว น้ำขัง ได้วิธีแก้ ph/low texture/heavy drainage/poor", async () => {
  const { guide, crop } = await guideAndCrop("maize");
  const plot = { ph: 4.5, texture: "heavy", drainage: "poor", month: 5, light: "full-sun" };
  const keys = chosenFixKeys(guide, plot, crop, await getClimate());
  ["ph/low", "texture/heavy", "drainage/poor"].forEach((key) => assertTrue(keys.includes(key), `ไม่มี ${key}`));
  ["ph/high", "texture/light"].forEach((key) => assertTrue(!keys.includes(key), `ไม่ควรมี ${key}`));
});

test("คู่มือ ส่วน 3: ข้าวโพด แปลง pH 8.0 ได้วิธีแก้ ph/high (แอมโมเนียมซัลเฟต) / pH 5.2 อยู่ในช่วง ไม่มีวิธีแก้ pH", async () => {
  const { guide, crop } = await guideAndCrop("maize");
  const base = { texture: "medium", drainage: "good", month: 5, light: "full-sun" };
  const groups = guideFixGroups(guide, guideCompare({ ...base, ph: 8.0 }, crop, null));
  const ph = groups.find((group) => group.key === "ph");
  assertEqual(ph.fixes.map((fix) => fix.when), ["high"]);
  assertTrue(ph.fixes[0].text.includes("แอมโมเนียมซัลเฟต"), "ข้อความไม่ใช่วิธีแก้ดินด่าง");
  assertEqual(chosenFixKeys(guide, { ...base, ph: 5.2 }, crop, null), []);
  assertEqual(chosenFixKeys(guide, { ...base, ph: 4.8 }, crop, null), ["ph/low"]);
});

test("คู่มือ ส่วน 3: แปลงที่ผ่านทุกข้อ ไม่มีวิธีแก้ และขึ้นข้อความ \"ผ่านทุกข้อ\"", async () => {
  const { guide, crop } = await guideAndCrop("maize");
  const compare = guideCompare({ ph: 6, texture: "medium", drainage: "good", month: 5, light: "full-sun" }, crop, null);
  assertEqual(guideFixGroups(guide, compare), []);
  const box = document.createElement("div");
  box.innerHTML = fixesBodyHtml(guide, compare, createCitations());
  assertTrue(box.textContent.includes("ผ่านทุกข้อ"), "ไม่มีข้อความผ่านทุกข้อ");
  assertEqual(box.querySelectorAll(".fix-group").length, 0);
});

test("คู่มือ ส่วน 3: ข้อไม่ผ่านที่ไม่มีวิธีแก้ในไฟล์ ขึ้น NO_DATA_TEXT / ยังไม่เลือกแปลง วิธีแก้ทั้งหมดพับไว้", async () => {
  const { guide, crop } = await guideAndCrop("longan");
  const compare = guideCompare({ ph: 4.0, texture: "medium", drainage: "good", month: 5, light: "full-sun" }, crop, null);
  const ph = guideFixGroups(guide, compare).find((group) => group.key === "ph");
  assertEqual(ph.verdict, "ไม่ผ่าน");
  assertEqual(ph.fixes, []);
  const box = document.createElement("div");
  box.innerHTML = fixesBodyHtml(guide, compare, createCitations());
  assertTrue(box.textContent.includes(NO_DATA_TEXT), "ไม่มีข้อความยังไม่มีข้อมูล");
  box.innerHTML = fixesBodyHtml(guide, null, createCitations());
  const details = box.querySelector("details");
  assertTrue(details !== null && !details.open, "ไม่มีส่วนพับ หรือเปิดค้างไว้");
  assertTrue(details.querySelector("summary").textContent.includes("ถ้าแปลงมีปัญหา"), "หัวข้อส่วนพับไม่ตรง");
  assertEqual(details.querySelectorAll(".cite").length, guide.fixes.length);
});

test("คู่มือ ส่วน 5: ลำไย problems ว่าง ยังแสดง risks เดิมจาก crops.json (วิธีแก้ null → ปรึกษาเกษตรอำเภอ)", async () => {
  const { guide, crop } = await guideAndCrop("longan");
  assertEqual(guide.problems.length, 0);
  const box = document.createElement("div");
  box.innerHTML = problemsSectionHtml(guide, crop, createCitations());
  const cards = box.querySelectorAll(".problem-card");
  assertEqual(cards.length, crop.risks.length);
  assertTrue(cards[0].textContent.includes(crop.risks[0].risk), "ไม่มีชื่อความเสี่ยงจาก crops.json");
  assertTrue(cards[0].textContent.includes("ปรึกษาเกษตรอำเภอแม่ทะ"), "วิธีแก้ null ไม่บอกให้ปรึกษาเกษตรอำเภอ");
});

test("คู่มือ ส่วน 5: ขั้นตอนเรียงตามหัวข้อ เตรียมดิน → ปลูก → ดูแล → ใส่ปุ๋ย → เก็บเกี่ยว ไม่แสดงหัวข้อว่าง", async () => {
  const { guide } = await guideAndCrop("maize");
  const groups = guideStepGroups(guide.steps);
  assertEqual(groups.map((group) => group.label), ["เตรียมดิน", "ปลูก", "ดูแล", "ใส่ปุ๋ย"]);
  assertEqual(groups.reduce((total, group) => total + group.steps.length, 0), guide.steps.length);
  assertEqual(groups[0].steps, guide.steps.filter((step) => step.stage === "prepare"));
});

// ทุกบรรทัดที่มาจากไฟล์ข้อมูล (รายการที่ไม่มีรายการซ้อนข้างใน) ต้องมี "ที่มา: แหล่ง N" และเลขแหล่งไม่ซ้ำกันระหว่างส่วน
test("คู่มือ ส่วน 3–5: ทุกบรรทัดที่มาจากไฟล์ข้อมูลมีเลขแหล่ง ทั้ง 3 พืช ทั้งเลือกและไม่เลือกแปลง", async () => {
  const plot = { ph: 4.5, texture: "heavy", drainage: "poor", month: 1, light: "shade" };
  for (const cropId of GUIDE_PAGE_CROP_IDS) {
    const { guide, crop } = await guideAndCrop(cropId);
    for (const compare of [null, guideCompare(plot, crop, null)]) {
      const citations = createCitations();
      const box = document.createElement("div");
      box.innerHTML = guideLowerSectionsHtml(guide, crop, compare, citations);
      const lines = [...box.querySelectorAll("li")].filter((li) => !li.querySelector("li") && !li.querySelector(".no-data"));
      assertTrue(lines.length >= guide.steps.length, `${cropId} บรรทัดน้อยเกินไป`);
      lines.forEach((li) => assertTrue(/ที่มา: แหล่ง \d/.test(li.querySelector(".cite")?.textContent ?? ""), `${cropId} ไม่มีที่มา: ${li.textContent.trim().slice(0, 40)}`));
      assertEqual(new Set(citations.codes).size, citations.codes.length, `${cropId} เลขแหล่งซ้ำ`);
    }
  }
});

test("คู่มือ: ปุ่มฟังอ่านชื่อพืช → ข้อที่ต้องแก้และวิธีแก้ → ขั้นตอนปลูก ไม่เหลือตัวเลขหรือสัญลักษณ์", async () => {
  const { guide, crop } = await guideAndCrop("maize");
  const groups = guideFixGroups(guide, guideCompare({ ph: 4.5, texture: "heavy", drainage: "poor", month: 5, light: "full-sun" }, crop, null));
  const sentences = guideSpeechSentences(crop, groups, guideStepGroups(guide.steps));
  assertEqual(sentences[0], toSpokenThai(`คู่มือปลูก${crop.nameTh}`));
  const fixAt = sentences.indexOf(toSpokenThai(guide.fixes[0].text));
  const stepAt = sentences.indexOf(toSpokenThai(guide.steps[0].text));
  assertTrue(fixAt > 0 && stepAt > fixAt, "ลำดับไม่ใช่ วิธีแก้ ก่อน ขั้นตอน");
  const noPlot = guideSpeechSentences(crop, null, guideStepGroups(guide.steps));
  assertTrue(!noPlot.includes(toSpokenThai(guide.fixes[0].text)), "ยังไม่เลือกแปลงไม่ควรอ่านวิธีแก้");
  const allPass = guideSpeechSentences(crop, [], guideStepGroups(guide.steps));
  assertEqual(allPass[1], toSpokenThai(ALL_PASS_TEXT));
});
