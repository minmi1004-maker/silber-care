// 시설이 직접 올린 정보(소개·사진·식단표·주간 프로그램·공지사항·비용 안내)를 그리는 공통 코드
// 시니어 케어 시설 상세(facility.html)와 시설 홈페이지(facility-home.html, 주소 /h/시설번호)가 함께 써요.
// 저장 위치: facility_info.intro·photos, extra.headline·tags·costInfo·menu·weekly·notices (SQL 변경 없음)
window.FacX = (() => {
  const esc = (x) => String(x ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const str = (v) => (typeof v === "string" ? v.trim() : "");
  const para = (t) => t.split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`).join("");
  const DAYS = [["mon", "월"], ["tue", "화"], ["wed", "수"], ["thu", "목"], ["fri", "금"], ["sat", "토"], ["sun", "일"]];
  const homeUrl = (id) => `/h/${encodeURIComponent(id)}`;
  const safeImg = (u) => (typeof u === "string" && u.startsWith(`${(window.SUPABASE_CONFIG || {}).url}/storage/v1/object/public/`) ? u : "");

  // 공지사항: 고정한 글 먼저, 그다음 최근 글
  function noticeList(X) {
    const list = (Array.isArray(X?.notices) ? X.notices : []).filter((n) => n && str(n.title));
    return list.sort((a, b) => (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || String(b.date || "").localeCompare(String(a.date || "")));
  }
  const menuOf = (X) => { const m = X?.menu || {}; return { title: str(m.title), img: safeImg(m.img), text: str(m.text) }; };
  const weeklyOf = (X) => DAYS.map(([k, d]) => [d, str(X?.weekly?.[k])]).filter(([, t]) => t);
  const day = (s) => (s ? new Date(s).toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric" }) : "");

  function notices(X, { limit = 20 } = {}) {
    const list = noticeList(X).slice(0, limit);
    if (!list.length) return "";
    return `<div class="fx-notices">${list.map((n, i) => `
      <details class="fx-notice"${i === 0 ? " open" : ""}>
        <summary>${n.pin ? `<span class="fx-pin">공지</span>` : ""}<b>${esc(n.title)}</b><span class="muted small">${esc(day(n.date))}</span></summary>
        ${str(n.body) ? `<div class="fx-notice-body">${para(str(n.body))}</div>` : ""}
      </details>`).join("")}</div>`;
  }
  function menu(X) {
    const m = menuOf(X);
    if (!m.img && !m.text) return "";
    return `<div class="fx-menu">
      ${m.title ? `<p class="fx-sub">${esc(m.title)}</p>` : ""}
      ${m.img ? `<button type="button" class="fx-menu-img" data-fx-img="${esc(m.img)}" aria-label="식단표 크게 보기"><img src="${esc(m.img)}" alt="식단표" loading="lazy" /><span>🔍 크게 보기</span></button>` : ""}
      ${m.text ? `<div class="fx-menu-text">${para(m.text)}</div>` : ""}
    </div>`;
  }
  function weekly(X) {
    const w = weeklyOf(X);
    if (!w.length) return "";
    return `<table class="info-table fx-week">${w.map(([d, t]) => `<tr><th>${d}요일</th><td>${esc(t).replace(/\n/g, "<br>")}</td></tr>`).join("")}</table>`;
  }

  // 시니어 케어 시설 상세의 "시설 소식" 묶음 (공지·식단·주간 프로그램)
  function news(f) {
    const X = f.extra || {};
    const parts = [
      ["📢 공지사항", notices(X, { limit: 3 })], ["🍚 식단표", menu(X)], ["🗓️ 주간 프로그램", weekly(X)],
    ].filter(([, h]) => h);
    if (!parts.length) return "";
    return `<div class="fi fx-news">
      <div class="fi-head"><h2 class="section-title">시설 소식</h2><span class="fi-tag">✔ 업체 제공</span></div>
      ${parts.map(([t, h]) => `<h3 class="fx-h3">${t}</h3>${h}`).join("")}
      ${f.info ? `<p class="fi-src"><a href="${homeUrl(f.id)}" target="_blank" rel="noopener">시설 홈페이지에서 전체 보기 ›</a></p>` : ""}
    </div>`;
  }

  // 시설 소개: 사진(갤러리) + 한 줄 제목 + 소개 + 특징 태그
  function intro(f) {
    const photos = f.photos || [];
  const headline = typeof f.extra?.headline === "string" ? f.extra.headline.trim() : "";
  const tags = (Array.isArray(f.extra?.tags) ? f.extra.tags : []).filter((t) => typeof t === "string" && t.trim()).slice(0, 8);
  const introText = f.info?.intro ? String(f.info.intro).trim() : "";
    return photos.length || introText || headline || tags.length ? `
    <div class="fi">
      <div class="fi-head"><h2 class="section-title">시설 소개</h2><span class="fi-tag">✔ 업체 제공</span></div>
      ${photos.length ? `
      <div class="fi-wrap"><div class="fi-gallery g${Math.min(photos.length, 5)}" aria-label="시설 사진 ${photos.length}장">
        ${photos.map((u, i) => `<button type="button" class="fi-ph" data-ph="${i}" aria-label="사진 ${i + 1} 크게 보기">
          <img src="${esc(u)}" alt="${esc(f.name)} 사진 ${i + 1}" ${i ? `loading="lazy"` : ""} />
          ${i === 4 && photos.length > 5 ? `<span class="fi-more">+${photos.length - 5}<small>사진 모두 보기</small></span>` : ""}
        </button>`).join("")}
      </div>${photos.length > 1 ? `<span class="fi-count"><span class="fi-cd">📷 사진 ${photos.length}장</span><span class="fi-cm">📷 <b>1</b> / ${photos.length}</span></span>` : ""}</div>
      ${photos.length > 1 ? `<div class="fi-thumbs">${photos.map((u, i) => `<button type="button" data-th="${i}" class="${i ? "" : "on"}" aria-label="사진 ${i + 1}"><img src="${esc(u)}" alt="" loading="lazy" /></button>`).join("")}</div>` : ""}` : ""}
      ${introText || headline || tags.length ? `
      <div class="fi-text">
        ${headline ? `<h3>${esc(headline)}</h3>` : ""}
        ${introText ? introText.split(/\n{2,}/).map((para) => `<p>${esc(para).replace(/\n/g, "<br>")}</p>`).join("") : ""}
        ${tags.length ? `<ul class="fi-points">${tags.map((t) => `<li>${esc(t.trim())}</li>`).join("")}</ul>` : ""}
      </div>` : ""}
      <p class="fi-src">이 소개와 사진은 시설에서 제공한 내용이에요. 실제와 다를 수 있으니 이용 전에 문의로 확인해 주세요.</p>
    </div>` : "";
  }

  // 식단표 사진 누르면 크게 보기
  function bind(root, f) {
    root.addEventListener("click", (e) => {
      const b = e.target.closest("[data-fx-img]");
      if (b) openLightbox([b.dataset.fxImg], 0, `${f.name} 식단표`);
    });
  }

  return { intro, news, notices, menu, weekly, bind, homeUrl, noticeList, menuOf, weeklyOf, DAYS, safeImg };
})();

// 시설 사진: 컴퓨터는 큰 사진 + 작은 사진 4장, 휴대폰은 옆으로 넘기기. 누르면 크게 보기
function mountGallery(box, photos, name) {
  const gal = box.querySelector(".fi-gallery"), thumbs = box.querySelectorAll("[data-th]"), counter = box.querySelector(".fi-count b");
  const mark = (i) => {
    if (counter) counter.textContent = i + 1;
    thumbs.forEach((t, k) => t.classList.toggle("on", k === i));
    const t = thumbs[i], row = t?.parentElement; // 작은 사진 줄만 옆으로 움직여요 (화면 전체는 그대로)
    if (t && (t.offsetLeft < row.scrollLeft || t.offsetLeft + t.offsetWidth > row.scrollLeft + row.clientWidth)) row.scrollLeft = t.offsetLeft - row.clientWidth / 2;
  };
  let tick = 0;
  gal.addEventListener("scroll", () => {
    cancelAnimationFrame(tick);
    tick = requestAnimationFrame(() => mark(Math.round(gal.scrollLeft / gal.clientWidth)));
  }, { passive: true });
  thumbs.forEach((t) => t.addEventListener("click", () => {
    const i = +t.dataset.th;
    if (getComputedStyle(gal).display === "flex") gal.scrollTo({ left: i * gal.clientWidth, behavior: "smooth" });
    else openLightbox(photos, i, name);
    mark(i);
  }));
  gal.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ph]");
    if (b) openLightbox(photos, +b.dataset.ph, name);
  });
}

function openLightbox(photos, start, name) {
  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const back = document.activeElement;
  const lb = document.createElement("div");
  lb.className = "lb";
  lb.setAttribute("role", "dialog");
  lb.setAttribute("aria-modal", "true");
  lb.setAttribute("aria-label", `${name} 사진 크게 보기`);
  lb.innerHTML = `
    <div class="lb-top"><span class="lb-num"></span><button type="button" class="lb-x" aria-label="닫기">✕</button></div>
    <div class="lb-stage">
      ${photos.length > 1 ? `<button type="button" class="lb-nav lb-prev" aria-label="이전 사진">‹</button>` : ""}
      <img class="lb-img" alt="" />
      ${photos.length > 1 ? `<button type="button" class="lb-nav lb-next" aria-label="다음 사진">›</button>` : ""}
    </div>
    ${photos.length > 1 ? `<div class="lb-thumbs">${photos.map((u, i) => `<button type="button" data-i="${i}" aria-label="사진 ${i + 1}"><img src="${esc(u)}" alt="" /></button>`).join("")}</div>` : ""}`;
  document.body.appendChild(lb);
  document.body.classList.add("lb-open");
  const img = lb.querySelector(".lb-img");
  let i = start;
  const show = (n) => {
    i = (n + photos.length) % photos.length;
    img.src = photos[i];
    img.alt = `${name} 사진 ${i + 1}`;
    lb.querySelector(".lb-num").textContent = `사진 ${i + 1} / ${photos.length}`;
    lb.querySelectorAll("[data-i]").forEach((t) => t.classList.toggle("on", +t.dataset.i === i));
    lb.querySelector(`[data-i="${i}"]`)?.scrollIntoView({ block: "nearest", inline: "center" });
  };
  const close = () => {
    lb.remove();
    document.body.classList.remove("lb-open");
    document.removeEventListener("keydown", onKey);
    back?.focus?.();
  };
  const onKey = (e) => {
    if (e.key === "Escape") close();
    else if (e.key === "ArrowLeft") show(i - 1);
    else if (e.key === "ArrowRight") show(i + 1);
  };
  document.addEventListener("keydown", onKey);
  lb.addEventListener("click", (e) => {
    if (e.target.closest(".lb-x") || e.target === lb || e.target.classList.contains("lb-stage")) close();
    else if (e.target.closest(".lb-prev")) show(i - 1);
    else if (e.target.closest(".lb-next")) show(i + 1);
    else if (e.target.closest("[data-i]")) show(+e.target.closest("[data-i]").dataset.i);
  });
  // 휴대폰: 손가락으로 옆으로 밀면 다음·이전 사진
  let x0 = null;
  img.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  img.addEventListener("touchend", (e) => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 40) show(dx < 0 ? i + 1 : i - 1);
    x0 = null;
  });
  show(start);
  lb.querySelector(".lb-x").focus();
}
