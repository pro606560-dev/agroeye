// เทสต์ปุ๋ยตามผลตรวจดิน + ค่าเซนเซอร์แบบประมาณ (task 25)
// js/fertilizer-logic.js, js/sensor.js (ชื่อค่าใหม่), js/plots-store.js (saveLabResult/latestLab), js/views/guide-fertilizer.js
// ตัวเลขเฉลยปุ๋ยเต็ม ๆ อยู่ในข้อสอบเฉลย f1–f10 (tests/expected.json) ไฟล์นี้ตรวจกฎรอบ ๆ

async function fertilizerGuide(cropId) {
  return guideByCropId(await getGuides(), cropId);
}

// ---------- findBand ----------

test("ปุ๋ย findBand: ค่าตรงขอบล่างอยู่ในขั้นนั้น (min ≤ ค่า) ค่าตรงขอบบนขึ้นขั้นถัดไป (ค่า < max)", async () => {
  const om = (await fertilizerGuide("cassava")).soilTestFertilizer.om;
  assertEqual(findBand(om, 0.6).label, "0.60–1.00", "ขอบล่าง 0.6");
  assertEqual(findBand(om, 0.59).label, "<0.60");
  assertEqual(findBand(om, 1.0).label, "1.00–2.00", "ขอบบนของขั้น 0.60–1.00");
  assertEqual(findBand(om, 2.0).label, ">2.00");
  assertEqual(findBand(om, 0).label, "<0.60", "ขั้นแรก min เป็น null = ไม่จำกัด");
  assertEqual(findBand(om, 50).label, ">2.00", "ขั้นสุดท้าย max เป็น null = ไม่จำกัด");
});

test("ปุ๋ย findBand: ค่า null, undefined, ไม่ใช่ตัวเลข หรือไม่มีตาราง คืน null", async () => {
  const om = (await fertilizerGuide("maize")).soilTestFertilizer.om;
  assertEqual(findBand(om, null), null);
  assertEqual(findBand(om, undefined), null);
  assertEqual(findBand(om, "1.5"), null);
  assertEqual(findBand(om, NaN), null);
  assertEqual(findBand(null, 1.5), null);
});

// ---------- recommendFertilizer ----------

test("ปุ๋ย: ตัวเลขทุกตัวอ่านจากตาราง ผลแล็บค่าเดียวกันได้ตัวเลขเดียวกับขั้นในไฟล์", async () => {
  for (const cropId of ["maize", "cassava", "longan"]) {
    const guide = await fertilizerGuide(cropId);
    const table = guide.soilTestFertilizer;
    table.om.forEach((band) => {
      const value = band.min ?? 0;
      assertEqual(recommendFertilizer(guide, { om: value, p: null, k: null }).n, band.n, `${cropId} OM ${value}`);
    });
    assertEqual(recommendFertilizer(guide, { om: 1, p: 1, k: 1 }).unit, table.unit);
  }
});

test("ปุ๋ย: มันสำปะหลังเลือกข้อความ ใส่ครั้งเดียว / แบ่งใส่ 2 ครั้ง ตามเกณฑ์ในไฟล์ (ข้อ f1, f2)", async () => {
  const guide = await fertilizerGuide("cassava");
  const [onceNote, splitNote] = [guide.soilTestFertilizer.splitRule.onceNote, guide.soilTestFertilizer.splitRule.splitNote]
    .map((index) => guide.soilTestFertilizer.notes[index]);
  const f1 = recommendFertilizer(guide, { om: 0.8, p: 3, k: 25 });
  assertTrue(f1.notes.includes(splitNote) && !f1.notes.includes(onceNote), "f1 เกินเกณฑ์ต้องแบ่งใส่");
  const f2 = recommendFertilizer(guide, { om: 1.5, p: 12, k: 60 });
  assertTrue(f2.notes.includes(onceNote) && !f2.notes.includes(splitNote), "f2 ไม่เกินเกณฑ์ใส่ครั้งเดียว");
  const unknown = recommendFertilizer(guide, { om: null, p: 3, k: 120 });
  assertTrue(!unknown.notes.includes(onceNote) && !unknown.notes.includes(splitNote), "ไม่มี N และ K ไม่เกิน ยังบอกไม่ได้");
});

test("ปุ๋ย: ขั้นที่มี extra ขึ้นคำแนะนำปุ๋ยอินทรีย์ (ข้อ f5) ขั้นอื่นไม่ขึ้น", async () => {
  const guide = await fertilizerGuide("maize");
  const extra = guide.soilTestFertilizer.om[0].extra.replace(/^\+\s*/, "");
  const extraNote = `ใส่เพิ่ม: ${extra}`; // notes ของตารางข้าวโพดมีคำว่าปุ๋ยอินทรีย์อยู่แล้ว จึงตรวจข้อความแบบเต็ม
  assertTrue(recommendFertilizer(guide, { om: 0.7, p: 8, k: 40 }).notes.includes(extraNote));
  assertTrue(!recommendFertilizer(guide, { om: 1.5, p: 12, k: 80 }).notes.includes(extraNote));
});

test("ปุ๋ย: ปลูกปลายฝนคูณ N ด้วยตัวคูณในไฟล์ (ข้าวโพด) พืชที่ไม่มีตัวคูณ ติ๊กแล้วไม่เปลี่ยน", async () => {
  const maize = await fertilizerGuide("maize");
  const factor = maize.soilTestFertilizer.lateRainNFactor;
  const normal = recommendFertilizer(maize, { om: 0.5, p: 1, k: 1 });
  const late = recommendFertilizer(maize, { om: 0.5, p: 1, k: 1 }, { lateRainOrIrrigated: true });
  assertEqual(late.n, normal.n * factor);
  assertEqual([late.p2o5, late.k2o, late.nFactor], [normal.p2o5, normal.k2o, factor]);
  const longan = await fertilizerGuide("longan");
  const lab = { om: 1, p: 50, k: 120 };
  assertEqual(recommendFertilizer(longan, lab, { lateRainOrIrrigated: true }), recommendFertilizer(longan, lab));
});

test("ปุ๋ย กฎ r4: มีแต่ค่าเซนเซอร์ ไม่มีผลแล็บ ไม่ได้ตัวเลขปุ๋ย / คู่มือที่ไม่มีตาราง ได้ null", async () => {
  const guide = await fertilizerGuide("cassava");
  const sensorPlot = { nitrogen: 40, phosphorus: 12, potassium: 80, sensorPh: 6.2, sensorEc: 350 };
  const fromSensor = recommendFertilizer(guide, sensorPlot);
  assertEqual([fromSensor.n, fromSensor.p2o5, fromSensor.k2o], [null, null, null]);
  assertEqual(recommendFertilizer(guide, null).n, null);
  assertEqual(recommendFertilizer(guide, { om: -1, p: "12", k: null }).p2o5, null, "ค่าติดลบหรือข้อความไม่นับ");
  const noTable = recommendFertilizer({ cropId: "x", soilTestFertilizer: null }, { om: 1, p: 1, k: 1 });
  assertEqual([noTable.n, noTable.unit, noTable.notes], [null, null, []]);
});

// ---------- ระดับโดยประมาณ ----------

test("ปุ๋ย approxLevel: P/K ได้ ต่ำ / ปานกลาง / สูง ตามขั้นในตาราง และ N คืน null", async () => {
  const cassava = await fertilizerGuide("cassava");
  assertEqual(approxLevel(cassava, "p", 3), "ต่ำ");
  assertEqual(approxLevel(cassava, "p", 12), "ปานกลาง");
  assertEqual(approxLevel(cassava, "p", 30), "สูง", "ตรงขอบขึ้นขั้นบน");
  assertEqual(approxLevel(cassava, "k", 89.9), "ปานกลาง");
  assertEqual(approxLevel(cassava, "n", 40), null, "N ไม่แปลงเป็นระดับ");
  assertEqual(approxLevel(cassava, "om", 1), null);
  assertEqual(approxLevel(cassava, "k", null), null);
  const longan = await fertilizerGuide("longan");
  assertEqual([approxLevel(longan, "k", 40), approxLevel(longan, "k", 60), approxLevel(longan, "k", 150)], ["ต่ำ", "ปานกลาง", "สูง"]);
});

test("ปุ๋ย ค่าประมาณของแปลง: ไม่มี N/P/K คืน null / มีบางค่า ค่าที่ไม่มีเป็น null", async () => {
  const guide = await fertilizerGuide("maize");
  assertEqual(sensorApproxRows(guide, { nitrogen: null, phosphorus: null, potassium: null }), null);
  assertEqual(sensorApproxRows(guide, {}), null, "แปลงเก่าไม่มีช่อง N/P/K");
  assertEqual(sensorApproxRows(guide, { nitrogen: 40, phosphorus: null, potassium: 80 }),
    { n: 40, p: { value: null, level: null }, k: { value: 80, level: "ปานกลาง" } });
});

// ---------- ฟอร์มผลแล็บ ----------

test("ปุ๋ย ฟอร์ม: ช่องว่างเป็น null จุลภาคใช้แทนจุดได้ ค่าติดลบ/ตัวหนังสือ/OM เกิน 100 บอกเหตุผล", () => {
  assertEqual(parseLabForm({ om: "", p: " ", k: "" }), { lab: { om: null, p: null, k: null }, error: null });
  assertEqual(parseLabForm({ om: "1,5", p: "12", k: "" }).lab, { om: 1.5, p: 12, k: null });
  assertTrue(parseLabForm({ om: "-1" }).error.startsWith("อินทรียวัตถุ"));
  assertTrue(parseLabForm({ p: "สิบ" }).error.startsWith("ฟอสฟอรัส"));
  assertTrue(parseLabForm({ om: "101" }).error !== null);
  assertEqual(parseLabForm({ k: "1,200" }).field, "k", "จุลภาคหลักพันต้องให้กรอกใหม่ ไม่อ่านเป็น 1.2");
  assertEqual(hasLabValue({ om: null, p: null, k: null }), false);
  assertEqual(hasLabValue({ om: null, p: 0, k: null }), true, "0 เป็นค่าที่กรอกจริง");
});

// ---------- ตัวอ่านข้อความเซนเซอร์ ----------

test("เซนเซอร์ (task 25): อ่านข้อความบอร์ด UNO ที่ไม่มี L ได้ครบ N P K PH EC", () => {
  assertEqual(parseSensorText("M=45;T=29.0;N=40;P=12;K=80;PH=6.2;EC=350"),
    { ok: true, moisture: 45, tempC: 29, light: null, nitrogen: 40, phosphorus: 12, potassium: 80, ph: 6.2, ec: 350 });
});

test("เซนเซอร์ (task 25): ข้อความเดิม M=45;T=29;L=62 ได้ผลเหมือนเดิมทุกค่า ไม่มีช่องใหม่โผล่", () => {
  assertEqual(parseSensorText("M=45;T=29;L=62"), { ok: true, moisture: 45, tempC: 29, light: 62 });
});

test("เซนเซอร์ (task 25): PH 15, EC เกิน, N ติดลบ เป็น error ภาษาไทย", () => {
  assertEqual(parseSensorText("PH=15").ok, false);
  assertTrue(parseSensorText("PH=15").error.includes("0 ถึง 14"));
  assertEqual(parseSensorText("EC=20001").ok, false);
  assertEqual(parseSensorText("N=-1").ok, false);
  assertEqual(parseSensorText("ph=7").ph, 7, "ตัวเล็กได้");
});

test("เซนเซอร์ (task 25): N/P/K เติมช่องเดิม pH/EC เก็บในแปลง แต่ไม่เติมช่อง pH และไม่เปลี่ยนคะแนน", async () => {
  const crop = (await loadCrops()).find((item) => item.id === "cassava");
  const draft = createDraft(5);
  draft.texture = "medium";
  const before = scoreCrop(buildPlot(draft), crop, null).score;
  applySensorReading(draft, parseSensorText("M=45;T=29.0;N=40;P=12;K=80;PH=6.2;EC=350"));
  const plot = buildPlot(draft);
  assertEqual([plot.nitrogen, plot.phosphorus, plot.potassium], [40, 12, 80]);
  assertEqual([plot.sensorPh, plot.sensorEc, plot.ph], [6.2, 350, null]);
  assertEqual(scoreCrop(plot, crop, null).score, before);
  assertEqual(sensorSummaryText(plot), "อุณหภูมิตอนวัด 29 องศา · pH จากเซนเซอร์ 6.2 · EC 350 µS/cm");
});

test("เซนเซอร์ (task 25): บอร์ดไม่ส่ง N/P/K ค่าที่ผู้ใช้กรอกเองไม่ถูกลบ / แปลงเก่าไม่มีช่อง pH EC ได้ null", () => {
  const draft = createDraft(5);
  draft.nitrogenText = "20";
  applySensorReading(draft, parseSensorText("M=45;T=29;L=62"));
  assertEqual(buildPlot(draft).nitrogen, 20);
  const oldDraft = createDraft(5);
  delete oldDraft.sensorPhText;
  delete oldDraft.sensorEcText;
  assertEqual([buildPlot(oldDraft).sensorPh, buildPlot(oldDraft).sensorEc], [null, null]);
});

// ---------- เก็บผลแล็บในแปลง ----------

test("ปุ๋ย แปลงเก่าไม่มี lab เปิดได้ / บันทึกผลแล็บแล้วอ่านคืนได้ / ตรวจแปลงซ้ำ ผลแล็บเดิมยังหาเจอ", () => {
  assertEqual(latestLab(null), null);
  assertEqual(latestLab({ id: "p1", date: "2026-11-01T08:00:00Z", plot: {} }), null, "แปลงเก่าไม่มี lab และไม่มี earlier");
  withCleanPlots(() => {
    const id = saveRound(null, fakeRound("ไร่มัน", ["cassava"], "2026-11-01T08:00:00Z"));
    assertEqual(latestLab(findSavedPlot(id)), null);
    assertTrue(saveLabResult(id, { om: 0.8, p: 3, k: 25 }, new Date("2026-12-01T08:00:00Z")));
    assertEqual(latestLab(findSavedPlot(id)), { om: 0.8, p: 3, k: 25, savedAt: "2026-12-01T08:00:00.000Z" });
    saveRound(id, fakeRound("ไร่มัน", ["maize"], "2026-12-02T08:00:00Z"));
    assertEqual(findSavedPlot(id).lab, undefined, "รอบใหม่ยังไม่มีผลแล็บ");
    assertEqual(latestLab(findSavedPlot(id)).om, 0.8, "หาจากรอบก่อน");
    assertEqual(saveLabResult("no-such-id", { om: 1, p: 1, k: 1 }), false);
  });
});

// ---------- หน้าจอ ----------

// สร้างส่วนที่ 4 ในกล่องที่ไม่แสดง แล้วเรียก refreshFertilizer เหมือนตอนเลือกแปลง
async function renderFertilizerBox(cropId, chosen) {
  const guide = await fertilizerGuide(cropId);
  const crop = cropById(await loadCrops(), cropId);
  const box = document.createElement("div");
  guideCitations = createCitations();
  box.innerHTML = fertilizerSectionHtml(guide, guideCitations);
  refreshFertilizer(box, crop, guide, chosen);
  return { box, guide, crop };
}

test("ปุ๋ย หน้าจอ: แปลงที่มีแต่ค่าเซนเซอร์ ไม่มีตัวเลขปุ๋ยเลย มีแต่ระดับโดยประมาณและคำเตือน", async () => {
  const { box } = await renderFertilizerBox("cassava", { plot: { nitrogen: 40, phosphorus: 12, potassium: 80 } });
  const text = box.textContent;
  assertTrue(!/\d[\d,.]*\s*(กก\.ต่อไร่|กรัมต่อต้นต่อปี)/.test(text), "ไม่ควรมีปริมาณปุ๋ย");
  assertEqual(box.querySelector("#fert-result .why-row"), null, "ไม่ควรมีแถวผลปุ๋ย");
  assertTrue(text.includes(SENSOR_APPROX_WARNING));
  assertTrue(text.includes("ปานกลาง (โดยประมาณ)") && text.includes(N_FROM_OM_TEXT));
  assertTrue(text.includes(SOIL_LAB_HINT), "ยังไม่มีผลแล็บ ต้องบอกที่ส่งดินตรวจ");
  assertEqual(guideFertilizerResult, null, "ยังไม่ได้คำนวณ ไม่มีผลให้อ่านออกเสียง");
});

test("ปุ๋ย หน้าจอ: ทุกช่องมี label / ลำไยมีกล่องเตือนขนาดต้น / ช่องติ๊กปลายฝนมีเฉพาะข้าวโพด", async () => {
  for (const cropId of ["maize", "cassava", "longan"]) {
    const { box, guide } = await renderFertilizerBox(cropId, null);
    box.querySelectorAll("input").forEach((input) => {
      assertTrue(Boolean(input.closest("label") || box.querySelector(`label[for="${input.id}"]`)), `${cropId} ช่อง ${input.id} ไม่มี label`);
    });
    assertEqual(Boolean(box.querySelector("#lab-late-rain")), cropId === "maize", `${cropId} ช่องติ๊ก`);
    assertEqual(Boolean(box.querySelector(".alert-warn")), cropId === "longan", `${cropId} กล่องเตือน`);
    assertTrue(box.textContent.includes(guide.soilTestFertilizer.basis));
    assertEqual(box.querySelector("#sensor-approx").innerHTML, "", `${cropId} ไม่เลือกแปลง ไม่มีกล่องค่าประมาณ`);
  }
});

test("ปุ๋ย หน้าจอ: ผลมันสำปะหลัง f1 แสดง ระดับในดิน + ควรใส่ ค่าที่ไม่กรอกขึ้น ยังไม่มีข้อมูล และมีที่มา", async () => {
  const guide = await fertilizerGuide("cassava");
  const citations = createCitations();
  const box = document.createElement("div");
  const lab = { om: 0.8, p: null, k: 25 };
  box.innerHTML = fertilizerResultHtml(guide, lab, recommendFertilizer(guide, lab), citations);
  const rows = [...box.querySelectorAll(".why-row")].map((row) => row.textContent.replace(/\s+/g, " ").trim());
  assertTrue(rows[0].includes("อินทรียวัตถุ 0.8% (ขั้น 0.60–1.00)") && rows[0].includes(`${formatAmount(guide.soilTestFertilizer.om[1].n)} กก.ต่อไร่`), rows[0]);
  assertTrue(rows[1].includes(NOT_ENTERED_TEXT) && rows[1].includes(NO_VALUE_TEXT), rows[1]);
  assertTrue(box.textContent.includes(NOT_SACK_TEXT));
  box.querySelectorAll(".detail-list li").forEach((li) => assertTrue(/ที่มา: แหล่ง \d/.test(li.textContent), li.textContent.slice(0, 40)));
});

test("ปุ๋ย เสียง: อ่าน 1,440 กรัมต่อต้นต่อปี และ 2.5 กก.ต่อไร่ ถูก ไม่เหลือตัวเลข / ไม่คำนวณไม่อ่านส่วนปุ๋ย", async () => {
  const longan = await fertilizerGuide("longan");
  const crop = cropById(await loadCrops(), "longan");
  const result = recommendFertilizer(longan, { om: 1.0, p: 50, k: 120 });
  const sentences = guideSpeechSentences(crop, null, guideStepGroups(longan.steps), result);
  assertTrue(sentences.includes("ไนโตรเจน ควรใส่ หนึ่งพันสี่ร้อยสี่สิบ กรัมต่อต้นต่อปี"), sentences.join(" | "));
  assertEqual(toSpokenThai(`ฟอสฟอรัส ควรใส่ ${formatAmount(2.5)} กก.ต่อไร่`), "ฟอสฟอรัส ควรใส่ สองจุดห้า กิโลกรัม ต่อไร่");
  assertTrue(sentences.every((sentence) => !/\d/.test(sentence)), "ยังมีตัวเลขเหลือ");
  const without = guideSpeechSentences(crop, null, guideStepGroups(longan.steps));
  assertTrue(!without.includes(toSpokenThai("ปุ๋ยตามผลตรวจดิน")));
});

test("ปุ๋ย: ไม่มีตัวเลขปุ๋ยจากตารางเขียนตายตัวในโค้ด (fertilizer-logic, guide-fertilizer, speech-text)", async () => {
  const guides = await getGuides();
  const amounts = new Set();
  guides.forEach((guide) => ["om", "p", "k"].forEach((name) => guide.soilTestFertilizer[name].forEach((band) => {
    [band.n, band.p2o5, band.k2o].filter((value) => value !== undefined).forEach((value) => amounts.add(value));
  })));
  // เลขหลักเดียว (2 4 5 8) ปนอยู่ในโค้ดทั่วไปได้ จึงตรวจเฉพาะเลขตั้งแต่ 2 หลักขึ้นไปและทศนิยม
  const distinctive = [...amounts].filter((value) => value >= 10 || !Number.isInteger(value));
  assertTrue(distinctive.length >= 8, "ตัวเลขในตารางน้อยผิดปกติ");
  // speech-text.js ตรวจเฉพาะส่วนเสียงปุ๋ยของ task 25 (คอมเมนต์เดิมของ task 24 มีตัวอย่างสูตรปุ๋ย 15-15-15 ซึ่งไม่ใช่ตัวเลขจากตาราง)
  const speechSource = await fetchText("js/speech-text.js");
  const sources = {
    "js/fertilizer-logic.js": await fetchText("js/fertilizer-logic.js"),
    "js/views/guide-fertilizer.js": await fetchText("js/views/guide-fertilizer.js"),
    "js/speech-text.js (เสียงปุ๋ย)": speechSource.slice(speechSource.indexOf("// ผลปุ๋ย (task 25)")),
  };
  for (const [file, source] of Object.entries(sources)) {
    assertTrue(source.length > 100, `${file} อ่านไม่ได้`);
    distinctive.forEach((value) => {
      const pattern = new RegExp(`(^|[^\\w.,])${String(value).replace(".", "\\.")}(?![\\d.,]*\\d)`);
      assertTrue(!pattern.test(source), `${file} มีเลข ${value}`);
    });
  }
});

test("ปุ๋ย ตัวตรวจข้อมูล: lateRainNFactor ต้องเป็นตัวเลขบวก splitRule ต้องชี้ข้อความที่มีจริง ไม่อย่างนั้นตัดตารางปุ๋ย", async () => {
  const good = await cleanBrokenGuide((g) => {
    g.soilTestFertilizer.lateRainNFactor = 1.5;
    g.soilTestFertilizer.notes = ["ก", "ข"];
    g.soilTestFertilizer.splitRule = { maxOnce: 8, nutrients: ["n", "k2o"], onceNote: 0, splitNote: 1 };
  });
  assertTrue(good.kept[0].soilTestFertilizer !== null, "ข้อมูลถูกต้องต้องผ่าน");
  const broken = [
    (g) => { g.soilTestFertilizer.lateRainNFactor = 0; },
    (g) => { g.soilTestFertilizer.lateRainNFactor = "1.5"; },
    (g) => { g.soilTestFertilizer.notes = ["ก"]; g.soilTestFertilizer.splitRule = { maxOnce: 8, nutrients: ["n"], onceNote: 0, splitNote: 1 }; },
    (g) => { g.soilTestFertilizer.notes = ["ก", "ข"]; g.soilTestFertilizer.splitRule = { maxOnce: 8, nutrients: ["om"], onceNote: 0, splitNote: 1 }; },
  ];
  for (const breakIt of broken) {
    const { kept, warnings } = await cleanBrokenGuide(breakIt);
    assertEqual(kept[0].soilTestFertilizer, null);
    assertTrue(warnings.length > 0, "ต้องมีคำเตือน");
  }
});
