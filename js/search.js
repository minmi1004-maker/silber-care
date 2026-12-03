// 서비스별 검색 페이지 (실버타운·방문요양·주야간보호센터·요양원)
// <body data-type="silver|homecare|daycare|nursing"> 로 유형을 정합니다.
(async () => {
  const { $, esc, TYPES } = SH;
  const type = document.body.dataset.type;
  const T = TYPES[type];
  const PAGE = 24;
  SH.renderChrome(type === "silver" ? "silver" : "care");

  const state = { sido: "", sgg: "", sort: type === "silver" ? "name" : "grade", shown: PAGE, list: [] };
  const sidoSel = $("#sidoSel"), sggSel = $("#sggSel"), form = $("#searchForm");

  // ---------- 시·도 / 시·군·구 ----------
  let all = []; // 선택한 시·도의 시설 전체
  async function fillSido() {
    try {
      const regions = await SH.regionsFor(type);
      sidoSel.innerHTML = `<option value="">${type === "silver" ? "전체 시·도" : "시·도 선택"}</option>` +
        regions.map((r) => `<option>${esc(r)}</option>`).join("");
    } catch (e) {
      sidoSel.innerHTML = `<option value="">지역 목록을 불러오지 못했어요</option>`;
      console.error(e);
    }
  }
  async function onSido(sido, keepSgg = "") {
    state.sido = sido;
    sggSel.disabled = true;
    sggSel.innerHTML = `<option value="">${sido ? "불러오는 중…" : "시·군·구"}</option>`;
    all = sido || type === "silver" ? await SH.facilitiesFor(type, sido) : [];
    const sggs = [...new Set(all.map((f) => f.district).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ko"));
    sggSel.innerHTML = `<option value="">${sido ? `${esc(sido)} 전체` : "시·군·구"}</option>` +
      sggs.map((d) => `<option ${d === keepSgg ? "selected" : ""}>${esc(d)}</option>`).join("");
    sggSel.disabled = !sido || sggs.length === 0;
  }

  // ---------- 결과 ----------
  const services = (f) => {
    if (type === "silver") return f.operator ? [`운영 ${f.operator}`] : ["노인복지주택"];
    return f.tags.length ? f.tags : [T.label];
  };
  function cardHtml(f) {
    const inCompare = SH.compareList().includes(f.id);
    return `
      <article class="card">
        <div class="card-top">
          <span class="badge badge-${f.type}">${T.icon} ${T.label}</span>
          ${f.grade ? `<span class="grade grade-${f.grade}" title="국민건강보험공단 장기요양기관 정기평가">평가 ${f.grade}등급</span>` : ""}
        </div>
        <h3 class="card-title">${esc(f.name)}</h3>
        <p class="card-loc">📍 ${esc(f.region)} ${esc(f.district)}</p>
        <div class="tags">${services(f).map((s) => `<span class="tag">${esc(s)}</span>`).join("")}</div>
        <div class="card-actions">
          ${type === "silver" ? `<label class="compare-check"><input type="checkbox" data-compare="${esc(f.id)}" ${inCompare ? "checked" : ""}/> 비교 담기</label>` : "<span></span>"}
          <a class="btn btn-outline" href="${SH.detailUrl(f)}">상세 보기</a>
        </div>
      </article>`;
  }

  function render() {
    const box = $("#results");
    const sorters = {
      name: (a, b) => a.name.localeCompare(b.name, "ko"),
      grade: (a, b) => (SH.gradeRank(a) - SH.gradeRank(b)) || ((b.gradeYear || 0) - (a.gradeYear || 0)) || a.name.localeCompare(b.name, "ko"),
    };
    const list = [...state.list].sort(sorters[state.sort]);
    $("#resultBar").hidden = false;
    $("#count").textContent = `${state.sido || "전국"}${state.sgg ? ` ${state.sgg}` : ""} · ${list.length.toLocaleString()}곳`;
    if (!list.length) {
      box.innerHTML = `
        <div class="empty-box">
          <p>선택한 지역에 등록된 업체가 없습니다.</p>
          <button class="btn btn-outline" type="button" id="reselect">지역 다시 선택</button>
        </div>`;
      $("#reselect").onclick = () => { sidoSel.focus(); sidoSel.scrollIntoView({ behavior: "smooth", block: "center" }); };
      $("#moreBtn").hidden = true;
      return;
    }
    box.innerHTML = `<div class="grid">${list.slice(0, state.shown).map(cardHtml).join("")}</div>`;
    const rest = list.length - Math.min(list.length, state.shown);
    $("#moreBtn").hidden = rest <= 0;
    $("#moreBtn").textContent = `더 보기 (${rest.toLocaleString()}곳 남음)`;
  }

  async function search({ scroll = true } = {}) {
    if (!state.sido && type !== "silver") {
      $("#formError").hidden = false;
      sidoSel.focus();
      return;
    }
    $("#formError").hidden = true;
    state.sgg = sggSel.value;
    state.list = all.filter((f) => !state.sgg || f.district === state.sgg);
    state.shown = PAGE;
    const q = new URLSearchParams();
    if (state.sido) q.set("sido", state.sido);
    if (state.sgg) q.set("sgg", state.sgg);
    history.replaceState(null, "", `${location.pathname}${q.toString() ? `?${q}` : ""}`);
    render();
    if (scroll) $("#resultBar").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // ---------- 이벤트 ----------
  sidoSel.addEventListener("change", () => onSido(sidoSel.value));
  form.addEventListener("submit", (e) => { e.preventDefault(); search(); });
  $("#sortSel").addEventListener("change", (e) => { state.sort = e.target.value; state.shown = PAGE; render(); });
  $("#moreBtn").addEventListener("click", () => { state.shown += PAGE; render(); });
  $("#results").addEventListener("change", (e) => {
    const id = e.target.dataset.compare;
    if (id && window.SilverCompare) window.SilverCompare.toggle(id, e.target.checked);
  });
  if (window.SilverCompare) window.SilverCompare.listen(() => { if (!$("#resultBar").hidden) render(); });

  // ---------- 시작 ----------
  await fillSido();
  const p = SH.params();
  const sido = p.get("sido") || "";
  if (sido) sidoSel.value = sido;
  if (sido || type === "silver") {
    await onSido(sido, p.get("sgg") || "");
    await search({ scroll: false });
  }
})();
