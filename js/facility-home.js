// 시설 홈페이지 (/h/시설번호 → facility-home.html?id=시설번호)
// 시설이 관리자·마이페이지 [시설 정보]에 입력한 내용 그대로 → 모쉼 상세 화면과 이 홈페이지에 함께 보여요.
(async () => {
  const { $, esc, TYPES } = SH;
  const root = $("#fh");
  const p = SH.params();
  const id = p.get("id") || decodeURIComponent((location.pathname.match(/^\/h\/([^/]+)/) || [])[1] || "");
  const SITE = "모쉼";

  let info = null, f = null;
  try {
    info = id ? await SH.facilityInfo(id) : null;
    f = id ? await SH.findFacility(id, p.get("r") || info?.region || "") : null;
  } catch (e) { console.error(e); }

  const platformLink = (hash = "") => (f ? `${SH.detailUrl(f)}${hash}` : "index.html");
  if (!f || !info) {
    document.title = `${f ? f.name : "시설 홈페이지"} - ${SITE}`;
    root.innerHTML = `<div class="fh-wrap fh-empty">
      <h1>${f ? esc(f.name) : "시설 홈페이지"}</h1>
      <p>${f ? "이 시설의 홈페이지는 아직 준비 중이에요." : "시설을 찾을 수 없어요."}</p>
      <a class="btn btn-primary btn-lg" href="${platformLink()}">${SITE}에서 ${f ? "시설 정보 보기" : "시설 찾기"}</a>
    </div>`;
    return;
  }

  const T = TYPES[f.type] || { label: "" };
  const X = f.extra || {};
  const photos = f.photos || [];
  const headline = typeof X.headline === "string" ? X.headline.trim() : "";
  const CAN_VISIT = !["homecare", "welfare", "bath", "nurse"].includes(f.type); // 집으로 오는 서비스·용품은 견학 없음
  // 검색엔진·공유 미리보기: 시설 이름 + 지역 + 종류, 대표 주소는 /h/시설번호
  const where = [f.region, f.district].filter(Boolean).join(" ");
  document.title = `${f.name} — ${where} ${T.label} - ${SITE}`.replace(/\s+/g, " ");
  const seoDesc = (headline ? `${headline} ` : "") + ((f.info?.intro || "").slice(0, 100) || `${where} ${f.name}(${T.label})의 소개·사진, 입소 가능 현황, 비용, 식단표, 주간 프로그램, 공지사항을 확인하세요.`);
  const seoUrl = `https://mosuim.co.kr/h/${encodeURIComponent(id)}`;
  (function setSeo(desc) {
    const head = document.head;
    const meta = (attr, key, content) => {
      let m = head.querySelector(`meta[${attr}="${key}"]`);
      if (!m) { m = document.createElement("meta"); m.setAttribute(attr, key); head.appendChild(m); }
      m.setAttribute("content", content);
    };
    desc = desc.replace(/\s+/g, " ").trim();
    meta("name", "description", desc);
    meta("property", "og:title", document.title);
    meta("property", "og:description", desc);
    meta("property", "og:url", seoUrl);
    if (photos[0]) meta("property", "og:image", photos[0]);
    let c = head.querySelector('link[rel="canonical"]');
    if (!c) { c = document.createElement("link"); c.rel = "canonical"; head.appendChild(c); }
    c.href = seoUrl;
  })(seoDesc);

  // ---------- 비용 ----------
  const R = window.LTC_RATES;
  const won = (n) => `${Math.round(n).toLocaleString("ko-KR")}원`;
  function costHtml() {
    const parts = [];
    if (f.type === "silver") {
      parts.push(`<p>보증금·월 생활비 등 가격표는 ${SITE}에서 1인·부부 기준으로 자세히 볼 수 있어요.</p>
        <a class="btn btn-outline" href="${platformLink()}">가격표 보기 ›</a>`);
    } else if (R) {
      const rate = R.copay.normal;
      const grades = f.type === "nursing" ? ["1", "2", "3", "4", "5"] : ["1", "2", "3", "4", "5", "cog"];
      const label = (g) => (g === "cog" ? "인지지원" : `${g}등급`);
      const rows = grades.map((g) => f.type === "nursing"
        ? `<tr><th>${label(g)}</th><td>${won(R.nursingDay[g] * 30 * rate.facility)}</td></tr>`
        : `<tr><th>${label(g)}</th><td>최대 ${won(R.homeLimit[g] * rate.home)}</td></tr>`).join("");
      parts.push(`<table class="info-table fh-cost">
          <tr><th>등급</th><td><b>${f.type === "nursing" ? "한 달(30일) 본인부담" : "한 달 본인부담 (한도액을 다 쓸 때)"}</b></td></tr>${rows}</table>
        <p class="muted small">장기요양보험 ${R.year}년 기준, 일반 본인부담(${f.type === "nursing" ? "20" : "15"}%) 계산이에요. 감경 대상(40·60%)·기초수급자는 더 적어요.
          ${f.type === "nursing" ? "식비·상급침실료 등 비급여는 따로 내요." : "식사재료비 등 비급여는 따로 내요."}</p>`);
    }
    const ci = typeof X.costInfo === "string" ? X.costInfo.trim() : "";
    const nb = typeof X.nonbenefit === "string" ? X.nonbenefit.trim() : "";
    if (ci) parts.push(`<div class="fh-note"><b>시설 안내</b><p>${esc(ci).replace(/\n/g, "<br>")}</p></div>`);
    if (nb) parts.push(`<div class="fh-note"><b>비급여 비용</b><p>${esc(nb).replace(/\n/g, "<br>")}</p></div>`);
    if (f.type !== "silver") parts.push(`<a class="btn btn-outline" href="cost.html?kind=${f.type === "nursing" ? "facility" : "home"}" target="_blank" rel="noopener">🧮 우리 가족 비용 계산해 보기</a>`);
    return parts.join("");
  }

  // ---------- 화면 ----------
  const intro = FacX.intro(f).replace(/<div class="fi-head">[\s\S]*?<\/div>/, ""); // 제목은 홈페이지 묶음 제목으로
  const menu = FacX.menu(X), weekly = FacX.weekly(X), notices = FacX.notices(X, { limit: 20 });
  const programs = typeof X.programs === "string" ? X.programs.trim() : "";
  const hours = typeof X.hours === "string" ? X.hours.trim() : "";
  const sections = [
    ["about", "소개", intro],
    ["vacancy", f.type === "silver" ? "입주 가능 현황" : f.type === "homecare" ? "이용 가능 현황" : "입소 가능 현황", Vacancy.KIND[f.type] ? `<div id="fhVac" class="vac-box"><p class="muted">불러오는 중…</p></div>` : ""], // 빈자리는 복지용구 등에는 없음
    ["cost", f.type === "silver" ? "입주 비용" : f.type === "nursing" ? "입소 비용" : "이용 비용", costHtml()],
    ["menu", "식단표", menu],
    ["program", "주간 프로그램", weekly || (programs ? `<p>${esc(programs).replace(/\n/g, "<br>")}</p>` : "")],
    ["notice", "공지사항", notices],
    ["map", "오시는 길", `
      <p class="fh-addr">📍 ${esc(f.address || `${f.region || ""} ${f.district || ""}`)}</p>
      ${hours ? `<p class="muted">🕘 ${esc(hours)}</p>` : ""}
      <div id="fhMap" class="fh-map" hidden></div>
      <p><a class="btn btn-outline" href="${SH.mapSearchUrl(f)}" target="_blank" rel="noopener">카카오맵에서 길찾기</a></p>`],
  ].filter(([, , h]) => h && h.trim());

  const hero = photos[0];
  root.innerHTML = `
    <header class="fh-top"><div class="fh-wrap fh-top-in">
      <a class="fh-logo" href="${FacX.homeUrl(f.id)}"><span class="fh-mark" aria-hidden="true">${esc(f.name.replace(/^\([^)]*\)\s*/, "").charAt(0))}</span><span class="fh-logo-t">${esc(f.name)}</span></a>
      <nav class="fh-nav" aria-label="홈페이지 메뉴">${sections.map(([k, t]) => `<a class="fh-nav-a" href="${FacX.homeUrl(f.id)}#${k}">${t}</a>`).join("")}</nav>
      <a class="btn btn-primary fh-top-cta" href="${platformLink("#inquiry")}">상담 문의</a>
    </div></header>
    <section class="fh-hero${hero ? "" : " no-photo"}"${hero ? ` style="--fh-bg:url('${esc(hero)}')"` : ""}>
      <div class="fh-wrap">
        <p class="fh-kind"><span>${esc(T.label)}</span><span>${esc(f.region || "")} ${esc(f.district || "")}</span>${f.grade ? `<span class="fh-grade">공단 평가 ${esc(f.grade)}등급</span>` : ""}</p>
        <h1>${esc(f.name)}</h1>
        ${headline ? `<p class="fh-lead">${esc(headline)}</p>` : ""}
        <div class="fh-cta">
          <a class="btn btn-primary btn-lg" href="${platformLink("#inquiry")}">💬 상담 문의</a>
          ${CAN_VISIT ? `<a class="btn btn-lg fh-btn-light" href="${platformLink("#visit")}">🏠 견학 신청</a>` : ""}
        </div>
      </div>
    </section>
    ${sections.map(([k, t, h], i) => `<section id="${k}" class="fh-sec"><div class="fh-wrap"><p class="fh-no">${String(i + 1).padStart(2, "0")}</p><h2>${t}</h2>${h}</div></section>`).join("")}
    <footer class="fh-foot"><div class="fh-wrap">
      <p class="fh-foot-name">${esc(f.name)}</p>
      <p>${esc(f.address || "")}</p>
      <p class="muted small">이 홈페이지의 내용은 시설에서 직접 제공했어요. 문의·견학 신청은 <a href="${platformLink()}">${SITE}</a>를 통해 시설로 전달돼요.</p>
      <p class="muted small fh-made">Made with <a href="index.html">모<span class="logo-semi">;</span>쉼</a> · <a href="${platformLink()}">${SITE}에서 이 시설 보기</a> · <a href="privacy.html">개인정보처리방침</a></p>
    </div></footer>`;

  const gal = root.querySelector(".fi");
  if (gal && photos.length) mountGallery(gal, photos, f.name);
  FacX.bind(root, f);

  // 빈자리 (문의·알림 버튼은 모쉼 상세 화면으로)
  const vac = $("#fhVac");
  if (vac) {
    Vacancy.get(f.id).then((v) => { vac.innerHTML = Vacancy.card(v, f); }).catch(() => { vac.innerHTML = Vacancy.card(null, f); });
    vac.addEventListener("click", (e) => {
      if (e.target.closest("[data-vac-ask]")) location.href = platformLink("#inquiry");
      else if (e.target.closest("[data-vac-alert]")) location.href = platformLink("#vacancy-alert");
    });
  }

  // 지도
  (async () => {
    try {
      const pos = await SH.geocode(f.address, f.name);
      if (!pos) return;
      const kakao = await SH.kakaoMaps();
      const box = $("#fhMap");
      box.hidden = false;
      const at = new kakao.maps.LatLng(pos.lat, pos.lng);
      const map = new kakao.maps.Map(box, { center: at, level: 4 });
      new kakao.maps.Marker({ map, position: at });
    } catch { /* 지도 없이도 주소·길찾기 버튼은 보여요 */ }
  })();

  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
})();
