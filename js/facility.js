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
    main.innerHTML = `<div class="empty-box"><p>시설 정보를 찾을 수 없어요.</p><a class="btn btn-outline" href="index.html">홈으로</a></div>`;
    return;
  }
  const T = TYPES[f.type];
  // 공단 상세조회 (전화·현원·인력·방 구성 등). 실패해도 기본 정보로 화면을 그려요
  if (f.source === "nhis") main.innerHTML = `<p class="muted">시설 정보를 불러오는 중…</p>`;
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
  document.title = `${f.name} - ${T.label} - 시니어 케어`;
  const listUrl = `${T.page}?area=${encodeURIComponent(f.district ? `${f.region} ${f.district}` : f.region)}`;
  const directions = `https://map.kakao.com/?eName=${encodeURIComponent(f.address || `${f.region} ${f.district} ${f.name}`)}`;

  // ---------- 유형별 상세 항목 (요청서 3-2) ----------
  const row = (label, value, help = "") => `<tr><th>${label}${help ? `<small>${help}</small>` : ""}</th><td>${value}</td></tr>`;
  const tagList = f.tags?.length ? esc(f.tags.join(", ")) : null;
  const typeRows = {
    silver: () => {
      const s = f.plans?.single || {}, c = f.plans?.couple || {};
      const both = (k) => {
        if (!s[k] && !c[k]) return val(null);
        if (s[k] === c[k]) return val(s[k]);
        return `1인 ${val(s[k])} / 부부 ${val(c[k])}`;
      };
      return [
        row("입주 조건", val(f.plans?.condition)),
        row("1인·부부 입주", f.plans ? `${f.plans.single ? "1인 가능" : "1인 미확인"} · ${f.plans.couple ? "부부 가능" : "부부 미확인"}` : val(null)),
        row("면적", both("area"), "시설 표기 기준"),
        row("계약 방식", both("contract")),
        row("보증금", both("deposit")),
        ...(s.rent || c.rent ? [row("월 임대료", both("rent"))] : []),
        row("월 생활비", both("living"), "관리비 등 (식비는 시설마다 포함 여부가 달라요)"),
        row("월 필수 부담액", both("required"), "생활비 + 의무 식비 등"),
        row("의무 식사", both("meal")),
        row("생활 서비스", val(f.plans?.services)),
        row("별도 비용", both("extra")),
        row("보증금 반환·위약금", both("refund")),
        row("견학 문의", f.phone ? `<a href="tel:${esc(f.phone)}">${esc(f.phone)}</a>` : val(null)),
        row("가격 확인일·출처", f.plans?.source
          ? `${esc(f.plans.checkedAt)} · <a href="${esc(f.plans.source)}" target="_blank" rel="noopener">${esc(f.plans.sourceName || "공식 가격표")}</a>${f.plans.note ? `<br><span class="muted small">${esc(f.plans.note)}</span>` : ""}`
          : val(null)),
      ];
    },
    homecare: () => [
      row("센터 주소", val(f.address)),
      row("방문 가능 지역", val(null), "센터 소재지와 다를 수 있어요"),
      row("가능 요일·시간대", val(null)),
      row("제공 서비스", tagList ? `방문요양, ${tagList}` : "방문요양"),
      row("상담 연락처", f.phone ? `<a href="tel:${esc(f.phone)}">${esc(f.phone)}</a>` : val(null)),
    ],
    daycare: () => [
      row("운영시간", val(null)),
      row("이용 인원", val(peopleText), "공단 자료"),
      row("차량 송영 가능 지역", val(null), "센터 소재지와 다를 수 있어요"),
      row("식사", val(mealText), "공단에 신고된 비급여 기준"),
      row("프로그램", programText ? esc(programText) : tagList ? `${tagList} <span class="muted">(그 밖의 프로그램은 ${CHECK})</span>` : val(null)),
      row("이용 비용", `장기요양급여비용의 15% 본인부담 <span class="muted">+ 식사재료비 등 비급여${mealText ? "" : ` (${CHECK})`}</span>`),
      row("상담 연락처", f.phone ? `<a href="tel:${esc(f.phone)}">${esc(f.phone)}</a>` : val(null)),
    ],
    nursing: () => [
      row("입소 조건", `장기요양등급 수급자 <span class="muted">(등급별 조건은 <a href="grade.html">등급 안내</a> 참고)</span>`),
      row("현원·대기", peopleText ? `${esc(peopleText)} <span class="muted">(실제 입소 가능 여부는 상담으로 확인)</span>` : val(null), "공단 자료"),
      row("방 유형", roomText ? esc(roomText) + (tagList ? ` <span class="muted">· ${tagList}</span>` : "") : tagList ? `${tagList} <span class="muted">(방 구성은 ${CHECK})</span>` : val(null)),
      row("면회 조건", val(null)),
      row("급여 본인부담금", "장기요양급여비용의 20% <span class='muted'>(감경 대상은 낮아질 수 있음)</span>"),
      row("비급여 비용", mealText
        ? `${esc(mealText)} <span class="muted">(상급침실·이미용비 등 그 밖의 비용은 ${CHECK})</span>`
        : `식사재료비·상급침실·이미용비 등 <span class="muted">(${CHECK})</span>`),
      ...(programText ? [row("프로그램", esc(programText))] : []),
    ],
  };
  // 공단 상세조회로 알 수 있는 공통 정보 (장기요양기관)
  const extraRows = f.source === "nhis" ? [
    row("인력 현황", val(staffText), "공단 자료"),
    row("홈페이지", D?.homepage ? `<a href="${esc(D.homepage)}" target="_blank" rel="noopener">${esc(D.homepage.replace(/^https?:\/\//, "").replace(/\/$/, ""))}</a>` : val(null)),
    row("찾아오는 길", val(D?.transit)),
    row("주차", val(D?.parking)),
  ] : [];

  const baseRows = [
    row("주소", val(f.address)),
    row("정원", f.capacity ? `${f.capacity}명` : val(null)),
    row(f.source === "nhis" ? "장기요양기관 지정" : "설립", f.established ? `${f.established}년` : val(null)),
    f.type !== "silver" ? row("정기평가 등급", f.grade ? SH.gradeText(f) : "평가 전 또는 공개 등급 없음", "국민건강보험공단") : "",
    f.operator ? row("운영", esc(f.operator)) : "",
  ];

  const sourceNote = f.source === "nhis"
    ? `기본정보 출처: ${SH.LTC_SOURCE} (공공데이터포털).${D ? " 전화번호·현원·인력·방 구성·프로그램 등은 국민건강보험공단 「장기요양기관 시설별 상세조회 서비스」 자료예요." : ""} 최신 정보는 <a href="https://www.longtermcare.or.kr" target="_blank" rel="noopener">노인장기요양보험 누리집</a>에서 기관명으로 확인할 수 있어요.`
    : `기본정보 출처: 공공데이터포털 「한국사회보장정보원_사회복지시설정보서비스」${typeof SILVER_DATA_UPDATED !== "undefined" ? ` (${SILVER_DATA_UPDATED} 수집)` : ""}.`;

  main.innerHTML = `
    <p class="crumb"><a href="index.html">홈</a> › ${f.type === "silver" ? "" : `<a href="care.html">노인돌봄</a> › `}<a href="${listUrl}">${T.label}</a> › 상세</p>
    <div class="detail-head">
      <span class="badge badge-${f.type}">${T.icon} ${T.label}</span>
      ${f.grade ? `<span class="grade grade-${f.grade}">평가 ${f.grade}등급</span>` : ""}
      <h1>${esc(f.name)}</h1>
      <p class="detail-addr">📍 ${esc(f.address || `${f.region} ${f.district}`)}</p>
      <div class="action-row">
        ${f.phone
          ? `<a class="btn btn-primary btn-lg" href="tel:${esc(f.phone)}">📞 전화 문의</a>`
          : `<a class="btn btn-primary btn-lg" href="https://www.longtermcare.or.kr" target="_blank" rel="noopener" title="전화번호가 아직 등록되지 않았어요">📞 전화번호 확인</a>`}
        <a class="btn btn-outline btn-lg" href="${SH.mapSearchUrl(f)}" target="_blank" rel="noopener">🗺️ 지도에서 보기</a>
        <a class="btn btn-outline btn-lg" href="${directions}" target="_blank" rel="noopener">🧭 길찾기</a>
        ${f.type === "silver" ? `<button class="btn btn-outline btn-lg" id="addCompare" type="button"></button>` : ""}
      </div>
      ${f.phone ? "" : `<p class="muted small">이 시설의 전화번호는 아직 등록되지 않았어요. 버튼을 누르면 노인장기요양보험 누리집에서 기관명으로 찾을 수 있어요.</p>`}
    </div>
    ${f.address ? `<div class="map-box map-detail" id="detailMap" aria-label="${esc(f.name)} 위치 지도"><p class="map-msg">지도를 불러오는 중…</p></div>` : ""}

    <div class="tabs" role="tablist">
      <button class="tab active" role="tab" data-tab="info">시설 정보</button>
      <button class="tab" role="tab" data-tab="reviews">후기</button>
    </div>

    <section data-panel="info">
      <h2 class="section-title">기본 정보</h2>
      <table class="info-table">${baseRows.join("")}</table>
      <h2 class="section-title">${T.label} 이용 정보</h2>
      <table class="info-table">${typeRows[f.type]().join("")}${extraRows.join("")}</table>
      <p class="muted small">"${CHECK}"는 아직 확인된 정보가 없다는 뜻이에요. 이용 전에 시설에 직접 문의해 주세요.</p>
      <p class="muted small">${sourceNote}</p>
    </section>

    <section data-panel="reviews" hidden>
      <div id="reviewList"><p class="muted">후기를 불러오는 중…</p></div>
      <h2 class="section-title">후기 남기기</h2>
      <form class="review-form" id="reviewForm">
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
    </section>`;

  // ---------- 탭 ----------
  const showTab = (name) => {
    main.querySelectorAll("[data-tab]").forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
    main.querySelectorAll("[data-panel]").forEach((s) => (s.hidden = s.dataset.panel !== name));
    if (name === "reviews") loadReviews();
  };
  main.querySelector(".tabs").addEventListener("click", (e) => {
    const b = e.target.closest("[data-tab]");
    if (b) { showTab(b.dataset.tab); history.replaceState(null, "", `${location.pathname}${location.search}${b.dataset.tab === "reviews" ? "#reviews" : ""}`); }
  });

  // ---------- 후기 ----------
  const stars = (n) => `<span class="stars">${"★".repeat(Math.round(n))}${"☆".repeat(5 - Math.round(n))}</span>`;
  let loaded = false;
  async function loadReviews(force = false) {
    if (loaded && !force) return;
    loaded = true;
    const box = $("#reviewList");
    try {
      const list = await SH.reviewsFor(f.id);
      box.innerHTML = `<h2 class="section-title">이용 후기 (${list.length})</h2>` + (list.length
        ? list.map((r) => `
          <div class="review">
            <div class="review-head">${stars(r.rating)} <b>${esc(r.author)}</b> <span class="muted">${esc(r.relation)} · ${r.date}</span></div>
            <p>${esc(r.text)}</p>
          </div>`).join("")
        : `<p class="muted">아직 후기가 없어요. 첫 후기를 남겨주세요!</p>`);
    } catch (e) {
      box.innerHTML = `<p class="form-error">${esc(e.message)}</p>`;
    }
  }
  $("#reviewForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.target, fd = new FormData(form), btn = form.querySelector("button[type=submit]");
    const scores = {};
    for (const k of Object.keys(SH.SCORE_LABELS)) scores[k] = Number(fd.get(k));
    btn.disabled = true; btn.textContent = "등록 중…";
    try {
      await SH.saveReview({
        facilityId: f.id, author: fd.get("author").trim(), relation: fd.get("relation"),
        rating: Math.round(Object.values(scores).reduce((a, b) => a + b, 0) / 5), scores,
        text: fd.get("text").trim(), date: new Date().toISOString().slice(0, 10),
      });
      form.reset();
      $("#reviewError").hidden = true;
      await loadReviews(true);
    } catch (err) {
      $("#reviewError").textContent = `${err.message}. 잠시 후 다시 시도해 주세요.`;
      $("#reviewError").hidden = false;
    } finally {
      btn.disabled = false; btn.textContent = "후기 등록";
    }
  });

  // ---------- 실버타운 비교 담기 ----------
  const cmpBtn = $("#addCompare");
  if (cmpBtn) {
    const paint = () => { cmpBtn.textContent = SH.compareList().includes(f.id) ? "✓ 비교에 담김" : "＋ 비교 담기"; };
    cmpBtn.onclick = () => {
      const ids = SH.compareList();
      if (ids.includes(f.id)) SH.setCompare(ids.filter((x) => x !== f.id));
      else if (ids.length >= 3) return alert("비교는 최대 3곳까지 담을 수 있어요. 실버타운 목록에서 정리해 주세요.");
      else SH.setCompare([...ids, f.id]);
      paint();
    };
    paint();
  }

  if (location.hash === "#reviews") showTab("reviews");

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
      mapEl.innerHTML = `<p class="map-msg">지도에 위치를 표시하지 못했어요. 위의 <b>지도에서 보기</b> 버튼으로 확인해 주세요.</p>`;
    }
  }
})();
