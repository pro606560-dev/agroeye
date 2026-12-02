// หน้าเลือกพืชที่อยากปลูก (#/guides) และหน้าคู่มือปลูก (#/guide/<รหัสพืช>) (task 22)
// รายชื่อพืชมาจากคู่มือที่โหลดและตรวจผ่านจริง (loadCropGuides ใน js/data.js) ไม่เขียนรายชื่อตายตัวในโค้ด

const NO_RICE_GUIDE_NOTE =
  "ยังไม่มีคู่มือข้าว ใช้เมนู \"พื้นที่นี้ปลูกอะไรดี\" เพื่อดูว่าแปลงเหมาะกับข้าวไหม";

let loadedGuides = null; // เก็บไว้ ไม่ต้องโหลดใหม่ทุกครั้ง ถ้าได้รายการว่างจะลองโหลดใหม่รอบหน้า

async function getGuides() {
  if (!loadedGuides || loadedGuides.length === 0) loadedGuides = await loadCropGuides(CROP_GUIDES_URL, await getCrops());
  return loadedGuides;
}

// รวมคู่มือกับข้อมูลพืช ได้รายการการ์ด { cropId, nameTh, group, summary } ตามลำดับในไฟล์คู่มือ
// คู่มือที่หาพืชใน crops.json ไม่เจอจะไม่แสดง (ตัวตรวจตัดไว้แล้ว แต่กันไว้อีกชั้น)
function guideCardList(guides, crops) {
  return asList(guides)
    .map((guide) => ({ guide, crop: cropById(crops, guide?.cropId) }))
    .filter(({ crop }) => crop)
    .map(({ guide, crop }) => ({
      cropId: crop.id,
      nameTh: crop.nameTh,
      group: crop.group,
      summary: guide.summary?.text ?? null, // summary ผิดรูปแบบจะเป็น null ก็แค่ไม่แสดง
    }));
}

async function renderGuidePick(container) {
  container.innerHTML = `<h2 tabindex="-1">กำลังเปิดรายชื่อพืช</h2>`;
  const [guides, crops] = await Promise.all([getGuides(), getCrops()]);
  if (window.location.hash !== "#/guides") return; // ผู้ใช้ออกจากหน้านี้ระหว่างรอโหลด
  const cards = guideCardList(guides, crops);
  container.innerHTML = cards.length > 0 ? guidePickHtml(cards) : guideLoadFailedHtml();
  container.querySelector("#retry-guides")?.addEventListener("click", () => renderGuidePick(container));
  container.querySelector("h2").focus({ preventScroll: true });
}

function guidePickHtml(cards) {
  return `
    <h2 tabindex="-1">อยากปลูกพืชอะไร</h2>
    <p>กดที่พืชเพื่อดูวิธีปลูก</p>
    <ul class="guide-list">${cards.map(guideCardHtml).join("")}</ul>
    <p class="guide-note">${NO_RICE_GUIDE_NOTE}</p>`;
}

// กดได้ทั้งการ์ด ชื่อพืชตัวใหญ่ กลุ่มพืช และสรุปสั้น ๆ จากคู่มือ
function guideCardHtml(card) {
  const summary = card.summary ? `<span class="guide-summary">${escapeHtml(card.summary)}</span>` : "";
  return `<li><a class="guide-card" href="#/guide/${encodeURIComponent(card.cropId)}">
    <span class="guide-text">
      <span class="guide-name">${escapeHtml(card.nameTh)}</span>
      <span class="guide-group">${escapeHtml(card.group)}</span>
      ${summary}
    </span>
    <span class="menu-arrow" aria-hidden="true">›</span>
  </a></li>`;
}

function guideLoadFailedHtml() {
  return `
    <h2 tabindex="-1">ยังเปิดคู่มือไม่ได้ ลองใหม่อีกครั้ง</h2>
    <button type="button" class="btn btn-primary" id="retry-guides">ลองใหม่</button>
    <a class="btn btn-secondary" href="#/home">กลับหน้าแรก</a>`;
}

// หน้าคู่มือชั่วคราว: task 23 จะใส่เนื้อหาจริง
async function renderGuide(container, cropId) {
  container.innerHTML = `<h2 tabindex="-1">กำลังเปิดคู่มือ</h2>`;
  const [guides, crops] = await Promise.all([getGuides(), getCrops()]);
  if (matchRoute(window.location.hash)?.param !== cropId) return; // ผู้ใช้ออกจากหน้านี้ระหว่างรอโหลด
  const card = guideCardList([guideByCropId(guides, cropId)], crops)[0];
  container.innerHTML = card ? guideDraftHtml(card) : guideNotFoundHtml();
  container.querySelector("h2").focus({ preventScroll: true });
}

function guideDraftHtml(card) {
  return `
    <h2 class="crop-title" tabindex="-1">${escapeHtml(card.nameTh)}</h2>
    <p class="muted">${escapeHtml(card.group)}</p>
    <p>หน้านี้กำลังทำ (task 23)</p>
    <a class="btn btn-secondary" href="#/guides">กลับไปเลือกพืช</a>`;
}

function guideNotFoundHtml() {
  return `
    <h2 tabindex="-1">ไม่พบคู่มือพืชนี้</h2>
    <p>พืชนี้ยังไม่มีคู่มือปลูก หรือโหลดคู่มือไม่สำเร็จ</p>
    <a class="btn btn-primary" href="#/guides">กลับไปเลือกพืช</a>`;
}
