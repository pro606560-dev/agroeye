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
