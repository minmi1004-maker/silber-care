// 돌봄비교 — 시설 목록, 필터, 비교, 후기 기능
(() => {
  const STORAGE_KEY = "dolbom-reviews-v1";
  const MAX_COMPARE = 3;
  const PAGE_SIZE = 30;
  const SCORE_LABELS = {
    facility: "시설·청결",
    staff: "직원 친절",
    program: "프로그램",
    meal: "식사",
    value: "가격 대비 만족",
  };
  const LTC_SOURCE = "국민건강보험공단 「장기요양기관 시설별 현황」·「장기요양기관 평가 결과」";

  const state = { region: "", district: "", type: "", keyword: "", sort: "rating", compare: [], shown: PAGE_SIZE };

  // ---------- 시설 데이터 ----------
  // pool: 지금까지 불러온 모든 시설 (id → 시설). 실버타운은 처음부터, 장기요양기관은 지역을 고를 때 추가됩니다.
  const pool = new Map(FACILITIES.map((f) => [f.id, f]));
  let ltcIndex = null; // data/ltc/index.json
  const ltcLoaded = new Map(); // 지역 → 시설 배열
  const ltcLoading = new Map(); // 지역 → Promise

  const fromLtc = (x, region) => ({
    id: x.id,
    name: x.n,
    type: x.t,
    region,
    district: x.d,
    address: x.a,
    phone: null,
    established: x.y,
    capacity: x.c,
    grade: x.g,
    gradeYear: x.gy,
    tags: x.s || [],
    priceMin: null,
    deposit: null,
    source: "nhis",
    desc: `${region} ${x.d}에 있는 ${FACILITY_TYPES[x.t].label}입니다.` +
      (x.g ? ` ${x.gy}년 국민건강보험공단 정기평가에서 ${x.g}등급을 받았습니다.` : " 아직 공개된 정기평가 등급이 없습니다."),
  });

  const ensureRegion = (region) => {
    if (!region || !ltcIndex?.regions[region] || ltcLoaded.has(region)) return Promise.resolve();
    if (!ltcLoading.has(region)) {
      const p = fetch(`data/ltc/${ltcIndex.regions[region].file}`)
        .then((res) => {
          if (!res.ok) throw new Error(`${region} 데이터를 불러오지 못했어요 (${res.status})`);
          return res.json();
        })
        .then((items) => {
          const list = items.map((x) => fromLtc(x, region));
          list.forEach((f) => pool.set(f.id, f));
          ltcLoaded.set(region, list);
        })
        .finally(() => ltcLoading.delete(region));
      ltcLoading.set(region, p);
    }
    return ltcLoading.get(region);
  };

  // ---------- 후기 저장소 ----------
  // Supabase 설정이 있으면 DB에, 없으면 이 브라우저(localStorage)에 저장합니다.
  const SB = window.SUPABASE_CONFIG || {};
  const useDb = Boolean(SB.url && SB.anonKey);
  // 예전 방식의 anon 키(eyJ...)는 Authorization 헤더도 필요하고,
  // 새 방식의 publishable 키(sb_publishable_...)는 apikey 헤더만 보냅니다.
  const sbHeaders = () => ({
    apikey: SB.anonKey,
    ...(SB.anonKey.startsWith("eyJ") ? { Authorization: `Bearer ${SB.anonKey}` } : {}),
    "Content-Type": "application/json",
  });
  const fromRow = (r) => ({
    facilityId: r.facility_id,
    author: r.author,
    relation: r.relation,
    rating: r.rating,
    scores: { facility: r.score_facility, staff: r.score_staff, program: r.score_program, meal: r.score_meal, value: r.score_value },
    text: r.body,
    date: r.created_at.slice(0, 10),
  });
  const toRow = (r) => ({
    facility_id: r.facilityId,
    author: r.author,
    relation: r.relation,
    rating: r.rating,
    score_facility: r.scores.facility,
    score_staff: r.scores.staff,
    score_program: r.scores.program,
    score_meal: r.scores.meal,
    score_value: r.scores.value,
    body: r.text,
  });

  let userReviews = [];
  let reviewIndex = new Map(); // facilityId → 후기 배열
  const reindexReviews = () => {
    reviewIndex = new Map();
    for (const r of userReviews) {
      if (!reviewIndex.has(r.facilityId)) reviewIndex.set(r.facilityId, []);
      reviewIndex.get(r.facilityId).push(r);
    }
  };

  const loadUserReviews = async () => {
    if (!useDb) {
      try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; }
      catch { return []; }
    }
    const res = await fetch(`${SB.url}/rest/v1/reviews?select=*&order=created_at.desc&limit=5000`, { headers: sbHeaders() });
    if (!res.ok) throw new Error(`후기를 불러오지 못했어요 (${res.status})`);
    return (await res.json()).map(fromRow);
  };
  const saveUserReview = async (review) => {
    if (!useDb) {
      userReviews.push(review);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(userReviews));
      reindexReviews();
      return;
    }
    const res = await fetch(`${SB.url}/rest/v1/reviews`, {
      method: "POST",
      headers: { ...sbHeaders(), Prefer: "return=representation" },
      body: JSON.stringify(toRow(review)),
    });
    if (!res.ok) throw new Error(`후기를 저장하지 못했어요 (${res.status})`);
    const [row] = await res.json();
    userReviews.push(fromRow(row));
    reindexReviews();
  };
  const reviewsFor = (id) => [...(reviewIndex.get(id) || [])].sort((a, b) => b.date.localeCompare(a.date));

  const statsFor = (id) => {
    const list = reviewIndex.get(id) || [];
    const avg = (arr) => (arr.length ? arr.reduce((s, v) => s + v, 0) / arr.length : 0);
    const scores = {};
    for (const key of Object.keys(SCORE_LABELS)) scores[key] = avg(list.map((r) => r.scores[key]));
    return { count: list.length, rating: avg(list.map((r) => r.rating)), scores };
  };

  // ---------- 유틸 ----------
  const $ = (sel) => document.querySelector(sel);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const stars = (n) => {
    const full = Math.round(n);
    return `<span class="stars" aria-label="별점 ${n.toFixed(1)}">${"★".repeat(full)}${"☆".repeat(5 - full)}</span>`;
  };
  const priceText = (f) => {
    if (f.priceMin != null) return `${f.priceMin}~${f.priceMax}${f.priceUnit}`;
    return f.source === "nhis" ? "장기요양 급여 적용 (본인부담 있음)" : "시설에 문의";
  };
  const gradeText = (f) => (f.grade ? `${f.grade}등급${f.gradeYear ? ` (${f.gradeYear})` : ""}` : "");
  const gradeRank = (f) => (f.grade ? "ABCDE".indexOf(f.grade) : 9);
  const sourceBadge = (f) => {
    const title = f.source === "nhis" ? LTC_SOURCE : "공공데이터포털 사회복지시설정보";
    return `<span class="source source-public" title="${esc(title)}">공공데이터</span>`;
  };
  const byId = (id) => pool.get(id);
  const regionNames = () => {
    const set = new Set(FACILITIES.map((f) => f.region));
    if (ltcIndex) Object.keys(ltcIndex.regions).forEach((r) => set.add(r));
    return [...set].sort((a, b) => a.localeCompare(b, "ko"));
  };

  // ---------- 필터 UI ----------
  const renderRegionSelect = () => {
    $("#regionSelect").innerHTML =
      `<option value="">전체 지역</option>` + regionNames().map((r) => `<option ${r === state.region ? "selected" : ""}>${r}</option>`).join("");
  };
  $("#typeSelect").insertAdjacentHTML(
    "beforeend",
    Object.entries(FACILITY_TYPES).map(([k, t]) => `<option value="${k}">${t.label}</option>`).join("")
  );

  const renderTabs = () => {
    const tabs = [["", { label: "전체", icon: "✨" }], ...Object.entries(FACILITY_TYPES)];
    $("#typeTabs").innerHTML = tabs
      .map(([k, t]) => `<button class="tab ${state.type === k ? "active" : ""}" data-type="${k}">${t.icon} ${t.label}</button>`)
      .join("");
  };

  const regionFacilities = () => [
    ...FACILITIES.filter((f) => !state.region || f.region === state.region),
    ...(state.region ? ltcLoaded.get(state.region) || [] : []),
  ];

  const renderDistrictSelect = () => {
    const sel = $("#districtSelect");
    if (!state.region) { sel.hidden = true; state.district = ""; return; }
    const districts = [...new Set(regionFacilities().map((f) => f.district).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ko"));
    if (!districts.includes(state.district)) state.district = "";
    sel.innerHTML = `<option value="">${esc(state.region)} 전체</option>` +
      districts.map((d) => `<option ${d === state.district ? "selected" : ""}>${esc(d)}</option>`).join("");
    sel.hidden = districts.length === 0;
  };

  // 지역을 고르지 않았을 때: 주야간보호·방문요양은 지역 선택 안내
  const renderLtcNotice = () => {
    const box = $("#ltcNotice");
    const needsRegion = !state.region && state.type !== "silver";
    box.hidden = !needsRegion || !ltcIndex;
    if (box.hidden) return;
    const label = state.type ? FACILITY_TYPES[state.type].label : "주야간보호센터·방문요양센터";
    box.innerHTML = `
      <p><strong>${label}</strong>는 전국 2만 곳이 넘어요. 지역을 선택해 주세요.</p>
      <div class="region-chips">
        ${Object.entries(ltcIndex.regions).sort(([a], [b]) => a.localeCompare(b, "ko")).map(([r, c]) => {
          const n = state.type === "daycare" ? c.daycare : state.type === "homecare" ? c.homecare : c.daycare + c.homecare;
          return `<button class="region-chip" data-region="${esc(r)}">${esc(r)} <span>${n.toLocaleString()}</span></button>`;
        }).join("")}
      </div>`;
  };

  // ---------- 목록 ----------
  const filtered = () => {
    const kw = state.keyword.trim().toLowerCase();
    const list = regionFacilities().filter((f) =>
      (!state.district || f.district === state.district) &&
      (!state.type || f.type === state.type) &&
      (!kw || `${f.name} ${f.region} ${f.district} ${f.address || ""} ${f.tags.join(" ")}`.toLowerCase().includes(kw))
    ).map((f) => ({ ...f, stats: statsFor(f.id) }));

    const sorters = {
      rating: (a, b) => (b.stats.rating - a.stats.rating) || (gradeRank(a) - gradeRank(b)),
      reviews: (a, b) => (b.stats.count - a.stats.count) || (gradeRank(a) - gradeRank(b)),
      grade: (a, b) => (gradeRank(a) - gradeRank(b)) || ((b.gradeYear || 0) - (a.gradeYear || 0)),
    };
    return list.sort((a, b) => sorters[state.sort](a, b) || a.name.localeCompare(b.name, "ko"));
  };

  const cardHtml = (f) => {
    const t = FACILITY_TYPES[f.type];
    const checked = state.compare.includes(f.id);
    return `
      <article class="card">
        <div class="card-top">
          <span class="badge badge-${f.type}">${t.icon} ${t.label}</span>
          <span class="card-top-right">
            ${f.grade ? `<span class="grade grade-${f.grade}" title="국민건강보험공단 장기요양기관 정기평가">평가 ${gradeText(f)}</span>` : ""}
            ${sourceBadge(f)}
          </span>
        </div>
        <h3 class="card-title">${esc(f.name)}</h3>
        <p class="card-loc">📍 ${esc(f.region)} ${esc(f.district)}</p>
        ${f.phone ? `<p class="card-loc">📞 ${esc(f.phone)}</p>` : ""}
        <div class="card-rating">
          ${stars(f.stats.rating)} <strong>${f.stats.rating ? f.stats.rating.toFixed(1) : "-"}</strong>
          <span class="muted">후기 ${f.stats.count}개</span>
        </div>
        <p class="card-price">💰 ${priceText(f)}${f.capacity ? ` · 정원 ${f.capacity}명` : ""}</p>
        <div class="tags">${f.tags.map((tg) => `<span class="tag">${esc(tg)}</span>`).join("")}</div>
        <div class="card-actions">
          <label class="compare-check">
            <input type="checkbox" data-compare="${f.id}" ${checked ? "checked" : ""} /> 비교 담기
          </label>
          <button class="btn btn-outline" data-detail="${f.id}">상세 · 후기</button>
        </div>
      </article>`;
  };

  const renderList = () => {
    renderLtcNotice();
    const loading = state.region && ltcLoading.has(state.region);
    const list = filtered();
    const shown = list.slice(0, state.shown);
    const waitingForRegion = !$("#ltcNotice").hidden && list.length === 0;
    $("#resultCount").textContent = loading ? "불러오는 중…" : waitingForRegion ? "" : `시설 ${list.length.toLocaleString()}곳`;
    $("#emptyState").hidden = loading || waitingForRegion || list.length > 0;
    $("#facilityGrid").innerHTML = shown.map(cardHtml).join("");
    const more = $("#moreBtn");
    more.hidden = list.length <= shown.length;
    more.textContent = `더 보기 (${(list.length - shown.length).toLocaleString()}곳 남음)`;
  };

  const applyRegion = async (region) => {
    state.region = region;
    state.district = "";
    state.shown = PAGE_SIZE;
    $("#regionSelect").value = region;
    renderDistrictSelect();
    renderList();
    try {
      await ensureRegion(region);
    } catch (err) {
      console.error(err);
      alert(err.message);
    }
    if (state.region === region) {
      renderDistrictSelect();
      renderList();
    }
  };

  // ---------- 비교 ----------
  const renderCompareBar = () => {
    $("#compareBar").hidden = state.compare.length === 0;
    $("#compareChips").innerHTML =
      state.compare.map((id) => `<span class="chip">${esc(byId(id).name)}<button data-uncompare="${id}" aria-label="빼기">✕</button></span>`).join("") +
      `<span class="muted">${state.compare.length}/${MAX_COMPARE}</span>`;
  };

  const toggleCompare = (id, on) => {
    if (on && state.compare.length >= MAX_COMPARE) {
      alert(`최대 ${MAX_COMPARE}곳까지 비교할 수 있어요.`);
      renderList();
      return;
    }
    state.compare = on ? [...state.compare, id] : state.compare.filter((x) => x !== id);
    renderList();
    renderCompareBar();
  };

  const openCompare = () => {
    const items = state.compare.map((id) => ({ ...byId(id), stats: statsFor(id) }));
    const row = (label, fn) => `<tr><th>${label}</th>${items.map((f) => `<td>${fn(f)}</td>`).join("")}</tr>`;
    const best = (fn) => Math.max(...items.map(fn));
    const scoreRow = (key) => {
      const top = best((f) => f.stats.scores[key]);
      return row(SCORE_LABELS[key], (f) => {
        const v = f.stats.scores[key];
        return `<span class="${v && v === top ? "best" : ""}">${v ? v.toFixed(1) : "-"}</span>`;
      });
    };
    openModal(`
      <h2>시설 비교</h2>
      <div class="table-wrap">
        <table class="compare-table">
          <thead><tr><th></th>${items.map((f) => `<th>${esc(f.name)}</th>`).join("")}</tr></thead>
          <tbody>
            ${row("유형", (f) => FACILITY_TYPES[f.type].label)}
            ${row("주소", (f) => esc(f.address || `${f.region} ${f.district}`))}
            ${row("전화", (f) => esc(f.phone || "-"))}
            ${row("비용", priceText)}
            ${row("보증금", (f) => esc(f.deposit || "-"))}
            ${row("평가등급", (f) => gradeText(f) || "-")}
            ${row("정원", (f) => f.capacity ? `${f.capacity}명` : "-")}
            ${row("설립·지정", (f) => f.established ? `${f.established}년` : "-")}
            ${row("종합 평점", (f) => `${stars(f.stats.rating)} ${f.stats.rating ? f.stats.rating.toFixed(1) : "-"}`)}
            ${row("후기 수", (f) => `${f.stats.count}개`)}
            ${Object.keys(SCORE_LABELS).map(scoreRow).join("")}
            ${row("제공 서비스", (f) => f.tags.map(esc).join(", ") || "-")}
          </tbody>
        </table>
      </div>
      <p class="muted small">초록색 숫자는 해당 항목에서 가장 높은 점수예요.</p>`);
  };

  // ---------- 상세 & 후기 ----------
  const sourceNote = (f) =>
    f.source === "nhis"
      ? `기본정보 출처: ${LTC_SOURCE} (공공데이터포털, ${ltcIndex?.updated || ""} 가공). 전화번호와 최신 정보는 <a href="https://www.longtermcare.or.kr" target="_blank" rel="noopener">노인장기요양보험 누리집</a>에서 기관명으로 확인할 수 있어요.`
      : `기본정보 출처: 공공데이터포털 「한국사회보장정보원_사회복지시설정보서비스」 (${typeof SILVER_DATA_UPDATED !== "undefined" ? SILVER_DATA_UPDATED : ""} 수집). 최신 정보는 시설에 확인해 주세요.`;

  const openDetail = (id) => {
    const f = byId(id);
    const t = FACILITY_TYPES[f.type];
    const st = statsFor(id);
    const reviews = reviewsFor(id);
    openModal(`
      <span class="badge badge-${f.type}">${t.icon} ${t.label}</span> ${sourceBadge(f)}
      <h2>${esc(f.name)}</h2>
      <p class="muted">${[
        `📍 ${esc(f.address || `${f.region} ${f.district}`)}`,
        f.capacity ? `정원 ${f.capacity}명` : "",
        f.established ? `${f.established}년 ${f.source === "nhis" ? "지정" : "설립"}` : "",
      ].filter(Boolean).join(" · ")}</p>
      ${f.phone ? `<p>📞 <a class="phone" href="tel:${esc(f.phone)}">${esc(f.phone)}</a>${f.operator ? ` <span class="muted">· 운영 ${esc(f.operator)}</span>` : ""}</p>` : ""}
      <p>${esc(f.desc)}</p>
      <p class="muted small">${sourceNote(f)}</p>
      <div class="info-grid">
        <div><span class="muted">비용</span><strong>${priceText(f)}</strong></div>
        <div><span class="muted">평가등급</span><strong>${gradeText(f) || (f.type === "silver" ? "해당 없음" : "평가 전")}</strong></div>
        <div><span class="muted">정원</span><strong>${f.capacity ? `${f.capacity}명` : "-"}</strong></div>
        <div><span class="muted">종합 평점</span><strong>${st.rating ? st.rating.toFixed(1) : "-"} / 5</strong></div>
      </div>
      ${f.tags.length ? `<div class="tags" style="margin-top:12px">${f.tags.map((tg) => `<span class="tag">${esc(tg)}</span>`).join("")}</div>` : ""}

      <h3>항목별 평점</h3>
      <div class="score-bars">
        ${Object.entries(SCORE_LABELS).map(([k, label]) => `
          <div class="score-row"><span>${label}</span>
            <div class="bar"><div style="width:${(st.scores[k] / 5) * 100}%"></div></div>
            <b>${st.scores[k] ? st.scores[k].toFixed(1) : "-"}</b></div>`).join("")}
      </div>

      <h3>이용 후기 (${reviews.length})</h3>
      <div class="reviews">
        ${reviews.length ? reviews.map((r) => `
          <div class="review">
            <div class="review-head">${stars(r.rating)} <b>${esc(r.author)}</b> <span class="muted">${esc(r.relation)} · ${r.date}</span></div>
            <p>${esc(r.text)}</p>
          </div>`).join("") : `<p class="muted">아직 후기가 없어요. 첫 후기를 남겨주세요!</p>`}
      </div>

      <h3>후기 남기기</h3>
      <form class="review-form" id="reviewForm">
        <div class="form-row">
          <input name="author" required maxlength="20" placeholder="닉네임 (예: 보호자 김**)" />
          <select name="relation">
            <option>자녀</option><option>배우자</option><option>본인</option><option>기타 가족</option>
          </select>
        </div>
        <div class="score-inputs">
          ${Object.entries(SCORE_LABELS).map(([k, label]) => `
            <label>${label}
              <select name="${k}">${[5, 4, 3, 2, 1].map((n) => `<option value="${n}">${"★".repeat(n)}</option>`).join("")}</select>
            </label>`).join("")}
        </div>
        <textarea name="text" required minlength="10" maxlength="1000" rows="4" placeholder="직접 이용해 보신 경험을 10자 이상 남겨주세요."></textarea>
        <p class="form-error" id="reviewError" hidden></p>
        <button class="btn btn-primary" type="submit">후기 등록</button>
      </form>`);

    $("#reviewForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const form = e.target;
      const fd = new FormData(form);
      const scores = {};
      for (const k of Object.keys(SCORE_LABELS)) scores[k] = Number(fd.get(k));
      const rating = Math.round(Object.values(scores).reduce((s, v) => s + v, 0) / 5);
      const button = form.querySelector("button[type=submit]");
      button.disabled = true;
      button.textContent = "등록 중…";
      try {
        await saveUserReview({
          facilityId: id,
          author: fd.get("author").trim(),
          relation: fd.get("relation"),
          rating,
          scores,
          text: fd.get("text").trim(),
          date: new Date().toISOString().slice(0, 10),
        });
        renderList();
        openDetail(id);
      } catch (err) {
        const box = $("#reviewError");
        box.textContent = `${err.message}. 잠시 후 다시 시도해 주세요.`;
        box.hidden = false;
        button.disabled = false;
        button.textContent = "후기 등록";
      }
    });
  };

  // ---------- 모달 ----------
  const openModal = (html) => {
    $("#modalBody").innerHTML = html;
    $("#modal").hidden = false;
    document.body.style.overflow = "hidden";
    $(".modal-panel").scrollTop = 0;
  };
  const closeModal = () => {
    $("#modal").hidden = true;
    document.body.style.overflow = "";
  };

  // ---------- 이벤트 ----------
  $("#searchForm").addEventListener("submit", (e) => {
    e.preventDefault();
    state.type = $("#typeSelect").value;
    state.keyword = $("#keywordInput").value;
    renderTabs();
    applyRegion($("#regionSelect").value);
    $("#facilities").scrollIntoView({ behavior: "smooth" });
  });
  $("#typeTabs").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-type]");
    if (!btn) return;
    state.type = btn.dataset.type;
    state.shown = PAGE_SIZE;
    $("#typeSelect").value = state.type;
    renderTabs();
    renderList();
  });
  $("#ltcNotice").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-region]");
    if (btn) applyRegion(btn.dataset.region);
  });
  $("#districtSelect").addEventListener("change", (e) => { state.district = e.target.value; state.shown = PAGE_SIZE; renderList(); });
  $("#sortSelect").addEventListener("change", (e) => { state.sort = e.target.value; state.shown = PAGE_SIZE; renderList(); });
  $("#moreBtn").addEventListener("click", () => { state.shown += PAGE_SIZE; renderList(); });
  $("#facilityGrid").addEventListener("change", (e) => {
    const id = e.target.dataset.compare;
    if (id) toggleCompare(id, e.target.checked);
  });
  $("#facilityGrid").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-detail]");
    if (btn) openDetail(btn.dataset.detail);
  });
  $("#compareChips").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-uncompare]");
    if (btn) toggleCompare(btn.dataset.uncompare, false);
  });
  $("#compareClear").addEventListener("click", () => { state.compare = []; renderList(); renderCompareBar(); });
  $("#compareOpen").addEventListener("click", () => {
    if (state.compare.length < 2) return alert("2곳 이상 담아야 비교할 수 있어요.");
    openCompare();
  });
  $("#modal").addEventListener("click", (e) => { if (e.target.closest("[data-close]")) closeModal(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });

  renderRegionSelect();
  renderTabs();
  renderDistrictSelect();
  renderList();
  renderCompareBar();

  // 장기요양기관 지역 목록과 저장된 후기를 불러온 뒤 다시 그립니다.
  fetch("data/ltc/index.json")
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`지역 목록 ${res.status}`))))
    .then((idx) => { ltcIndex = idx; renderRegionSelect(); renderList(); })
    .catch((err) => console.error(err));
  loadUserReviews()
    .then((list) => { userReviews = list; reindexReviews(); renderList(); })
    .catch((err) => console.error(err));
})();
