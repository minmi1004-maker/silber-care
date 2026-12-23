// 서비스별 검색 페이지 (실버타운·방문요양·주야간보호센터·요양원)
// <body data-type="silver|homecare|daycare|nursing"> 로 유형을 정합니다.
(async () => {
  const { $, esc, TYPES } = SH;
  const type = document.body.dataset.type;
  const T = TYPES[type];
  const PAGE = 24;
  SH.renderChrome(type === "silver" ? "silver" : "care");

  const SILVER = type === "silver";
  // 방문요양·주야간보호·요양원은 한 번 검색하면 세 유형 결과를 탭으로 오갈 수 있어요
  const CARE = ["homecare", "daycare", "nursing"];
  const TABS = CARE.includes(type); // 복지용구(welfare)·실버타운은 탭 없이 혼자
  const CMP = Boolean(window.Compare); // 비교 담기 (복지용구 검색 화면에는 없음)
  // picks: 고른 지역 [{ sido, sgg }] — sgg가 ""이면 그 시·도 전체. 시·도를 바꿔도 유지되어 여러 시·도를 섞을 수 있어요.
  const state = { sort: SILVER ? "name" : "grade", shown: PAGE, list: [], picks: [], searched: [], counts: {}, kw: "", vac: new Map(), vacMode: "all", near: null };
  // 빈자리 정보 (js/vacancy.js): 검색 결과 카드 표시 + "빈자리 있는 곳만" + "빈자리 있는 곳 먼저" 정렬
  const VAC = Boolean(window.Vacancy);
  if (VAC) {
    Vacancy.load(type).then((m) => { state.vac = m; if (state.searched.length || state.list.length) render(); });
    const sortSel = $("#sortSel");
    sortSel.insertAdjacentHTML("beforeend", `<option value="vacancy">빈자리 있는 곳 먼저</option>`);
    // 항공권 "직항만"처럼: 전체 / 마감 빼기 / 빈자리 확인된 곳만 (옆에 곳 수를 미리 보여 줘요)
    $("#resultBar").insertAdjacentHTML("afterend", `
      <div class="vac-filter" id="vacFilter" hidden role="radiogroup" aria-label="빈자리로 거르기">
        <span class="vac-filter-label">빈자리</span>
        ${[["all", "전체"], ["nofull", "마감 빼기"], ["open", "빈자리 확인된 곳만"]].map(([v, t]) => `
          <label class="vac-opt"><input type="radio" name="vacMode" value="${v}" ${v === "all" ? "checked" : ""} /><span>${t} <b data-vac-n="${v}"></b></span></label>`).join("")}
        <p class="vac-filter-hint muted small" id="vacHint" hidden></p>
      </div>`);
  }
  // ---------- 내 주변에서 찾기 (2026-12-23) ----------
  // 휴대폰 위치로 반경 안의 시설을 가까운 순으로. 위치는 이 화면 안에서만 쓰고 어디에도 저장·전송하지 않아요.
  // 장기요양기관 좌표는 scripts/add-geo.mjs 가 미리 넣어 둠(xy). 실버타운은 35곳이라 화면에서 주소로 찾음.
  const RADII = [1, 3, 5, 10, 20];
  const toRad = (d) => (d * Math.PI) / 180;
  const distKm = (a, b) => {
    const dLat = toRad(b[0] - a[0]), dLng = toRad(b[1] - a[1]);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLng / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(h));
  };
  const kmText = (d) => (d < 1 ? `${Math.max(10, Math.round(d * 100) * 10)}m` : `${d.toFixed(1)}km`);
  const nearReady = SILVER || Object.values((await SH.ltcIndex()).regions).some((r) => r.bbox);
  if (nearReady) {
    $("#searchForm").insertAdjacentHTML("beforebegin", `
      <div class="near-row" id="nearRow">
        <button type="button" class="btn btn-outline near-btn" id="nearBtn">📍 내 주변에서 찾기</button>
        <label class="near-r">반경 <select id="nearR">${RADII.map((r) => `<option value="${r}" ${r === 3 ? "selected" : ""}>${r}km</option>`).join("")}</select></label>
        <p class="near-msg muted small" id="nearMsg" aria-live="polite">지금 계신 위치로 가까운 곳부터 보여 드려요. 위치는 저장하지 않아요.</p>
      </div>`);
  }
  const getPos = () => new Promise((res, rej) => {
    if (!navigator.geolocation) return rej(new Error("이 브라우저는 위치 찾기를 지원하지 않아요. 지역을 골라 찾아 주세요."));
    navigator.geolocation.getCurrentPosition((p) => res([p.coords.latitude, p.coords.longitude]), (e) => rej(new Error(
      e.code === 1 ? "위치 사용이 꺼져 있어요. 브라우저·기기 설정에서 이 사이트의 위치를 허용하거나, 지역을 골라 찾아 주세요."
        : "지금 위치를 찾지 못했어요. 잠시 후 다시 눌러 주시거나, 지역을 골라 찾아 주세요.")), { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 });
  });
  async function nearPool(t, pos, r) {
    if (t === "silver") {
      const all = await SH.facilitiesFor("silver", "");
      await Promise.all(all.map(async (f) => { if (!f.xy) { const g = await SH.geocode(f.address, f.name).catch(() => null); if (g) f.xy = [g.lat, g.lng]; } }));
      return all;
    }
    const idx = await SH.ltcIndex();
    const dLat = r / 111, dLng = r / (111 * Math.cos(toRad(pos[0])));
    const regions = Object.entries(idx.regions).filter(([, m]) => m.bbox && m[t] > 0 &&
      pos[0] + dLat >= m.bbox[0] && pos[0] - dLat <= m.bbox[2] && pos[1] + dLng >= m.bbox[1] && pos[1] - dLng <= m.bbox[3]).map(([k]) => k);
    return (await Promise.all(regions.map((g) => SH.facilitiesFor(t, g)))).flat();
  }
  async function nearSearch({ scroll = true, instant = false } = {}) {
    const msg = $("#nearMsg"), btn = $("#nearBtn");
    const r = Number($("#nearR").value) || 3;
    btn.disabled = true;
    msg.textContent = "위치를 찾는 중…";
    try {
      const pos = state.near?.pos || await getPos();
      msg.textContent = "가까운 시설을 찾는 중…";
      const find = async (t) => (await nearPool(t, pos, r)).map((f) => (f.xy ? Object.assign(f, { dist: distKm(pos, f.xy) }) : f))
        .filter((f) => f.xy && f.dist <= r);
      if (!TABS) state.list = await find(type);
      else {
        const lists = await Promise.all(CARE.map(find));
        state.counts = Object.fromEntries(CARE.map((t, i) => [t, lists[i].length]));
        state.list = lists[CARE.indexOf(type)];
      }
      state.near = { pos, r };
      state.searched = [];
      state.kw = "";
      if (kwInput) kwInput.value = "";
      state.shown = PAGE;
      state.sort = "dist";
      $("#sortSel").value = "dist";
      $("#formError").hidden = true;
      history.replaceState(null, "", `${location.pathname}?near=${r}`);
      msg.textContent = `내 위치에서 ${r}km 안을 가까운 순으로 보여 드려요. 반경을 바꾸면 다시 찾아요.`;
      render();
      if (scroll) $("#resultBar").scrollIntoView({ behavior: instant ? "auto" : "smooth", block: "start" });
    } catch (e) {
      msg.textContent = e.message;
    } finally { btn.disabled = false; }
  }
  if (nearReady) {
    $("#sortSel").insertAdjacentHTML("afterbegin", `<option value="dist" hidden>가까운 순</option>`);
    $("#nearBtn").addEventListener("click", () => { state.near = null; nearSearch(); });
    $("#nearR").addEventListener("change", () => { if (state.near) nearSearch({ scroll: false }); });
  }

  const kwInput = $("#kwInput");
  // 이름·주소 검색: 띄어쓰기·대소문자 무시
  const norm = (t) => String(t || "").replace(/\s+/g, "").toLowerCase();
  const kwMatch = (f, k) => !k || norm(f.name).includes(k) || norm(f.address).includes(k) || norm(`${f.region}${f.district || ""}`).includes(k);
  const sidoSel = $("#sidoSel"), sggBox = $("#sggBox"), picked = $("#picked"), form = $("#searchForm");
  const key = (p) => `${p.sido}|${p.sgg}`;
  const label = (p) => (p.sgg ? `${p.sido} ${p.sgg}` : `${p.sido} 전체`);

  // ---------- 시·도 ----------
  async function fillSido() {
    try {
      const regions = await SH.regionsFor(type);
      if (!regions.length) { sidoSel.innerHTML = `<option value="">자료를 준비하고 있어요</option>`; return; }
      sidoSel.innerHTML = `<option value="">${type === "silver" ? "전체 시·도" : "시·도 선택"}</option>` +
        regions.map((r) => `<option>${esc(r)}</option>`).join("");
    } catch (e) {
      sidoSel.innerHTML = `<option value="">지역 목록을 불러오지 못했어요</option>`;
      console.error(e);
    }
  }
  // ---------- 지도에서 시·도 고르기 (js/kr-map.js) ----------
  let krMap = null;
  async function mountMap() {
    if (!window.KrMap) return;
    const counts = new Map();
    try {
      if (SILVER) SH.silverList().forEach((f) => counts.set(f.region, (counts.get(f.region) || 0) + 1));
      else {
        const idx = await SH.ltcIndex();
        Object.entries(idx.regions).forEach(([r, c]) => { if (c[type]) counts.set(r, c[type]); });
      }
    } catch (e) { console.error(e); return; }
    const box = document.createElement("div");
    form.prepend(box);
    form.classList.add("with-map");
    krMap = KrMap.mount(box, {
      counts,
      onPick: (sido) => {
        sidoSel.value = sido;
        sidoSel.dispatchEvent(new Event("change"));
      },
    });
  }
  const paintSidoMap = () => {
    if (!krMap) return;
    krMap.setSelected(sidoSel.value);
    krMap.setPicked(state.picks.map((p) => p.sido));
  };

  // ---------- 시·군·구 (여러 개 선택) ----------
  let options = []; // 지금 시·도의 시·군·구 [{ sido, sgg, n }] — 실버타운 '전체 시·도'면 전국
  async function onSido(sido) {
    if (!sido && !SILVER) { options = []; paintOptions(); return; }
    sggBox.innerHTML = `<p class="muted">불러오는 중…</p>`;
    const counts = new Map();
    for (const f of await SH.facilitiesFor(type, sido)) {
      if (f.district) counts.set(`${f.region}|${f.district}`, (counts.get(`${f.region}|${f.district}`) || 0) + 1);
    }
    options = [...counts].map(([k, n]) => { const [s, g] = k.split("|"); return { sido: s, sgg: g, n }; })
      .sort((a, b) => SH.regionCmp(a.sido, b.sido) || a.sgg.localeCompare(b.sgg, "ko"));
    paintOptions();
  }

  function paintOptions() {
    const sido = sidoSel.value;
    if (!sido && !SILVER) { sggBox.innerHTML = `<p class="muted">시·도를 먼저 선택해 주세요.</p>`; return; }
    const on = (p) => state.picks.some((x) => key(x) === key(p));
    const opt = (p, text, n) => `
      <label class="sgg-opt ${on(p) ? "on" : ""}">
        <input type="checkbox" data-sido="${esc(p.sido)}" data-sgg="${esc(p.sgg)}" ${on(p) ? "checked" : ""}/>
        ${esc(text)}${n ? ` <small>${n}곳</small>` : ""}
      </label>`;
    let html;
    if (sido) {
      html = opt({ sido, sgg: "" }, `${sido} 전체`) + options.map((o) => opt(o, o.sgg, o.n)).join("");
    } else {
      // 실버타운 '전체 시·도': 전국 시·군·구를 시·도별로 묶어서 보여줘요
      const groups = new Map();
      for (const o of options) groups.set(o.sido, [...(groups.get(o.sido) || []), o]);
      html = [...groups].map(([s, os]) => `<div class="sgg-group"><b>${esc(s)}</b>${os.map((o) => opt(o, o.sgg, o.n)).join("")}</div>`).join("");
    }
    sggBox.innerHTML = html ? `<div class="sgg-list">${html}</div>` : `<p class="muted">선택할 수 있는 시·군·구가 없어요.</p>`;
  }

  function paintPicked() {
    paintSidoMap();
    picked.innerHTML = state.picks.length
      ? `<span class="picked-label">선택한 지역 ${state.picks.length}곳</span>` +
        state.picks.map((p) => `<span class="chip">${esc(label(p))}<button type="button" data-unpick="${esc(key(p))}" aria-label="${esc(label(p))} 빼기">✕</button></span>`).join("") +
        `<button type="button" class="btn-link" data-unpick="*">모두 지우기</button>`
      : `<span class="muted">${SILVER ? "시·군·구를 고르지 않으면 선택한 시·도 전체(전체 시·도면 전국)를 보여드려요." : "시·군·구를 고르지 않으면 선택한 시·도 전체를 보여드려요."}</span>`;
  }

  function setPick(p, checked) {
    let picks = state.picks.filter((x) => key(x) !== key(p));
    if (checked) {
      // '○○ 전체'와 그 시·도의 개별 시·군·구는 함께 고를 필요가 없어서 서로 해제해요
      picks = picks.filter((x) => x.sido !== p.sido || (p.sgg ? x.sgg : false));
      picks.push(p);
    }
    state.picks = picks;
    $("#formError").hidden = true;
    paintOptions();
    paintPicked();
  }

  function areaText(picks) {
    if (!picks.length) return "전국";
    const g = new Map();
    for (const p of picks) g.set(p.sido, p.sgg ? [...(g.get(p.sido) || []), p.sgg] : []);
    return [...g].map(([s, gs]) => (gs.length ? `${s} ${gs.join("·")}` : `${s} 전체`)).join(", ");
  }

  // ---------- 결과 ----------
  const services = (f) => {
    if (type === "silver") return f.operator ? [`운영 ${f.operator}`] : ["노인복지주택"];
    return f.tags.length ? f.tags : [T.label];
  };
  // 시안 A 결과 카드: 왼쪽 정보 + 오른쪽 평가 등급, 아래 비교 담기·상세 보기
  function cardHtml(f) {
    const inCompare = SH.compareList(type).includes(f.id);
    const g = f.grade;
    return `
      <article class="card sr-card">
        <div class="sr-main">
          <p class="sr-type"><span aria-hidden="true">${T.icon}</span> ${T.label}</p>
          <h3 class="card-title"><a href="${SH.detailUrl(f)}">${esc(f.name)}</a></h3>
          <p class="card-loc">📍 ${state.near && f.dist != null ? `<b class="near-km">${kmText(f.dist)}</b> · ` : ""}${esc(f.region)} ${esc(f.district)}</p>
          ${VAC ? Vacancy.badge(state.vac.get(f.id), type) : ""}
          <div class="tags">${services(f).map((s) => `<span class="tag">${esc(s)}</span>`).join("")}</div>
        </div>
        ${SILVER ? "" : `<div class="sr-side" title="국민건강보험공단 장기요양기관 정기평가">${g ? `<span class="grade-b">${g}</span><span class="sr-glb">평가 ${g}등급</span>` : `<span class="grade-b sr-nog">–</span><span class="sr-glb">평가 전 또는<br>공개 등급 없음</span>`}</div>`}
        <div class="card-actions">
          ${CMP ? `<label class="compare-check"><input type="checkbox" data-compare="${esc(f.id)}" ${inCompare ? "checked" : ""}/> 비교 담기</label>` : "<span></span>"}
          <a class="btn btn-outline" href="${SH.detailUrl(f)}">상세 보기</a>
        </div>
      </article>`;
  }

  const areaQuery = (picks) => {
    const q = new URLSearchParams();
    if (state.near) { q.set("near", state.near.r); return q.toString(); }
    for (const p of picks) q.append("area", p.sgg ? `${p.sido} ${p.sgg}` : p.sido);
    if (state.kw) q.set("q", state.kw);
    return q.toString();
  };

  // 유형 탭: 다른 유형 페이지로 같은 지역 그대로 이동해 결과 위치로 바로 내려가요
  function paintTabs() {
    const nav = $("#typeTabs");
    if (!nav || !TABS) return;
    const q = areaQuery(state.searched || []);
    const SUB = { homecare: "요양보호사가 집으로 방문", daycare: "낮 동안 센터에서 돌봄", nursinghome: "시설에 입소해 생활" };
    nav.hidden = false;
    nav.innerHTML = CARE.map((t) => {
      const X = TYPES[t], n = state.counts?.[t];
      const cur = t === type;
      return `<a class="type-tab ${cur ? "active" : ""}" href="${X.page}${q ? `?${q}#results` : ""}"${cur ? ` aria-current="page"` : ""}>
        <span class="ic" aria-hidden="true">${X.icon}</span><span><b>${esc(X.label)}${n != null && (state.searched?.length || state.near) ? ` <em>${n.toLocaleString()}곳</em>` : ""}</b><small>${SUB[t] || ""}</small></span></a>`;
    }).join("");
  }

  function render() {
    paintTabs();
    const box = $("#results");
    const sorters = {
      name: (a, b) => a.name.localeCompare(b.name, "ko"),
      grade: (a, b) => (SH.gradeRank(a) - SH.gradeRank(b)) || ((b.gradeYear || 0) - (a.gradeYear || 0)) || a.name.localeCompare(b.name, "ko"),
      dist: (a, b) => (a.dist ?? 1e9) - (b.dist ?? 1e9),
      area: (a, b) => SH.regionCmp(a.region, b.region) || (a.district || "").localeCompare(b.district || "", "ko") || a.name.localeCompare(b.name, "ko"),
      // 입소 가능 → 대기 → 마감·오래된 정보 → 정보 없음, 같으면 최근 확인한 곳 먼저
      vacancy: (a, b) => vacRank(a) - vacRank(b) || vacTime(b) - vacTime(a) || sorters[SILVER ? "name" : "grade"](a, b),
    };
    const vacRank = (f) => {
      const v = state.vac.get(f.id), fr = VAC ? Vacancy.freshness(v) : "none";
      return fr === "none" ? 4 : fr === "old" ? 3 : { open: 0, wait: 1, full: 2 }[v.status] ?? 3;
    };
    const vacTime = (f) => { const v = state.vac.get(f.id); return v ? new Date(v.checked_at).getTime() : 0; };
    // 빈자리 거르기: 마감 빼기 = 최근 14일 안에 "마감"으로 확인된 곳만 빼요 (정보 없는 곳은 남겨요)
    const isFull = (f) => { const v = state.vac.get(f.id); return VAC && Vacancy.freshness(v) === "ok" && v.status === "full"; };
    const isOpen = (f) => VAC && Vacancy.isOpen(state.vac.get(f.id));
    const keep = { all: () => true, nofull: (f) => !isFull(f), open: isOpen }[state.vacMode] || (() => true);
    if (VAC) {
      const n = { all: state.list.length, nofull: state.list.filter((f) => !isFull(f)).length, open: state.list.filter(isOpen).length };
      $("#vacFilter").hidden = false;
      for (const k of Object.keys(n)) $(`[data-vac-n="${k}"]`).textContent = n[k].toLocaleString();
      const openOpt = $('#vacFilter input[value="open"]');
      openOpt.closest(".vac-opt").classList.toggle("empty", !n.open);
      const hint = $("#vacHint");
      hint.hidden = Boolean(n.open);
      hint.textContent = "이 지역은 아직 빈자리를 알려 준 시설이 없어요. 시설이 알려 주는 대로 늘어나요.";
    }
    const distOpt = $('#sortSel option[value="dist"]');
    if (distOpt) distOpt.hidden = !state.near;
    if (!state.near && state.sort === "dist") { state.sort = SILVER ? "name" : "grade"; $("#sortSel").value = state.sort; }
    const list = [...state.list].filter(keep).sort(sorters[state.sort]);
    $("#resultBar").hidden = false;
    $("#mapBar").hidden = !list.length;
    if (!list.length) $("#mapBox").hidden = true;
    else if (state.mapOn) paintMap(list.slice(0, state.shown));
    $("#count").textContent = `${state.near ? `내 주변 ${state.near.r}km` : areaText(state.searched)}${state.kw ? ` · "${state.kw}"` : ""} · ${SILVER ? "" : `${T.label} `}${state.vacMode === "open" ? "빈자리 확인된 곳 " : state.vacMode === "nofull" ? "마감 뺀 " : ""}${list.length.toLocaleString()}곳`;
    if (!list.length) {
      box.innerHTML = `
        <div class="empty-box">
          <p>${state.vacMode !== "all" && state.list.length ? "조건에 맞는 시설이 없어요. 빈자리 정보는 시설이 직접 알려 준 곳만 반영돼요." : state.near ? `내 위치에서 ${state.near.r}km 안에 ${esc(T.label)}이(가) 없어요. 반경을 넓혀 보세요.` : state.kw ? `"${esc(state.kw)}"(으)로 찾은 시설이 없어요. 이름 일부만 넣거나 지역을 바꿔 보세요.` : "선택한 지역에 등록된 업체가 없습니다."}</p>
          ${state.vacMode !== "all" && state.list.length ? `<button class="btn btn-outline" type="button" id="vacAll">모든 시설 보기</button>` : `<button class="btn btn-outline" type="button" id="reselect">지역 다시 선택</button>`}
        </div>`;
      if ($("#vacAll")) { $("#vacAll").onclick = () => { $('#vacFilter input[value="all"]').checked = true; state.vacMode = "all"; render(); }; $("#moreBtn").hidden = true; return; }
      $("#reselect").onclick = () => { sidoSel.focus(); sidoSel.scrollIntoView({ behavior: "smooth", block: "center" }); };
      $("#moreBtn").hidden = true;
      return;
    }
    box.innerHTML = `<div class="grid">${list.slice(0, state.shown).map(cardHtml).join("")}</div>`;
    const rest = list.length - Math.min(list.length, state.shown);
    $("#moreBtn").hidden = rest <= 0;
    $("#moreBtn").textContent = `더 보기 (${rest.toLocaleString()}곳 남음)`;
  }

  // ---------- 지도로 보기 (카카오맵) ----------
  // 목록에 지금 보이는 시설(더 보기로 늘린 만큼)을 지도에 표시해요
  let map = null, markers = [], iw = null, mapRun = 0;
  async function paintMap(items) {
    const run = ++mapRun;
    const box = $("#mapBox"), info = $("#mapInfo");
    box.hidden = false;
    info.textContent = "지도를 불러오는 중…";
    let kakao;
    try { kakao = await SH.kakaoMaps(); } catch (e) {
      info.textContent = "지도를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.";
      return;
    }
    if (run !== mapRun) return;
    if (!map) {
      map = new kakao.maps.Map(box, { center: new kakao.maps.LatLng(36.5, 127.8), level: 12 });
      map.addControl(new kakao.maps.ZoomControl(), kakao.maps.ControlPosition.RIGHT);
      iw = new kakao.maps.InfoWindow({ removable: true });
    } else {
      map.relayout();
    }
    markers.forEach((m) => m.setMap(null));
    markers = [];
    iw.close();
    const bounds = new kakao.maps.LatLngBounds();
    if (state.near) {
      // 내 위치 (파란 점) — 지도 화면 안에서만 씀
      const me = new kakao.maps.LatLng(state.near.pos[0], state.near.pos[1]);
      markers.push(new kakao.maps.CustomOverlay({ map, position: me, content: '<div class="me-dot" title="내 위치"></div>', zIndex: 3 }));
      bounds.extend(me);
    }
    let done = 0, found = 0;
    const show = () => {
      info.textContent = done < items.length
        ? `위치 찾는 중… ${done}/${items.length}`
        : `목록의 ${items.length}곳 중 ${found}곳을 지도에 표시했어요.${state.list.length > items.length ? " 더 보기를 누르면 지도에도 추가돼요." : ""}`;
    };
    show();
    const queue = [...items];
    const worker = async () => {
      while (queue.length) {
        const f = queue.shift();
        let pos = f.xy ? { lat: f.xy[0], lng: f.xy[1] } : null;
        if (!pos) try { pos = await SH.geocode(f.address, f.name); } catch { /* 위치를 못 찾으면 건너뜀 */ }
        if (run !== mapRun) return;
        done++;
        if (pos) {
          found++;
          const at = new kakao.maps.LatLng(pos.lat, pos.lng);
          const m = new kakao.maps.Marker({ map, position: at, title: f.name });
          kakao.maps.event.addListener(m, "click", () => {
            iw.setContent(`<div class="map-iw"><b>${esc(f.name)}</b>${f.grade ? ` · 평가 ${esc(f.grade)}등급` : ""}<br><a href="${SH.detailUrl(f)}">상세 보기 ›</a></div>`);
            iw.open(map, m);
          });
          markers.push(m);
          bounds.extend(at);
        }
        show();
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    if (run !== mapRun) return;
    if (found === 1 && !state.near) { map.setCenter(markers[0].getPosition()); map.setLevel(4); }
    else if (found > 1) map.setBounds(bounds);
  }

  function toggleMap() {
    state.mapOn = !state.mapOn;
    const btn = $("#mapToggle");
    btn.textContent = state.mapOn ? "🗺️ 지도 닫기" : "🗺️ 지도로 보기";
    btn.setAttribute("aria-expanded", String(state.mapOn));
    if (state.mapOn) render();
    else { mapRun++; $("#mapBox").hidden = true; $("#mapInfo").textContent = ""; }
  }

  async function search({ scroll = true, instant = false } = {}) {
    let picks = state.picks;
    const kwText = kwInput ? kwInput.value.trim() : "";
    const k = norm(kwText);
    if (!picks.length) {
      const sido = sidoSel.value;
      if (!sido && !SILVER && !k) {
        $("#formError").hidden = false;
        sidoSel.focus();
        return;
      }
      picks = sido ? [{ sido, sgg: "" }] : []; // 실버타운 '전체 시·도' + 미선택 = 전국
    }
    $("#formError").hidden = true;
    state.near = null;
    if ($("#nearMsg")) $("#nearMsg").textContent = "지금 계신 위치로 가까운 곳부터 보여 드려요. 위치는 저장하지 않아요.";
    const sidos = [...new Set(picks.map((p) => p.sido))];
    const inArea = (f) => picks.some((p) => p.sido === f.region && (!p.sgg || p.sgg === f.district));
    // 지역 없이 이름만 검색하면 전국에서 찾아요 (노인돌봄은 시·도 파일을 모두 내려받음)
    const allSidos = picks.length || SILVER ? null : await SH.regionsFor(type);
    if (allSidos) $("#count").textContent = "전국에서 찾는 중…";
    const find = async (t) => {
      const pool = picks.length ? (await Promise.all(sidos.map((s) => SH.facilitiesFor(t, s)))).flat()
        : allSidos ? (await Promise.all(allSidos.map((s) => SH.facilitiesFor(t, s)))).flat()
        : await SH.facilitiesFor(t, "");
      return (picks.length ? pool.filter(inArea) : pool).filter((f) => kwMatch(f, k));
    };
    if (!TABS) {
      state.list = await find(type);
    } else {
      // 같은 지역 파일에 세 유형이 함께 있어서 추가로 내려받는 건 없어요
      const lists = await Promise.all(CARE.map(find));
      state.counts = Object.fromEntries(CARE.map((t, i) => [t, lists[i].length]));
      state.list = lists[CARE.indexOf(type)];
    }
    state.searched = picks;
    state.kw = kwText;
    state.shown = PAGE;
    const q = areaQuery(picks);
    history.replaceState(null, "", `${location.pathname}${q ? `?${q}` : ""}`);
    render();
    const target = $("#resultBar");
    if (scroll) target.scrollIntoView({ behavior: instant ? "auto" : "smooth", block: "start" });
  }

  // ---------- 이벤트 ----------
  sidoSel.addEventListener("change", () => { paintSidoMap(); onSido(sidoSel.value); });
  sggBox.addEventListener("change", (e) => {
    const d = e.target.dataset;
    if (d.sido != null) setPick({ sido: d.sido, sgg: d.sgg }, e.target.checked);
  });
  picked.addEventListener("click", (e) => {
    const b = e.target.closest("[data-unpick]");
    if (!b) return;
    if (b.dataset.unpick === "*") { state.picks = []; paintOptions(); paintPicked(); return; }
    const [sido, sgg] = b.dataset.unpick.split("|");
    setPick({ sido, sgg }, false);
  });
  form.addEventListener("submit", (e) => { e.preventDefault(); search(); });
  $("#sortSel").addEventListener("change", (e) => { state.sort = e.target.value; state.shown = PAGE; render(); });
  $("#vacFilter")?.addEventListener("change", (e) => { if (e.target.name === "vacMode") { state.vacMode = e.target.value; state.shown = PAGE; render(); } });
  $("#moreBtn").addEventListener("click", () => { state.shown += PAGE; render(); });
  $("#mapToggle").addEventListener("click", toggleMap);
  $("#results").addEventListener("change", (e) => {
    const id = e.target.dataset.compare;
    const f = id && state.list.find((x) => x.id === id);
    if (f && window.Compare) window.Compare.toggle(f, e.target.checked);
  });
  if (window.Compare) window.Compare.listen(() => { if (!$("#resultBar").hidden) render(); });

  // ---------- 시작 ----------
  await fillSido();
  await mountMap();
  // 주소 예: ?area=경기 용인시&area=경기 수원시 (예전 주소 ?sido=&sgg= 도 받아요)
  const p = SH.params();
  let initial = p.getAll("area").map((s) => {
    const i = s.indexOf(" ");
    return i < 0 ? { sido: s, sgg: "" } : { sido: s.slice(0, i), sgg: s.slice(i + 1) };
  });
  if (!initial.length && p.get("sido")) initial = [{ sido: p.get("sido"), sgg: p.get("sgg") || "" }];
  const known = [...sidoSel.options].map((o) => o.value);
  state.picks = initial.filter((x) => known.includes(x.sido));
  const sidos = [...new Set(state.picks.map((x) => x.sido))];
  sidoSel.value = sidos.length === 1 || (!SILVER && sidos.length) ? sidos[0] : "";
  await onSido(sidoSel.value);
  paintPicked();
  // 유형 탭을 눌러 들어온 경우(#typeTabs) 결과 위치로 바로 이동
  if (kwInput && p.get("q")) kwInput.value = p.get("q").slice(0, 40);
  const fromTab = location.hash === "#typeTabs" || location.hash === "#results";
  paintTabs();
  const nearR = Number(p.get("near"));
  if (nearReady && nearR) {
    if (RADII.includes(nearR)) $("#nearR").value = String(nearR);
    // 위치를 이미 허락한 경우만 바로 찾아요 (허락 전이면 버튼을 눌러야 물어봄)
    const perm = await navigator.permissions?.query({ name: "geolocation" }).catch(() => null);
    if (perm?.state === "granted") { await nearSearch({ scroll: fromTab, instant: true }); return; }
  }
  if (state.picks.length || SILVER || (kwInput && kwInput.value.trim())) await search({ scroll: fromTab, instant: true });
})();
