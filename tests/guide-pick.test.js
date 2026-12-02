// เทสต์หน้าแรก 2 ทาง และหน้าเลือกพืช (task 22): js/router.js และ js/views/guide-pick.js

test("หน้าเลือกพืช: router จับคู่ #/guides และ #/guide/maize ได้", () => {
  assertEqual(matchRoute("#/guides"), { name: "guides", param: null });
  assertEqual(matchRoute("#/guide/maize"), { name: "guide", param: "maize" });
});

test("หน้าเลือกพืช: #/guide ที่ไม่มีชื่อพืช และ hash ผิดรูปคืน null", () => {
  ["#/guide", "#/guide/", "#/guides/maize", "#/guide/maize/x"]
    .forEach((hash) => assertEqual(matchRoute(hash), null, `hash "${hash}"`));
});

test("หน้าเลือกพืช: สร้างการ์ด 3 ใบจากไฟล์คู่มือจริง มีชื่อ กลุ่ม และสรุป", async () => {
  const crops = await loadCrops();
  const cards = guideCardList(await loadCropGuides(CROP_GUIDES_URL, crops), crops);
  assertEqual(cards.map((c) => c.cropId), ["maize", "cassava", "longan"]);
  assertEqual(cards.map((c) => c.group), ["พืชไร่", "พืชไร่", "ไม้ผล"]);
  cards.forEach((card) => {
    assertEqual(card.nameTh, cropById(crops, card.cropId).nameTh);
    assertTrue(typeof card.summary === "string" && card.summary.length > 0, `การ์ด ${card.cropId} ไม่มีสรุป`);
  });
});

test("หน้าเลือกพืช: คู่มือที่ไม่มีพืชใน crops.json ไม่แสดง / summary เป็น null ไม่พัง / รายการเสียได้ []", () => {
  const crops = [{ id: "maize", nameTh: "ข้าวโพด", group: "พืชไร่" }];
  const cards = guideCardList([{ cropId: "nothing" }, { cropId: "maize", summary: null }, null], crops);
  assertEqual(cards, [{ cropId: "maize", nameTh: "ข้าวโพด", group: "พืชไร่", summary: null }]);
  assertEqual(guideCardList(null, crops), []);
});

test("หน้าแรก: ปุ่มหลักไปคู่มือ ปุ่มรองไปทางเดิม และยังมีแปลงของฉัน", () => {
  const box = document.createElement("div");
  const realGetToday = window.getToday;
  window.getToday = async () => null; // ไม่ให้เทสต์ไปดึงอากาศจากเน็ตจริง
  try {
    renderHome(box);
  } finally {
    window.getToday = realGetToday;
  }
  assertEqual(box.querySelector(".btn-primary").getAttribute("href"), "#/guides");
  assertEqual(box.querySelector(".btn-secondary").getAttribute("href"), "#/input");
  assertTrue(box.querySelector('.menu-row[href="#/plots"]') !== null, "ไม่พบแถวแปลงของฉัน");
});
