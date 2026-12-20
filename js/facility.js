// 시설 상세 페이지: facility.html?id=시설ID&r=시도
(async () => {
  const { $, esc, val, TYPES, CHECK } = SH;
  const p = SH.params();
  const id = p.get("id");
  const region = p.get("r") || "";
  const main = $("#detail");

  let f = null;
  try { f = id ? await SH.findFacility(id, region) : null; } catch (e) { console.error(e); }
  SH.renderChrome(f?.type === "silver" ? "silver" : "care");
  if (!f) {
    main.innerHTML = `<div class="container section"><div class="empty-box"><p>시설 정보를 찾을 수 없어요.</p><a class="btn btn-outline" href="index.html">홈으로</a></div></div>`;
    return;
  }
  const T = TYPES[f.type];
  const HOME_TYPES = ["homecare", "welfare", "bath", "nurse"]; // 집으로 오는 서비스·용품: 견학 대신 문의
  const CAN_VISIT = !HOME_TYPES.includes(f.type);
  const CAN_COMPARE = ["silver", "homecare", "daycare", "nursing"].includes(f.type);
  const HAS_VAC = Boolean(window.Vacancy?.KIND?.[f.type]); // 빈자리는 복지용구 사업소에는 없어요
  // 공단 상세조회 (전화·현원·인력·방 구성 등). 실패해도 기본 정보로 화면을 그려요
  if (f.source === "nhis") main.innerHTML = `<div class="container section"><p class="muted">시설 정보를 불러오는 중…</p></div>`;
  const D = await SH.ltcDetail(f);
  if (D) {
    f.phone = f.phone || D.phone;
    f.address = f.address || D.address;
  }
  const P = D?.people;
  const peopleText = P && P.capacity ? `현원 ${P.now ?? "?"}명 / 정원 ${P.capacity}명${P.waiting != null ? ` · 대기 ${P.waiting}명` : ""}` : null;
  const roomText = D?.rooms?.length ? D.rooms.map((r) => `${r.beds}인실 ${r.count}개`).join(" · ") : null;
  const staffText = D?.staff?.length ? D.staff.map((s) => `${s.label} ${s.count}명`).join(" · ") : null;
  const programText = D?.programs?.length ? D.programs.slice(0, 12).join(", ") + (D.programs.length > 12 ? ` 외 ${D.programs.length - 12}개` : "") : null;
  const mealText = D?.meal ? `식사재료비 ${D.meal}` : null;
  document.title = `${f.name} — ${[f.region, f.district].filter(Boolean).join(" ")} ${T.label} - 모쉼`.replace(/\s+/g, " ");
  setSeo(f, T, id, region);
  const listUrl = T.svc // 방문목욕·방문간호: 서비스로 찾기 화면 (같은 시·군·구)
    ? `${T.page}?svc=${T.svc}&sido=${encodeURIComponent(f.region)}${f.district ? `&sgg=${encodeURIComponent(f.district)}` : ""}`
    : `${T.page}?area=${encodeURIComponent(f.district ? `${f.region} ${f.district}` : f.region)}`;
  const directions = `https://map.kakao.com/?eName=${encodeURIComponent(f.address || `${f.region} ${f.district} ${f.name}`)}`;

  // ---------- 유형별 상세 항목 (요청서 3-2) ----------
  const row = (label, value, help = "") => `<tr><th>${label}${help ? `<small>${help}</small>` : ""}</th><td>${value}</td></tr>`;
  const tagList = f.tags?.length ? esc(f.tags.join(", ")) : null;
  const X = f.extra || {}; // 관리자가 입력한 추가 정보
  const xval = (k) => (X[k] ? esc(X[k]).replace(/\n/g, "<br>") : null);
  const typeRows = {
    silver: () => {
      const s = f.plans?.single || {}, c = f.plans?.couple || {};
      const both = (k) => {
        if (!s[k] && !c[k]) return val(null);
        if (s[k] === c[k]) return val(s[k]);
        return `1인 ${val(s[k])} / 부부 ${val(c[k])}`;
      };
      const P = f.plans || {};
      const src = /^https?:\/\//.test(P.source || "")
        ? `<a href="${esc(P.source)}" target="_blank" rel="noopener">${esc(P.sourceName || "공식 가격표")}</a>`
        : P.sourceName ? esc(P.sourceName) : null;
      return [
        row("입주 조건", val(P.condition)),
        row("1인·부부 입주", f.plans ? `${P.single ? "1인 가능" : "1인 미확인"} · ${P.couple ? "부부 가능" : "부부 미확인"}` : val(null)),
        row("면적", both("area"), "공급면적 기준"),
        row("계약 방식", both("contract")),
        row("보증금", both("deposit")),
        row("의무 식사", both("meal")),
        row("월 생활비 (예상)", both("living")),
        row("생활 서비스", val(P.services), "생활비에 포함된 서비스"),
        row("별도 비용", both("extra")),
        row("위약금 제도", both("refund")),
        row("확인일자", val(P.checkedAt)),
        row("출처", src || val(null)),
        row("참고사항", P.note ? esc(P.note).replace(/\n/g, "<br>") : val(null)),
      ];
    },
    homecare: () => [
      row("센터 주소", val(f.address)),
      row("방문 가능 지역", val(xval("serviceArea")), "센터 소재지와 다를 수 있어요"),
      row("가능 요일·시간대", val(xval("hours"))),
      ...(X.nonbenefit ? [row("비급여 비용", xval("nonbenefit"))] : []),
      row("제공 서비스", tagList ? `방문요양, ${tagList}` : "방문요양"),
    ],
    daycare: () => [
      row("운영시간", val(xval("hours"))),
      row("이용 인원", val(peopleText), "공단 자료"),
      row("차량 송영 가능 지역", val(xval("serviceArea")), "센터 소재지와 다를 수 있어요"),
      row("식사", val(mealText), "공단에 신고된 비급여 기준"),
      row("프로그램", X.programs ? xval("programs") : programText ? esc(programText) : tagList ? `${tagList} <span class="muted">(그 밖의 프로그램은 ${CHECK})</span>` : val(null)),
      row("이용 비용", `장기요양급여비용의 15% 본인부담 <span class="muted">+ 식사재료비 등 비급여${mealText || X.nonbenefit ? "" : ` (${CHECK})`}</span> <a href="cost.html?kind=home">한 달 비용 계산</a>`),
      ...(X.nonbenefit ? [row("비급여 비용", xval("nonbenefit"))] : []),
    ],
    welfare: () => [
      row("사업소 주소", val(f.address)),
      row("제공 품목", `구입·대여 급여 품목 전부 <span class="muted">(복지용구사업소는 고시에 따라 모든 급여 품목을 구입·대여로 제공해야 해요)</span> <a href="welfare.html#items">품목 보기</a>`),
      row("이용 비용", `연 한도액 160만 원 안에서 제품 가격의 15% 본인부담 <span class="muted">(감경 9%·6%, 기초생활수급자 0%) · 배송·설치·소독비는 가격에 포함</span> <a href="welfare.html#cost">자세히</a>`),
      ...(tagList ? [row("함께 하는 서비스", tagList)] : []),
    ],
    bath: () => [
      row("센터 주소", val(f.address)),
      row("방문 가능 지역", val(xval("serviceArea")), "센터 소재지와 다를 수 있어요"),
      row("가능 요일·시간대", val(xval("hours"))),
      row("이용 비용", `장기요양급여비용의 15% 본인부담 <span class="muted">(등급별 월 한도액 안에서, 감경 대상은 낮아질 수 있음)</span> <a href="cost.html?kind=home">한 달 비용 계산</a>`),
      ...(X.nonbenefit ? [row("비급여 비용", xval("nonbenefit"))] : []),
      row("제공 서비스", tagList ? `방문목욕, ${tagList}` : "방문목욕"),
    ],
    short: () => [
      row("이용 인원", val(peopleText), "공단 자료"),
      row("이용 기간", `월 9일 이내가 원칙이에요 <span class="muted">(자세한 기준은 <a href="grade.html">등급 안내</a> 참고)</span>`),
      row("식사", val(mealText), "공단에 신고된 비급여 기준"),
      row("이용 비용", `장기요양급여비용의 15% 본인부담 <span class="muted">+ 식사재료비 등 비급여${mealText || X.nonbenefit ? "" : ` (${CHECK})`}</span> <a href="cost.html?kind=home">한 달 비용 계산</a>`),
      ...(X.nonbenefit ? [row("비급여 비용", xval("nonbenefit"))] : []),
      ...(X.programs ? [row("프로그램", xval("programs"))] : programText ? [row("프로그램", esc(programText))] : []),
      row("제공 서비스", tagList ? `단기보호, ${tagList}` : "단기보호"),
    ],
    nurse: () => [
      row("기관 주소", val(f.address)),
      row("방문 가능 지역", val(xval("serviceArea")), "기관 소재지와 다를 수 있어요"),
      row("가능 요일·시간대", val(xval("hours"))),
      row("이용 비용", `장기요양급여비용의 15% 본인부담 <span class="muted">(등급별 월 한도액 안에서, 감경 대상은 낮아질 수 있음)</span> <a href="cost.html?kind=home">한 달 비용 계산</a>`),
      ...(X.nonbenefit ? [row("비급여 비용", xval("nonbenefit"))] : []),
      row("제공 서비스", tagList ? `방문간호, ${tagList}` : "방문간호"),
    ],
    nursing: () => [
      row("입소 조건", `장기요양등급 수급자 <span class="muted">(등급별 조건은 <a href="grade.html">등급 안내</a> 참고)</span>`),
      row("현원·대기", peopleText ? `${esc(peopleText)} <span class="muted">(실제 입소 가능 여부는 상담으로 확인)</span>` : val(null), "공단 자료"),
      row("방 유형", roomText ? esc(roomText) + (tagList ? ` <span class="muted">· ${tagList}</span>` : "") : tagList ? `${tagList} <span class="muted">(방 구성은 ${CHECK})</span>` : val(null)),
      row("면회 조건", val(xval("visit"))),
      row("급여 본인부담금", "장기요양급여비용의 20% <span class='muted'>(감경 대상은 낮아질 수 있음)</span> <a href='cost.html?kind=facility'>한 달 비용 계산</a>"),
      row("비급여 비용", X.nonbenefit ? xval("nonbenefit") : mealText
        ? `${esc(mealText)} <span class="muted">(상급침실·이미용비 등 그 밖의 비용은 ${CHECK})</span>`
        : `식사재료비·상급침실·이미용비 등 <span class="muted">(${CHECK})</span>`),
      ...(X.programs ? [row("프로그램", xval("programs"))] : programText ? [row("프로그램", esc(programText))] : []),
    ],
  };
  // 공단 상세조회로 알 수 있는 공통 정보 (장기요양기관)
  const extraRows = f.source === "nhis" ? [
    row("인력 현황", val(staffText), "공단 자료"),
    row("찾아오는 길", val(D?.transit)),
    row("주차", val(D?.parking)),
  ] : [];
  if (typeof f.extra?.costInfo === "string" && f.extra.costInfo.trim()) extraRows.unshift(row("입소·이용 비용 안내", `${esc(f.extra.costInfo.trim()).replace(/\n/g, "<br>")} <span class="muted">(업체 제공)</span>`));

  // 실버타운 기본 정보: 주소·설립·운영
  const baseRows = f.type === "silver" ? [
    row("주소", val(f.address)),
    row("설립", f.established ? `${f.established}년` : val(null)),
    row("운영", f.operator ? esc(f.operator) : val(null)),
  ] : [
    row("주소", val(f.address)),
    HOME_TYPES.includes(f.type) && f.type !== "homecare" ? "" : row("정원", f.capacity ? `${f.capacity}명` : val(null)),
    row(f.source === "nhis" ? "장기요양기관 지정" : "설립", f.established ? `${f.established}년` : val(null)),
    f.type !== "silver" ? row("정기평가 등급", `${f.grade ? SH.gradeText(f) : "평가 전 또는 공개 등급 없음"}${f.serviceGrades ? ` · 같이 하는 서비스: ${Object.entries(f.serviceGrades).map(([k, g]) => `${k} ${g}등급`).join(", ")}` : ""}`, "국민건강보험공단") : "",
    f.operator ? row("운영", esc(f.operator)) : "",
  ];

  const sourceNote = f.source === "nhis"
    ? `기본정보 출처: ${SH.LTC_SOURCE} (공공데이터포털).${D ? " 전화번호·현원·인력·방 구성·프로그램 등은 국민건강보험공단 「장기요양기관 시설별 상세조회 서비스」 자료예요." : ""} 최신 정보는 <a href="https://www.longtermcare.or.kr" target="_blank" rel="noopener">노인장기요양보험 누리집</a>에서 기관명으로 확인할 수 있어요.`
    : `기본정보 출처: 공공데이터포털 「한국사회보장정보원_사회복지시설정보서비스」${typeof SILVER_DATA_UPDATED !== "undefined" ? ` (${SILVER_DATA_UPDATED} 수집)` : ""}.`;

  const infoNote = f.info ? ` 연락처·소개·사진${f.type === "silver" && f.info.prices ? "·가격" : ""} 등 일부 정보는 모쉼이 시설에서 받아 입력했어요 (${f.info.updated_at.slice(0, 10)} 수정).` : "";
  // ---------- 시설 소개·소식 (시설에서 받은 정보, js/fac-extra.js) ----------
  const photos = f.photos || [];

  main.innerHTML = `
    <section class="page-head fac-head">
      <div class="container">
        <p class="crumb"><a href="index.html">홈</a> › ${f.type === "silver" ? "" : `<a href="care.html#find">요양 시설 찾기</a> › `}<a href="${listUrl}">${T.label}</a> › 상세</p>
        <div class="fac-badges">
          <span class="fac-type">${T.icon} ${T.label}</span>
          ${f.grade ? `<span class="fac-grade">평가 ${f.grade}등급</span>` : ""}
        </div>
        <h1>${esc(f.name)}</h1>
        <p class="detail-addr">📍 ${esc(f.address || `${f.region} ${f.district}`)}</p>
        <div class="action-row">
          ${SH.authEnabled() ? `<button class="btn btn-primary btn-lg" id="askBtn" type="button">💬 문의하기</button>` : ""}
          ${SH.authEnabled() && CAN_VISIT ? `<button class="btn btn-outline btn-lg" id="visitBtn" type="button">🏠 견학 신청</button>` : ""}
        </div>
        <div class="fac-subacts">
          <a class="fac-chip" href="${SH.mapSearchUrl(f)}" target="_blank" rel="noopener">🗺️ 지도에서 보기</a>
          <a class="fac-chip" href="${directions}" target="_blank" rel="noopener">🧭 길찾기</a>
          ${CAN_COMPARE ? `<button class="fac-chip" id="addCompare" type="button"></button>` : ""}
          ${f.info ? `<a class="fac-chip" href="${FacX.homeUrl(f.id)}" target="_blank" rel="noopener">🌐 시설 홈페이지</a>` : ""}
        </div>
      </div>
    </section>
    <div class="container fac-body fac-layout">
    <nav class="ptoc fac-toc" id="facToc" aria-label="이 페이지에서"></nav>
    <div class="fac-main">
    ${HAS_VAC ? `<section class="fac-vac-sec" id="vacancy">
      <h2 class="section-title">빈자리</h2>
      <p class="sec-sub">시설 담당자가 직접 알려 준 정보예요. 확인 날짜를 꼭 함께 봐 주세요.</p>
      <div id="vacBox" class="vac-box" aria-live="polite"></div><div id="vacAlert" class="vac-alert" hidden></div>
    </section>` : ""}

    <div class="tabs" role="tablist">
      <button class="tab active" role="tab" data-tab="info">시설 정보</button>
      <button class="tab" role="tab" data-tab="reviews">후기</button>
      ${SH.authEnabled() ? `<button class="tab" role="tab" data-tab="inquiry">문의하기</button>` : ""}
    </div>

    <section data-panel="info">
      ${FacX.intro(f)}
      <h2 class="section-title">기본 정보</h2>
      <table class="info-table">${baseRows.join("")}</table>
      <h2 class="section-title">${T.label} 이용 정보</h2>
      <table class="info-table">${typeRows[f.type]().join("")}${extraRows.join("")}</table>
      <p class="muted small">"${CHECK}"는 아직 확인된 정보가 없다는 뜻이에요. 이용 전에 시설에 직접 문의해 주세요.</p>
      ${FacX.news(f)}
      ${f.address ? `<h2 class="section-title" id="location">위치</h2>
      <p class="fac-addr-line">📍 ${esc(f.address)}</p>
      <div class="map-box map-detail" id="detailMap" aria-label="${esc(f.name)} 위치 지도"><p class="map-msg">지도를 불러오는 중…</p></div>
      <p class="fac-map-btns"><a class="btn btn-outline" href="${SH.mapSearchUrl(f)}" target="_blank" rel="noopener">🗺️ 지도에서 보기</a> <a class="btn btn-outline" href="${directions}" target="_blank" rel="noopener">🧭 길찾기</a></p>` : ""}
      <p class="muted small">${sourceNote}${infoNote}</p>
    </section>

    <section data-panel="inquiry" hidden>
      <h2 class="section-title">시설에 문의하기</h2>
      <div id="inquiryBox"><p class="muted">불러오는 중…</p></div>
    </section>

    <section data-panel="reviews" hidden>
      <div id="reviewList"><p class="muted">후기를 불러오는 중…</p></div>
      <h2 class="section-title">후기 남기기</h2>
      <div id="authBox"></div>
      <form class="review-form" id="reviewForm"${SH.authEnabled() ? " hidden" : ""}>
        <div class="form-row">
          <input name="author" required maxlength="20" placeholder="닉네임 (예: 보호자 김**)" />
          <select name="relation"><option>자녀</option><option>배우자</option><option>본인</option><option>기타 가족</option></select>
        </div>
        <div class="score-inputs">
          ${Object.entries(SH.SCORE_LABELS).map(([k, label]) => `
            <label>${label}<select name="${k}">${[5, 4, 3, 2, 1].map((n) => `<option value="${n}">${"★".repeat(n)}</option>`).join("")}</select></label>`).join("")}
        </div>
        <textarea name="text" required minlength="10" maxlength="1000" rows="4" placeholder="직접 이용하거나 상담해 본 경험을 10자 이상 남겨주세요."></textarea>
        <p class="form-error" id="reviewError" hidden></p>
        <button class="btn btn-primary btn-lg" type="submit">후기 등록</button>
      </form>
      <p class="muted small review-rules">후기 규칙: 한 시설에 1개, 하루 5개까지 남길 수 있어요. 인터넷 주소·전화번호·광고는 넣을 수 없고, 신고가 3건 쌓인 후기는 자동으로 숨겨져요.</p>
    </section>
    </div></div>`;

  // ---------- 탭 ----------
  const showTab = (name) => {
    main.querySelectorAll("[data-tab]").forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
    main.querySelectorAll("[data-panel]").forEach((s) => (s.hidden = s.dataset.panel !== name));
    if (name === "reviews") loadReviews();
    if (name === "inquiry") loadInquiry();
  };
  main.querySelector(".tabs").addEventListener("click", (e) => {
    const b = e.target.closest("[data-tab]");
    if (b) { showTab(b.dataset.tab); history.replaceState(null, "", `${location.pathname}${location.search}${b.dataset.tab === "info" ? "" : `#${b.dataset.tab}`}`); }
  });

  // ---------- 왼쪽 메뉴 (컴퓨터 화면): 빈자리 + 시설 정보 탭의 큰 제목 + 후기·문의하기 탭 ----------
  const toc = $("#facToc");
  if (toc) {
    const items = [];
    if ($("#vacancy")) items.push(["vacancy", "빈자리", "info"]);
    main.querySelectorAll('[data-panel="info"] h2.section-title').forEach((h, i) => {
      if (!h.id) h.id = `fs${i + 1}`;
      items.push([h.id, h.textContent.trim(), "info"]);
    });
    items.push(["", "후기", "reviews"]);
    if (main.querySelector('[data-tab="inquiry"]')) items.push(["", "문의하기", "inquiry"]);
    toc.innerHTML = `<b>이 페이지에서</b>${items.map(([id, t, tab]) => `<a href="#${id || tab}" data-toc-tab="${tab}"${id ? ` data-toc-id="${id}"` : ""}>${esc(t)}</a>`).join("")}`;
    toc.addEventListener("click", (e) => {
      const a = e.target.closest("a[data-toc-tab]");
      if (!a) return;
      e.preventDefault();
      const tab = a.dataset.tocTab;
      showTab(tab);
      history.replaceState(null, "", `${location.pathname}${location.search}${tab === "info" ? "" : `#${tab}`}`);
      const target = a.dataset.tocId ? document.getElementById(a.dataset.tocId) : main.querySelector(".tabs");
      target?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  // ---------- 로그인 ----------
  let me = null;
  const AFTER_LOGIN = "sh-open-reviews";
  const authBox = $("#authBox");
  const showAuthError = (msg) => {
    const el = $("#authError");
    if (!el) return;
    el.textContent = msg;
    el.hidden = !msg;
  };
  function renderAuth() {
    if (!SH.authEnabled()) return;
    $("#reviewForm").hidden = !me;
    if (me) {
      authBox.innerHTML = `<p class="login-status">✅ <b>${esc(SH.userLabel(me))}</b>님으로 로그인했어요 <button class="btn-link" id="logoutBtn" type="button">로그아웃</button></p>`;
      $("#logoutBtn").onclick = async () => { await SH.logout(); };
      return;
    }
    const GOOGLE_G = `<svg class="google-g" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>`;
    const social = [
      SH.kakaoEnabled() ? `<button class="btn btn-kakao btn-lg" data-oauth="kakao" type="button">카카오로 로그인</button>` : "",
      SH.googleEnabled() ? `<button class="btn btn-google btn-lg" data-oauth="google" type="button">${GOOGLE_G}<span>구글로 로그인</span></button>` : "",
    ].join("");
    const useEmail = SH.emailEnabled();
    authBox.innerHTML = `
      <div class="login-box">
        <p><b>후기를 남기려면 로그인해 주세요.</b><br><span class="muted small">처음 로그인하면 자동으로 가입돼요. 로그인하면 후기를 남기고, 부적절한 후기를 신고할 수 있어요. 이메일 주소는 다른 사람에게 보이지 않아요.</span></p>
        ${social}
        ${useEmail ? `${social ? `<p class="login-or">또는</p>` : ""}
        <form class="login-form" id="emailForm">
          <label for="loginEmail">이메일로 로그인</label>
          <input id="loginEmail" type="email" name="email" required autocomplete="email" placeholder="example@email.com" />
          <button class="btn btn-outline btn-lg" type="submit">인증번호 받기</button>
        </form>
        <form class="login-form" id="codeForm" hidden>
          <p class="small">📩 <b id="codeEmail"></b>(으)로 보낸 메일의 인증번호를 입력해 주세요. 메일 속 로그인 링크를 눌러도 돼요.</p>
          <input name="code" required inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6,10}" maxlength="10" placeholder="인증번호 6자리" />
          <button class="btn btn-primary btn-lg" type="submit">로그인</button>
          <button class="btn-link" id="codeBack" type="button">이메일 다시 입력</button>
        </form>` : ""}
        ${!social && !useEmail ? `<p class="muted">지금은 로그인을 준비하고 있어요. 잠시 후 다시 시도해 주세요.</p>` : ""}
        <p class="form-error" id="authError" hidden></p>
      </div>`;
    const busy = (btn, on, text) => { btn.disabled = on; if (text) btn.textContent = text; };
    authBox.querySelectorAll("[data-oauth]").forEach((btn) => {
      const label = btn.innerHTML;
      btn.onclick = async () => {
        btn.disabled = true;
        btn.textContent = "이동 중…";
        sessionStorage.setItem(AFTER_LOGIN, "1");
        try { await SH.oauthLogin(btn.dataset.oauth); }
        catch (e) { showAuthError(e.message); btn.disabled = false; btn.innerHTML = label; }
      };
    });
    if (!useEmail) return;
    let email = "";
    $("#emailForm").onsubmit = async (e) => {
      e.preventDefault();
      const btn = e.target.querySelector("button");
      email = e.target.email.value.trim();
      busy(btn, true, "보내는 중…");
      showAuthError("");
      try {
        sessionStorage.setItem(AFTER_LOGIN, "1");
        await SH.sendEmailCode(email);
        $("#codeEmail").textContent = email;
        $("#emailForm").hidden = true;
        $("#codeForm").hidden = false;
        $("#codeForm").code.focus();
      } catch (err) { showAuthError(err.message); }
      finally { busy(btn, false, "인증번호 받기"); }
    };
    $("#codeForm").onsubmit = async (e) => {
      e.preventDefault();
      const btn = e.target.querySelector("button[type=submit]");
      busy(btn, true, "확인 중…");
      showAuthError("");
      try { await SH.verifyEmailCode(email, e.target.code.value.trim()); }
      catch (err) { showAuthError(err.message); busy(btn, false, "로그인"); }
    };
    $("#codeBack").onclick = () => { $("#codeForm").hidden = true; $("#emailForm").hidden = false; showAuthError(""); };
  }
  const askLogin = (msg) => {
    showTab("reviews");
    showAuthError(msg);
    authBox.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  // ---------- 후기 ----------
  const stars = (n) => `<span class="stars">${"★".repeat(Math.round(n))}${"☆".repeat(5 - Math.round(n))}</span>`;
  let loaded = false;
  async function loadReviews(force = false) {
    if (loaded && !force) return;
    loaded = true;
    const box = $("#reviewList");
    try {
      const list = await SH.reviewsFor(f.id);
      const visible = list.filter((r) => !r.hidden || (me && r.userId === me.id));
      box.innerHTML = `<h2 class="section-title">이용 후기 (${visible.length})</h2>` + (visible.length
        ? visible.map((r) => {
          const mine = me && r.userId && r.userId === me.id;
          const actions = !SH.authEnabled() || r.id == null ? ""
            : mine ? `<button class="btn-link" type="button" data-del="${r.id}">내 후기 삭제</button>`
            : `<button class="btn-link" type="button" data-report="${r.id}">신고</button>`;
          return `
          <div class="review" data-review="${r.id ?? ""}">
            <div class="review-head">${stars(r.rating)} <b>${esc(r.author)}</b> <span class="muted">${esc(r.relation)} · ${r.date}</span>${mine ? ` <span class="badge-mine">내 후기</span>` : ""}</div>
            <p>${esc(r.text)}</p>
            ${mine && r.hidden ? `<p class="form-error small">신고가 쌓여 다른 사람에게는 보이지 않는 후기예요.</p>` : ""}
            ${actions ? `<div class="review-actions">${actions}</div>` : ""}
          </div>`;
        }).join("")
        : `<p class="muted">아직 후기가 없어요. 첫 후기를 남겨주세요!</p>`);
    } catch (e) {
      box.innerHTML = `<p class="form-error">${esc(e.message)}</p>`;
    }
  }

  // 삭제 · 신고 버튼
  $("#reviewList").addEventListener("click", async (e) => {
    const del = e.target.closest("[data-del]");
    if (del) {
      if (!confirm("내 후기를 삭제할까요? 삭제하면 되돌릴 수 없어요.")) return;
      del.disabled = true;
      try { await SH.deleteReview(Number(del.dataset.del)); await loadReviews(true); }
      catch (err) { alert(err.message); del.disabled = false; }
      return;
    }
    const rep = e.target.closest("[data-report]");
    if (!rep) return;
    if (!me) return askLogin("신고하려면 먼저 로그인해 주세요.");
    const card = rep.closest(".review");
    if (card.querySelector(".report-form")) return;
    rep.hidden = true;
    card.insertAdjacentHTML("beforeend", `
      <form class="report-form">
        <label>신고 이유<select name="reason">${SH.REPORT_REASONS.map((x) => `<option>${x}</option>`).join("")}</select></label>
        <input name="detail" maxlength="300" placeholder="자세한 내용 (선택)" />
        <div class="report-actions">
          <button class="btn btn-primary" type="submit">신고하기</button>
          <button class="btn btn-ghost" type="button" data-cancel>취소</button>
        </div>
        <p class="form-error" hidden></p>
      </form>`);
    const form = card.querySelector(".report-form");
    form.querySelector("[data-cancel]").onclick = () => { form.remove(); rep.hidden = false; };
    form.onsubmit = async (ev) => {
      ev.preventDefault();
      const btn = form.querySelector("button[type=submit]");
      btn.disabled = true;
      try {
        await SH.reportReview(Number(rep.dataset.report), form.reason.value, form.detail.value.trim());
        form.outerHTML = `<p class="muted small">🚩 신고가 접수됐어요. 확인 후 조치할게요.</p>`;
      } catch (err) {
        const msg = form.querySelector(".form-error");
        msg.textContent = err.message; msg.hidden = false; btn.disabled = false;
      }
    };
  });

  $("#reviewForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.target, fd = new FormData(form), btn = form.querySelector("button[type=submit]");
    const scores = {};
    for (const k of Object.keys(SH.SCORE_LABELS)) scores[k] = Number(fd.get(k));
    btn.disabled = true; btn.textContent = "등록 중…";
    try {
      await SH.saveReview({
        facilityId: f.id, facilityName: f.name, region: f.region, author: fd.get("author").trim(), relation: fd.get("relation"),
        rating: Math.round(Object.values(scores).reduce((a, b) => a + b, 0) / 5), scores,
        text: fd.get("text").trim(), date: new Date().toISOString().slice(0, 10),
      });
      form.reset();
      $("#reviewError").hidden = true;
      await loadReviews(true);
    } catch (err) {
      $("#reviewError").textContent = err.message;
      $("#reviewError").hidden = false;
    } finally {
      btn.disabled = false; btn.textContent = "후기 등록";
    }
  });

  // ---------- 문의하기 (js/inquiry.js) ----------
  const AFTER_LOGIN_INQ = "sh-open-inquiry";
  let inqLoaded = false;
  // [빈자리 문의하기]로 열거나, 다른 화면에서 ?ask=문구 로 오면(복지용구 신청 등) 문의내용을 미리 채워요
  let inqPrefill = (SH.params().get("ask") || "").slice(0, 600);
  let inqMode = "ask"; // ask: 문의 / visit: 견학 신청
  const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const addDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return isoDay(d); };
  function paintMode() {
    const form = $("#inquiryForm");
    if (!form) return;
    const v = inqMode === "visit";
    form.querySelectorAll("[data-mode]").forEach((b) => b.classList.toggle("active", b.dataset.mode === inqMode));
    $("#visitFields").hidden = !v;
    form.date.required = v;
    form.body.required = !v; form.body.minLength = v ? 0 : 5;
    $("#bodyLabel").textContent = v ? "요청 사항 (선택)" : "문의내용";
    // [빈자리 문의하기]로 미리 채운 문구는 문의하기에서만 써요 (견학 신청으로 바꾸면 비우고, 돌아오면 다시 채워요)
    const t = form.body.value.trim();
    if (v && inqPrefill && t === inqPrefill) form.body.value = "";
    if (!v && inqPrefill && !t) form.body.value = inqPrefill;
    form.body.placeholder = v ? "예) 휠체어를 타고 가요 / 식사 시간도 보고 싶어요 / 비용 상담도 함께 원해요" : "궁금한 점을 적어 주세요. (예: 입주 가능 시기, 비용 상담)";
    form.querySelector("button[type=submit]").textContent = v ? "견학 신청 보내기" : "문의 보내기";
  }
  async function loadInquiry(force = false) {
    if (!window.Inquiry || (inqLoaded && !force)) return;
    inqLoaded = true;
    const box = $("#inquiryBox");
    if (!me) {
      Inquiry.loginBox(box, "<b>문의하려면 로그인해 주세요.</b> 답변이 오면 <a href=\"mypage.html\">마이페이지</a>에서 볼 수 있어요.");
      box.querySelectorAll("[data-oauth]").forEach((b) => b.addEventListener("click", () => sessionStorage.setItem(AFTER_LOGIN_INQ, inqMode), { capture: true }));
      return;
    }
    const [hasMgr, mine] = await Promise.all([
      Inquiry.hasManager(f.id),
      Inquiry.list({ userId: me.id, facilityId: f.id }).catch((e) => e),
    ]);
    box.innerHTML = `
      <p class="muted small">${hasMgr
        ? "이 시설 담당자가 모쉼에서 문의를 확인하고 답변해요."
        : "모쉼 상담팀이 먼저 확인하고 답변해 드려요."} 답변은 이 화면과 <a href="mypage.html">마이페이지</a>에서 볼 수 있어요.</p>
      <form class="review-form inquiry-form" id="inquiryForm">
        ${CAN_VISIT ? `<div class="inq-mode" role="group" aria-label="무엇을 할까요">
          <button type="button" data-mode="ask">💬 문의하기</button><button type="button" data-mode="visit">🏠 견학 신청</button></div>` : ""}
        <fieldset id="visitFields" class="visit-fields" hidden>
          <label>견학 날짜<input name="date" type="date" min="${addDays(1)}" max="${addDays(60)}" value="${addDays(3)}" /></label>
          <label>시간<select name="slot"><option value="am">오전</option><option value="pm" selected>오후</option><option value="any">상관없음</option></select></label>
          <label>인원<select name="people">${[1, 2, 3, 4, 5, 6].map((n) => `<option ${n === 2 ? "selected" : ""}>${n}</option>`).join("")}</select></label>
          <p class="muted small">시설에서 날짜·시간을 확정하면 메일과 마이페이지로 알려 드려요. 그날이 어려우면 다른 날짜를 제안할 수 있어요.</p>
        </fieldset>
        <label>작성자<input name="author" required maxlength="20" value="${esc(SH.userLabel(me).slice(0, 20))}" placeholder="이름 또는 호칭 (예: 보호자 김**)" autocomplete="name" /></label>
        <label>연락처<input name="phone" required maxlength="20" inputmode="tel" autocomplete="tel" placeholder="예: 010-1234-5678" /></label>
        <label>이메일 <span class="muted small">(답변 알림 메일을 받을 주소, 선택)</span><input name="email" type="email" maxlength="200" autocomplete="email" value="${esc(me.email || "")}" placeholder="example@email.com" /></label>
        <label><span id="bodyLabel">문의내용</span><textarea name="body" required minlength="5" maxlength="2000" rows="5" placeholder="궁금한 점을 적어 주세요. (예: 입주 가능 시기, 견학 예약, 비용 상담)">${esc(inqPrefill)}</textarea></label>
        <label class="check small"><input type="checkbox" name="agree" required /><span>작성자·연락처·이메일·문의내용이 <b>이 시설 담당자와 모쉼 상담팀</b>에게 전달되는 것에 동의해요.
          (답변을 위해서만 쓰고, 탈퇴하면 함께 지워져요. <a href="privacy.html" target="_blank">개인정보처리방침</a>)</span></label>
        <p class="form-error" id="inquiryError" hidden></p>
        <button class="btn btn-primary btn-lg" type="submit">문의 보내기</button>
      </form>
      <div id="myInquiries">${mine instanceof Error ? `<p class="form-error">${esc(mine.message)}</p>`
        : mine.length ? `<h2 class="section-title">이 시설에 남긴 문의 (${mine.length})</h2>${mine.map((i) => Inquiry.card(i, "customer", { showFacility: false, open: i === mine[0] })).join("")}` : ""}</div>`;
    $("#inquiryForm").querySelectorAll("[data-mode]").forEach((b) => { b.onclick = () => { inqMode = b.dataset.mode; paintMode(); }; });
    paintMode();
    $("#inquiryForm").onsubmit = async (e) => {
      e.preventDefault();
      const form = e.target, btn = form.querySelector("button[type=submit]"), err = $("#inquiryError");
      const wasVisit = inqMode === "visit", label = btn.textContent;
      btn.disabled = true; btn.textContent = "보내는 중…"; err.hidden = true;
      try {
        const v = { author: form.author.value.trim(), phone: form.phone.value.trim(), email: form.email.value.trim(), body: form.body.value.trim() };
        if (wasVisit) await Inquiry.visit(f, { ...v, date: form.date.value, slot: form.slot.value, people: form.people.value, note: v.body });
        else await Inquiry.create(f, v);
        inqMode = "ask";
        inqPrefill = ""; // 보낸 뒤 새 양식은 빈 칸으로
        await loadInquiry(true);
        const done = document.createElement("p");
        done.className = "save-ok";
        done.textContent = wasVisit
          ? "✅ 견학 신청을 보냈어요. 시설에서 확정하면 이 화면과 마이페이지에서 볼 수 있고, 이메일을 적었다면 알림 메일도 보내 드려요."
          : "✅ 문의를 보냈어요. 답변이 오면 이 화면과 마이페이지에서 볼 수 있고, 이메일을 적었다면 알림 메일도 보내 드려요.";
        $("#inquiryForm").before(done);
        done.scrollIntoView({ block: "center" });
      } catch (ex) {
        err.textContent = ex.message; err.hidden = false;
        btn.disabled = false; btn.textContent = label;
      }
    };
  }
  if (window.Inquiry) Inquiry.bindReplies($("#inquiryBox"), () => loadInquiry(true));
  // ---------- 빈자리 정보 (js/vacancy.js) ----------
  const vacBox = $("#vacBox");
  if (vacBox) {
    Vacancy.get(f.id).then((v) => { vacBox.innerHTML = Vacancy.card(v, f); });
    vacBox.addEventListener("click", (e) => {
      if (e.target.closest("[data-vac-alert]")) {
        const box = $("#vacAlert");
        if (!box.hidden) { box.hidden = true; return; }
        Vacancy.alertPanel(box, f, SH.authEnabled() ? me : null).then(() => box.scrollIntoView({ behavior: "smooth", block: "nearest" }));
        return;
      }
      if (!e.target.closest("[data-vac-ask]")) return;
      const verb = Vacancy.KIND[f.type]?.verb || "입소";
      inqPrefill = `빈자리 문의: 지금 ${verb} 가능한지, 대기한다면 얼마나 걸리는지 알고 싶어요.`;
      const body = $("#inquiryForm textarea[name=body]");
      if (body && !body.value.trim()) body.value = inqPrefill;
      $("#askBtn") ? $("#askBtn").click() : showTab("inquiry");
    });
  }
  $("#visitBtn")?.addEventListener("click", () => {
    inqMode = "visit"; paintMode();
    $("#askBtn").click();
    history.replaceState(null, "", `${location.pathname}${location.search}#visit`);
  });
  $("#askBtn")?.addEventListener("click", () => {
    showTab("inquiry");
    history.replaceState(null, "", `${location.pathname}${location.search}#inquiry`);
    $("#inquiryBox").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  // 로그인 상태가 바뀌면 (로그인·로그아웃·카카오에서 돌아옴) 화면을 다시 그려요
  if (SH.authEnabled()) {
    me = await SH.currentUser();
    SH.onAuthChange((user) => {
      if ((user?.id || null) === (me?.id || null)) return;
      me = user;
      if (me) sessionStorage.removeItem(AFTER_LOGIN);
      renderAuth();
      if (loaded) loadReviews(true);
      if (inqLoaded) loadInquiry(true);
    });
  }
  renderAuth();
  if (vacBox && me && Vacancy.reopenAlert(f.id)) Vacancy.alertPanel($("#vacAlert"), f, me);
  else if (vacBox && location.hash === "#vacancy-alert") { // 시설 홈페이지에서 [자리 나면 알림]을 누르고 왔어요
    Vacancy.alertPanel($("#vacAlert"), f, SH.authEnabled() ? me : null).then(() => $("#vacAlert").scrollIntoView({ block: "center" }));
  }

  // ---------- 비교 담기 (같은 유형끼리, 최대 3곳) ----------
  if (photos.length) mountGallery(main.querySelector(".fi"), photos, f.name);
  FacX.bind(main, f);

  const cmpBtn = $("#addCompare");
  if (cmpBtn) {
    const inCmp = () => SH.compareList(f.type).includes(f.id);
    const paint = () => { cmpBtn.textContent = inCmp() ? "✓ 비교에 담김" : "＋ 비교 담기"; };
    cmpBtn.onclick = () => {
      if (!SH.toggleCompare(f, !inCmp())) {
        return alert(`비교는 ${T.label}끼리 최대 ${SH.COMPARE_MAX}곳까지 담을 수 있어요. ${T.label} 목록에서 정리해 주세요.`);
      }
      paint();
    };
    paint();
  }

  if ((location.hash === "#visit" || sessionStorage.getItem(AFTER_LOGIN_INQ) === "visit") && CAN_VISIT) inqMode = "visit";
  if (location.hash === "#inquiry" || location.hash === "#visit" || sessionStorage.getItem(AFTER_LOGIN_INQ)) {
    sessionStorage.removeItem(AFTER_LOGIN_INQ);
    showTab("inquiry");
  } else if (location.hash === "#reviews" || sessionStorage.getItem(AFTER_LOGIN)) {
    sessionStorage.removeItem(AFTER_LOGIN);
    showTab("reviews");
  }

  // ---------- 위치 지도 (카카오맵) ----------
  const mapEl = $("#detailMap");
  if (mapEl) {
    try {
      const [kakao, pos] = await Promise.all([SH.kakaoMaps(), SH.geocode(f.address, f.name)]);
      if (!pos) throw new Error("주소로 위치를 찾지 못했어요");
      const center = new kakao.maps.LatLng(pos.lat, pos.lng);
      mapEl.innerHTML = "";
      const map = new kakao.maps.Map(mapEl, { center, level: 4 });
      map.addControl(new kakao.maps.ZoomControl(), kakao.maps.ControlPosition.RIGHT);
      const marker = new kakao.maps.Marker({ map, position: center, title: f.name });
      new kakao.maps.InfoWindow({ content: `<div class="map-iw">${esc(f.name)}</div>` }).open(map, marker);
    } catch (e) {
      console.warn(e);
      mapEl.classList.add("map-failed");
      mapEl.innerHTML = `<p class="map-msg">지도에 위치를 표시하지 못했어요. 아래 <b>지도에서 보기</b> 버튼으로 확인해 주세요.</p>`;
    }
  }
})();

// 검색엔진·공유 미리보기용: 시설마다 설명·대표 주소·구조화 정보(JSON-LD)를 넣어요
function setSeo(f, T, id, region) {
  const head = document.head;
  const meta = (attr, key, content) => {
    let m = head.querySelector(`meta[${attr}="${key}"]`);
    if (!m) { m = document.createElement("meta"); m.setAttribute(attr, key); head.appendChild(m); }
    m.setAttribute("content", content);
  };
  const where = [f.region, f.district].filter(Boolean).join(" ");
  const desc = `${where} ${f.name}(${T.label}) — 위치${f.address ? `(${f.address})` : ""}, ${f.grade ? `평가등급 ${f.grade}, ` : ""}빈자리·비용·후기를 확인하고 모쉼에서 ${["homecare", "welfare", "bath", "nurse"].includes(f.type) ? "문의하세요" : "문의·견학을 신청하세요"}.`.trim();
  const url = `https://mosuim.co.kr/facility?id=${encodeURIComponent(id || f.id)}${region ? `&r=${encodeURIComponent(region)}` : ""}`;
  meta("name", "description", desc);
  meta("property", "og:title", document.title);
  meta("property", "og:description", desc);
  meta("property", "og:url", url);
  let c = head.querySelector('link[rel="canonical"]');
  if (!c) { c = document.createElement("link"); c.rel = "canonical"; head.appendChild(c); }
  c.href = url;
  const ld = {
    "@context": "https://schema.org",
    "@type": f.type === "silver" ? "Residence" : "LocalBusiness",
    name: f.name,
    url,
    description: desc,
    ...(f.address ? { address: { "@type": "PostalAddress", streetAddress: f.address, addressRegion: f.region || undefined, addressLocality: f.district || undefined, addressCountry: "KR" } } : {}),
    ...(f.lat && f.lng ? { geo: { "@type": "GeoCoordinates", latitude: f.lat, longitude: f.lng } } : {}),
  };
  let sc = document.getElementById("ld-facility");
  if (!sc) { sc = document.createElement("script"); sc.type = "application/ld+json"; sc.id = "ld-facility"; head.appendChild(sc); }
  sc.textContent = JSON.stringify(ld);
}
