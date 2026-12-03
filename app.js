// 돌봄비교 — 시설 목록, 필터, 비교, 후기 기능
(() => {
  const STORAGE_KEY = "dolbom-reviews-v1";
  const MAX_COMPARE = 3;
  const SCORE_LABELS = {
    facility: "시설·청결",
    staff: "직원 친절",
    program: "프로그램",
    meal: "식사",
    value: "가격 대비 만족",
  };

  const state = { region: "", type: "", keyword: "", sort: "rating", compare: [] };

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
  const seedReviews = SEED_REVIEWS.map((r) => ({ ...r, sample: true }));

  const loadUserReviews = async () => {
    if (!useDb) {
      try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; }
      catch { return []; }
    }
    const res = await fetch(`${SB.url}/rest/v1/reviews?select=*&order=created_at.desc&limit=1000`, { headers: sbHeaders() });
    if (!res.ok) throw new Error(`후기를 불러오지 못했어요 (${res.status})`);
    return (await res.json()).map(fromRow);
  };
  const saveUserReview = async (review) => {
    if (!useDb) {
      userReviews.push(review);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(userReviews));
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
  };
  const reviewsFor = (id) =>
    [...seedReviews, ...userReviews]
      .filter((r) => r.facilityId === id)
      .sort((a, b) => b.date.localeCompare(a.date));

  const statsFor = (id) => {
    const list = reviewsFor(id);
    const avg = (arr) => (arr.length ? arr.reduce((s, v) => s + v, 0) / arr.length : 0);
    const scores = {};
    for (const key of Object.keys(SCORE_LABELS)) scores[key] = avg(list.map((r) => r.scores[key]));
    return { count: list.length, rating: avg(list.map((r) => r.rating)), scores };
  };

  // ---------- 유틸 ----------
  const $ = (sel) => document.querySelector(sel);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const stars = (n) => {
    const full = Math.round(n);
    return `<span class="stars" aria-label="별점 ${n.toFixed(1)}">${"★".repeat(full)}${"☆".repeat(5 - full)}</span>`;
  };
  const priceText = (f) => (f.priceMin != null ? `${f.priceMin}~${f.priceMax}${f.priceUnit}` : "시설에 문의");
  const hasPrice = (f) => f.priceMin != null;
  const sourceBadge = (f) =>
    f.source === "public"
      ? `<span class="source source-public" title="공공데이터포털 사회복지시설정보">공공데이터</span>`
      : `<span class="source source-sample" title="가상의 예시 시설입니다">예시</span>`;
  const byId = (id) => FACILITIES.find((f) => f.id === id);

  // ---------- 필터 초기화 ----------
  const regions = [...new Set(FACILITIES.map((f) => f.region))].sort((a, b) => a.localeCompare(b, "ko"));
  $("#regionSelect").insertAdjacentHTML("beforeend", regions.map((r) => `<option>${r}</option>`).join(""));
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

  // ---------- 목록 ----------
  const filtered = () => {
    const kw = state.keyword.trim().toLowerCase();
    const list = FACILITIES.filter((f) =>
      (!state.region || f.region === state.region) &&
      (!state.type || f.type === state.type) &&
      (!kw || `${f.name} ${f.region} ${f.district} ${f.tags.join(" ")}`.toLowerCase().includes(kw))
    ).map((f) => ({ ...f, stats: statsFor(f.id) }));

    const sorters = {
      rating: (a, b) => b.stats.rating - a.stats.rating,
      reviews: (a, b) => b.stats.count - a.stats.count,
      // 가격 정보가 없는 시설은 항상 뒤로
      priceLow: (a, b) => (hasPrice(b) - hasPrice(a)) || a.priceMin - b.priceMin,
      priceHigh: (a, b) => (hasPrice(b) - hasPrice(a)) || b.priceMax - a.priceMax,
    };
    // 실제(공공데이터) 시설을 항상 예시 시설보다 앞에 보여줍니다.
    const isReal = (f) => (f.source === "public" ? 1 : 0);
    return list.sort((a, b) => (isReal(b) - isReal(a)) || sorters[state.sort](a, b) || a.name.localeCompare(b.name, "ko"));
  };

  const renderList = () => {
    const list = filtered();
    $("#resultCount").textContent = `시설 ${list.length}곳`;
    $("#emptyState").hidden = list.length > 0;
    $("#facilityGrid").innerHTML = list.map((f) => {
      const t = FACILITY_TYPES[f.type];
      const checked = state.compare.includes(f.id);
      return `
        <article class="card">
          <div class="card-top">
            <span class="badge badge-${f.type}">${t.icon} ${t.label}</span>
            <span class="card-top-right">
              ${f.grade ? `<span class="grade grade-${f.grade}" title="장기요양기관 평가등급">평가 ${f.grade}등급</span>` : ""}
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
          <p class="card-price">💰 ${priceText(f)}</p>
          <div class="tags">${f.tags.map((tg) => `<span class="tag">${esc(tg)}</span>`).join("")}</div>
          <div class="card-actions">
            <label class="compare-check">
              <input type="checkbox" data-compare="${f.id}" ${checked ? "checked" : ""} /> 비교 담기
            </label>
            <button class="btn btn-outline" data-detail="${f.id}">상세 · 후기</button>
          </div>
        </article>`;
    }).join("");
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
            ${row("지역", (f) => `${esc(f.region)} ${esc(f.district)}`)}
            ${row("전화", (f) => esc(f.phone || "-"))}
            ${row("비용", priceText)}
            ${row("보증금", (f) => f.deposit || "-")}
            ${row("평가등급", (f) => f.grade ? `${f.grade}등급` : "-")}
            ${row("정원/규모", (f) => f.capacity ? `${f.capacity}명` : "-")}
            ${row("설립", (f) => f.established ? `${f.established}년` : "-")}
            ${row("정보 출처", (f) => f.source === "public" ? "공공데이터" : "예시(가상)")}
            ${row("종합 평점", (f) => `${stars(f.stats.rating)} ${f.stats.rating ? f.stats.rating.toFixed(1) : "-"}`)}
            ${row("후기 수", (f) => `${f.stats.count}개`)}
            ${Object.keys(SCORE_LABELS).map(scoreRow).join("")}
            ${row("특징", (f) => f.tags.map(esc).join(", "))}
          </tbody>
        </table>
      </div>
      <p class="muted small">초록색 숫자는 해당 항목에서 가장 높은 점수예요.</p>`);
  };

  // ---------- 상세 & 후기 ----------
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
        f.established ? `${f.established}년 설립` : "",
      ].filter(Boolean).join(" · ")}</p>
      ${f.phone ? `<p>📞 <a class="phone" href="tel:${esc(f.phone)}">${esc(f.phone)}</a>${f.operator ? ` <span class="muted">· 운영 ${esc(f.operator)}</span>` : ""}</p>` : ""}
      <p>${esc(f.desc)}</p>
      ${f.source === "public"
        ? `<p class="muted small">기본정보 출처: 공공데이터포털 「한국사회보장정보원_사회복지시설정보서비스」 (${typeof SILVER_DATA_UPDATED !== "undefined" ? SILVER_DATA_UPDATED : ""} 수집). 최신 정보는 시설에 확인해 주세요.</p>`
        : `<p class="muted small">이 시설은 화면 구성을 보여주기 위한 가상의 예시입니다.</p>`}
      <div class="info-grid">
        <div><span class="muted">비용</span><strong>${priceText(f)}</strong></div>
        <div><span class="muted">보증금</span><strong>${f.deposit || (hasPrice(f) ? "없음" : "시설에 문의")}</strong></div>
        <div><span class="muted">평가등급</span><strong>${f.grade ? f.grade + "등급" : "해당 없음"}</strong></div>
        <div><span class="muted">종합 평점</span><strong>${st.rating ? st.rating.toFixed(1) : "-"} / 5</strong></div>
      </div>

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
            <div class="review-head">${stars(r.rating)} <b>${esc(r.author)}</b> <span class="muted">${esc(r.relation)} · ${r.date}</span>${r.sample ? ` <span class="sample-tag">예시 후기</span>` : ""}</div>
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
    state.region = $("#regionSelect").value;
    state.type = $("#typeSelect").value;
    state.keyword = $("#keywordInput").value;
    renderTabs();
    renderList();
    $("#facilities").scrollIntoView({ behavior: "smooth" });
  });
  $("#typeTabs").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-type]");
    if (!btn) return;
    state.type = btn.dataset.type;
    $("#typeSelect").value = state.type;
    renderTabs();
    renderList();
  });
  $("#sortSelect").addEventListener("change", (e) => { state.sort = e.target.value; renderList(); });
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

  renderTabs();
  renderList();
  renderCompareBar();

  // 저장된 후기를 불러온 뒤 평점·후기 수를 다시 그립니다.
  loadUserReviews()
    .then((list) => { userReviews = list; renderList(); })
    .catch((err) => console.error(err));
})();
