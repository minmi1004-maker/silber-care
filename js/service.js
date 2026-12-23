// 서비스로 센터 찾기 (service.html)
// 받고 싶은 서비스를 먼저 고르고 → 시·도·시·군·구를 고르면, 고른 서비스를 "모두" 하는 센터를 보여 줘요.
// 자료: data/ltc/*.json 의 방문요양(homecare)·주야간보호(daycare)·복지용구(welfare)·방문목욕(bath)·방문간호(nurse)·단기보호(short) 항목. 같은 기관(장기요양기관기호 11자리)은 하나로 합쳐요.
// 주소 예: service?svc=visit,bath&sido=서울&sgg=강남구
(async () => {
  const { $, esc, TYPES } = SH;
  SH.renderChrome("care");
  const PAGE = 24;

  // 서비스 (tag = 자료의 서비스 이름)
  const SERVICES = [
    { key: "visit", tag: "방문요양", icon: "🏠", desc: "요양보호사가 집으로 와서 식사·이동·청소 등을 도와요" },
    { key: "bath", tag: "방문목욕", icon: "🛁", desc: "목욕 장비를 갖고 집으로 와서 목욕을 도와요" },
    { key: "nurse", tag: "방문간호", icon: "🩺", desc: "간호사 등이 집으로 와서 간호·건강 관리를 해요" },
    { key: "day", tag: "주야간보호", icon: "🚐", desc: "낮 동안 센터에서 식사·돌봄·프로그램을 받아요" },
    { key: "dementia", tag: "치매전담실", icon: "🧠", label: "치매전담 주야간보호", desc: "치매 어르신을 위한 전담 공간이 있는 주야간보호" },
    { key: "short", tag: "단기보호", icon: "🛏️", desc: "며칠~몇 달 동안 센터에서 지내며 돌봄을 받아요" },
    { key: "equip", tag: "복지용구", icon: "🦯", desc: "지팡이·휠체어·전동침대 등 용품을 사거나 빌려요" },
  ];
  const byKey = Object.fromEntries(SERVICES.map((s) => [s.key, s]));
  const nameOf = (s) => s.label || s.tag;
  // 주야간보호 쪽 서비스를 고르면 상세 화면도 주야간보호 정보로 열어요
  const DAY_KEYS = ["day", "dementia"];

  const state = { svc: [], sido: "", sgg: "", sort: "grade", shown: PAGE, centers: [], vac: new Map(), near: null };
  const sidoSel = $("#sidoSel"), sggSel = $("#sggSel"), grid = $("#svcGrid");

  // 빈자리 (방문요양·주야간보호 둘 다)
  if (window.Vacancy) {
    Promise.all([Vacancy.load("homecare"), Vacancy.load("daycare")]).then(([a, b]) => {
      state.vac = new Map([...a, ...b]);
      if (state.centers.length) render();
    });
  }

  // ---------- 서비스 카드 ----------
  function paintServices(counts) {
    grid.innerHTML = SERVICES.map((s) => {
      const on = state.svc.includes(s.key);
      const n = counts ? counts[s.key] || 0 : null;
      return `
        <label class="svc-opt ${on ? "on" : ""} ${n === 0 ? "empty" : ""}">
          <input type="checkbox" value="${s.key}" ${on ? "checked" : ""} />
          <span class="svc-icon" aria-hidden="true">${s.icon}</span>
          <span class="svc-text"><span class="svc-name"><b>${esc(nameOf(s))}</b>${n != null ? ` <small class="svc-n">${n.toLocaleString()}곳</small>` : ""}</span><small>${esc(s.desc)}</small></span>
        </label>`;
    }).join("");
  }

  // ---------- 지역 ----------
  async function fillSido() {
    const idx = await SH.ltcIndex();
    const regions = Object.keys(idx.regions).filter((r) => idx.regions[r].homecare || idx.regions[r].daycare).sort(SH.regionCmp);
    sidoSel.innerHTML = `<option value="">시·도 선택</option>` + regions.map((r) => `<option>${esc(r)}</option>`).join("");
  }

  // 같은 기관의 방문요양·주야간보호 항목을 하나로: { code, items: {homecare, daycare}, services:Set, district, name }
  async function loadCenters(sido) {
    const sidos = Array.isArray(sido) ? sido : [sido];
    const lists = await Promise.all(sidos.flatMap((g) => KINDS.map((t) => SH.facilitiesFor(t, g))));
    const map = new Map();
    for (const f of lists.flat()) {
      const code = f.id.slice(0, 11);
      const c = map.get(code) || { code, items: {}, services: new Set() };
      c.items[f.type] = f;
      c.services.add({ homecare: "방문요양", daycare: "주야간보호", welfare: "복지용구", bath: "방문목욕", nurse: "방문간호", short: "단기보호" }[f.type]);
      f.tags.forEach((t) => c.services.add(t));
      map.set(code, c);
    }
    return [...map.values()];
  }

  function fillSgg() {
    const counts = new Map();
    for (const c of state.centers) {
      const d = anyItem(c).district;
      if (d) counts.set(d, (counts.get(d) || 0) + 1);
    }
    const list = [...counts.keys()].sort((a, b) => a.localeCompare(b, "ko"));
    sggSel.disabled = !state.sido || !list.length;
    sggSel.innerHTML = state.sido
      ? `<option value="">${esc(state.sido)} 전체</option>` + list.map((d) => `<option ${d === state.sgg ? "selected" : ""}>${esc(d)}</option>`).join("")
      : `<option value="">시·도를 먼저 골라 주세요</option>`;
    if (!list.includes(state.sgg)) state.sgg = "";
  }

  const KINDS = ["homecare", "daycare", "welfare", "bath", "nurse", "short"];
  const anyItem = (c) => KINDS.map((t) => c.items[t]).find(Boolean);
  // ---------- 결과 ----------
  // 상세 화면·평가등급·빈자리는 고른 서비스에 맞는 쪽(방문요양 또는 주야간보호) 기준
  // 고른 서비스 순서대로, 그 서비스가 주 업무인 항목이 있으면 그것 (예: 방문목욕만 고름 → 방문목욕 전문 기관은 방문목욕 상세)
  const SVC_TYPE = { visit: "homecare", day: "daycare", dementia: "daycare", equip: "welfare", bath: "bath", nurse: "nurse", short: "short" };
  // 평가 등급은 서비스마다 따로 있어요 (예: 방문요양 B · 주야간보호 A). 고른 서비스 중 가장 좋은 등급으로 정렬하고,
  // 상세 화면도 그 등급을 가진 쪽으로 열어요 (2026-12-19 사용자 선택 A안)
  const gradeTag = (k) => (byKey[k].tag === "치매전담실" ? "주야간보호" : byKey[k].tag);
  const pickedTags = () => [...new Set(state.svc.map(gradeTag))];
  const gradeOf = (c, tag) => {
    for (const t of KINDS) { const f = c.items[t]; const g = f && SH.serviceGrade(f, tag); if (g) return { g, f, tag }; }
    return null;
  };
  const bestGrade = (c) => pickedTags().map((tag) => gradeOf(c, tag)).filter(Boolean).sort((a, b) => SH.letterRank(a.g) - SH.letterRank(b.g))[0] || null;
  const firstPicked = (c) => {
    for (const k of state.svc) { const f = c.items[SVC_TYPE[k]]; if (f) return f; }
    return anyItem(c);
  };
  const mainItem = (c) => bestGrade(c)?.f || firstPicked(c);
  const inArea = (c) => !state.sgg || anyItem(c).district === state.sgg;
  const hasAll = (c, keys) => keys.every((k) => c.services.has(byKey[k].tag));

  // 고른 서비스별 평가 등급 (서비스를 하나만 고르면 예전처럼 "평가 A등급")
  function gradeChips(c) {
    const tags = pickedTags();
    const T = "국민건강보험공단 장기요양기관 정기평가";
    return `<span class="gchips">${tags.map((tag) => { const x = gradeOf(c, tag); const nm = tags.length === 1 ? "평가" : esc(tag); return x ? `<span class="gchip" title="${T}"><i>${esc(x.g)}</i>${nm} ${esc(x.g)}등급</span>` : `<span class="gchip none"><i>–</i>${nm} 등급 없음</span>`; }).join("")}</span>`;
  }


  function cardHtml(c) {
    const f = mainItem(c), T = TYPES[f.type];
    const picked = new Set(state.svc.map((k) => byKey[k].tag));
    const tags = SERVICES.filter((s) => c.services.has(s.tag));
    return `
      <article class="card lr-card">
        <div class="lr-main">
          <h3 class="card-title"><a href="${SH.detailUrl(f)}">${esc(f.name)}</a></h3>
          <p class="card-loc">${state.near && c.dist != null ? `📍 <b class="near-km">${Near.kmText(c.dist)}</b> · ` : ""}${esc(f.region)} ${esc(f.district)} · ${esc(T.label)}</p>
          ${gradeChips(c)}
          <div class="tags" aria-label="하는 서비스">${tags.map((s) => `<span class="tag ${picked.has(s.tag) ? "tag-on" : ""}">${picked.has(s.tag) ? "✔ " : ""}${esc(nameOf(s))}</span>`).join("")}</div>
        </div>
        <div class="lr-side">
          ${window.Vacancy?.KIND?.[f.type] ? Vacancy.badge(state.vac.get(f.id), f.type) : ""}
          <a class="lr-more" href="${SH.detailUrl(f)}">상세 보기 ›</a>
        </div>
      </article>`;
  }

  function render() {
    const area = state.centers.filter(inArea);
    // 서비스 카드에는 이 지역에서 그 서비스를 하는 곳 수 (함께 고른 결과는 아래 결과 줄에)
    const counts = Object.fromEntries(SERVICES.map((s) => [s.key, area.filter((c) => hasAll(c, [s.key])).length]));
    paintServices(state.sido || state.near ? counts : null);
    const box = $("#results");
    if (!(state.sido || state.near) || !state.svc.length) {
      $("#resultBar").hidden = true;
      $("#moreBtn").hidden = true;
      box.innerHTML = `<div class="empty-box"><p>${!state.svc.length ? `받고 싶은 서비스를 먼저 골라 주세요.${state.near ? " 고르시면 내 주변 센터가 나와요." : ""}` : "시·도를 고르거나 [📍 내 주변에서 찾기]를 눌러 주세요."}</p></div>`;
      return;
    }
    const vacRank = (c) => {
      const v = state.vac.get(mainItem(c).id), fr = Vacancy.freshness(v);
      return fr === "none" ? 4 : fr === "old" ? 3 : { open: 0, wait: 1, full: 2 }[v.status] ?? 3;
    };
    const byName = (a, b) => mainItem(a).name.localeCompare(mainItem(b).name, "ko");
    // 가장 좋은 등급 → 등급 받은 서비스가 많은 곳 → 이름
    const gradeN = (c) => pickedTags().filter((tag) => gradeOf(c, tag)).length;
    const byGrade = (a, b) => SH.letterRank(bestGrade(a)?.g) - SH.letterRank(bestGrade(b)?.g) || gradeN(b) - gradeN(a) || byName(a, b);
    const sorter = { dist: (a, b) => a.dist - b.dist || byGrade(a, b), name: byName, grade: byGrade, vacancy: (a, b) => vacRank(a) - vacRank(b) || byGrade(a, b) }[state.sort];
    const list = area.filter((c) => hasAll(c, state.svc)).sort(sorter);
    $("#resultBar").hidden = false;
    $("#count").textContent = `${state.near ? `내 주변 ${state.near.r}km` : `${state.sido} ${state.sgg || "전체"}`} · ${state.svc.map((k) => nameOf(byKey[k])).join(" + ")} · ${list.length.toLocaleString()}곳`;
    if (!list.length) {
      box.innerHTML = `<div class="empty-box"><p>${state.near ? `내 위치에서 ${state.near.r}km 안에는` : "이 지역에는"} 고른 서비스를 모두 하는 센터가 없어요.<br />서비스를 하나 빼거나 ${state.near ? "반경을" : "지역을"} 넓혀 보세요.</p></div>`;
      $("#moreBtn").hidden = true;
      return;
    }
    box.innerHTML = `<div class="grid lr-list">${list.slice(0, state.shown).map(cardHtml).join("")}</div>`;
    const rest = list.length - Math.min(list.length, state.shown);
    $("#moreBtn").hidden = rest <= 0;
    $("#moreBtn").textContent = `더 보기 (${rest.toLocaleString()}곳 남음)`;
  }

  function saveUrl() {
    const q = new URLSearchParams();
    if (state.svc.length) q.set("svc", state.svc.join(","));
    if (state.near) q.set("near", state.near.r);
    if (state.sido && !state.near) q.set("sido", state.sido);
    if (state.sgg) q.set("sgg", state.sgg);
    const s = q.toString();
    history.replaceState(null, "", `${location.pathname}${s ? `?${s}` : ""}`);
  }
  const update = () => { state.shown = PAGE; saveUrl(); render(); };

  async function setSido(sido) {
    state.sido = sido;
    state.centers = [];
    if (sido) {
      $("#results").innerHTML = `<p class="muted">불러오는 중…</p>`;
      try { state.centers = await loadCenters(sido); } catch (e) {
        console.error(e);
        $("#results").innerHTML = `<div class="empty-box"><p>자료를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.</p></div>`;
        return;
      }
      if (state.sido !== sido) return; // 그 사이 다른 시·도를 고름
    }
    fillSgg();
  }

  // ---------- 내 주변에서 찾기 (js/near.js) ----------
  // 고른 서비스와 상관없이 반경 안의 센터를 모두 받아 두고, 서비스 고르기는 그대로 걸러요
  let nearUi = null;
  function clearNear() {
    if (!state.near) return;
    state.near = null;
    nearUi?.reset();
    $('#sortSel option[value="dist"]').hidden = true;
    if (state.sort === "dist") { state.sort = "grade"; $("#sortSel").value = "grade"; }
  }
  if (await Near.ready()) {
    $("#sortSel").insertAdjacentHTML("afterbegin", `<option value="dist" hidden>가까운 순</option>`);
    nearUi = Near.mount($(".svc-area"), {
      onFind: async ({ pos, r }) => {
        const regions = await Near.regionsNear(pos, r, KINDS);
        const centers = await loadCenters(regions);
        state.centers = Near.within(centers, pos, r, (c) => anyItem(c).xy);
        state.near = { pos, r };
        state.sido = ""; state.sgg = "";
        sidoSel.value = "";
        fillSgg();
        $('#sortSel option[value="dist"]').hidden = false;
        state.sort = "dist"; $("#sortSel").value = "dist";
        update();
        $(state.svc.length ? "#resultBar" : "#svcGrid").scrollIntoView({ behavior: "smooth", block: "start" });
      },
    });
  }

  // ---------- 이벤트 ----------
  grid.addEventListener("change", (e) => {
    const k = e.target.value;
    state.svc = e.target.checked ? [...state.svc, k] : state.svc.filter((x) => x !== k);
    state.svc = SERVICES.map((s) => s.key).filter((x) => state.svc.includes(x)); // 순서 고정
    update();
  });
  sidoSel.addEventListener("change", async () => { state.sgg = ""; clearNear(); await setSido(sidoSel.value); update(); });
  sggSel.addEventListener("change", () => { state.sgg = sggSel.value; update(); });
  $("#sortSel").addEventListener("change", (e) => { state.sort = e.target.value; state.shown = PAGE; render(); });
  $("#moreBtn").addEventListener("click", () => { state.shown += PAGE; render(); });

  // ---------- 시작 ----------
  const p = SH.params();
  state.svc = (p.get("svc") || "").split(",").filter((k) => byKey[k]);
  paintServices(null);
  try { await fillSido(); } catch (e) {
    console.error(e);
    sidoSel.innerHTML = `<option value="">지역 목록을 불러오지 못했어요</option>`;
  }
  const sido = p.get("sido");
  if (sido && [...sidoSel.options].some((o) => o.value === sido)) {
    sidoSel.value = sido;
    state.sgg = p.get("sgg") || "";
    await setSido(sido);
    if (state.sgg) sggSel.value = state.sgg;
  }
  render();
  if (nearUi && !sido) await Near.autoStart(nearUi);
})();
