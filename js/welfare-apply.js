// 복지용구 신청 (welfare-apply.html)
// 1. 필요한 품목 고르기(구입·대여) → 2. 시·도·시·군·구 → 3. 그 지역 복지용구사업소(평가등급 높은 순)
// [이 품목으로 문의] = 시설 상세의 문의 칸에 고른 품목을 미리 채워서 엶 (facility.html ?ask=…#inquiry)
// 품목·기간은 welfare.html 표와 같음 (복지부 「복지용구 급여범위 및 급여기준 등에 관한 고시」 2026.1.20 시행).
// 고시가 바뀌면 welfare.html 표와 아래 ITEMS 를 함께 고칠 것.
// 주소 예: welfare-apply?items=wheelchair-r,handrail-b&sido=서울&sgg=강남구
(async () => {
  const { $, esc } = SH;
  SH.renderChrome();
  const PAGE = 24;

  // key 끝: -b 구입 / -r 대여. same: 같은 품목(구입·대여 중 하나만)
  const ITEMS = [
    ["walker-b", "성인용 보행기", "b", "5년 2개", "🚶"],
    ["cane-b", "지팡이", "b", "2년 1개", "🦯"],
    ["handrail-b", "안전손잡이", "b", "10개까지", "🤚"],
    ["socks-b", "미끄럼방지 양말", "b", "6켤레까지", "🧦"],
    ["mat-b", "미끄럼방지 매트·액", "b", "5개까지", "🟫"],
    ["commode-b", "이동변기", "b", "5년 1개", "🚽"],
    ["urinal-b", "간이변기", "b", "2개까지", "🚽"],
    ["bathchair-b", "목욕의자", "b", "5년 1개", "🪑"],
    ["cushion-b", "욕창예방방석", "b", "3년 1개", "🟤"],
    ["position-b", "자세변환용구", "b", "5개까지", "🛏️"],
    ["pants-b", "요실금팬티", "b", "4개까지", "🩲"],
    ["sensor-b", "기저귀센서", "b", "3년 1개", "📟"],
    ["mouth-b", "구강세척기(마우스피스형)", "b", "5년 1개", "🪥"],
    ["tag-b", "배회감지기(태그형)", "b", "2년 2개", "📍"],
    ["hip-b", "고관절보호대", "b", "2년 1개", "🦴"],
    ["wheelchair-r", "수동휠체어", "r", "5년 1개", "♿"],
    ["ebed-r", "전동침대", "r", "10년 1개", "🛏️"],
    ["mbed-r", "수동침대", "r", "10년 1개", "🛏️"],
    ["mattress-r", "욕창예방매트리스", "r", "3년 1개", "🛌"],
    ["tub-r", "이동욕조", "r", "5년 1개", "🛁"],
    ["lift-r", "목욕리프트", "r", "3년 1개", "🛁"],
    ["wander-r", "배회감지기", "r", "5년 1개", "📡"],
    ["fall-r", "낙상알림시스템", "r", "5년 1개", "🚨"],
    ["ramp-r", "경사로(실외용)", "r", "8년 1개", "⛰️"],
    ["ramp-b", "경사로(실내용)", "b", "2년 6개", "⛰️"],
    ["transfer-b", "이승보조기기", "b", "5년 1개", "🔄", "transfer"],
    ["transfer-r", "이승보조기기", "r", "5년 1개", "🔄", "transfer"],
    ["robot-b", "대화형 정서지원기기", "b", "5년 1개", "💬", "robot"],
    ["robot-r", "대화형 정서지원기기", "r", "5년 1개", "💬", "robot"],
  ].map(([key, name, mode, rule, icon, same]) => ({ key, name, mode, rule, icon, same }));
  const byKey = Object.fromEntries(ITEMS.map((i) => [i.key, i]));
  const MODE = { b: "구입", r: "대여" };

  const state = { items: [], tab: "all", sido: "", sgg: "", sort: "grade", shown: PAGE, list: [], near: null };

  $("#waApp").innerHTML = `
    <form class="region-search svc-search" id="waForm" aria-label="품목과 지역 고르기" onsubmit="return false">
      <fieldset class="svc-field">
        <legend>1. 필요한 품목 <small>여러 개 고를 수 있어요</small></legend>
        <div class="wa-tabs" role="tablist" aria-label="구입·대여">
          <button type="button" role="tab" data-tab="all">전체</button>
          <button type="button" role="tab" data-tab="b">구입 품목</button>
          <button type="button" role="tab" data-tab="r">대여 품목</button>
        </div>
        <div class="wa-items" id="waItems"></div>
        <p class="muted small">같은 품목을 사는 것과 빌리는 것을 함께 할 수는 없어요(경사로 실내용·실외용은 함께 가능). 기간·개수는 그 기간에 받을 수 있는 수예요.</p>
        <div class="wa-sum" id="waSum" aria-live="polite"></div>
      </fieldset>
      <div class="svc-area">
        <label class="sido-field"><span>2. 시·도</span><select id="sidoSel"><option value="">불러오는 중…</option></select></label>
        <label class="sido-field"><span>시·군·구</span><select id="sggSel" disabled><option value="">시·도를 먼저 골라 주세요</option></select></label>
      </div>
    </form>
    <p class="intro-note wa-note">모든 복지용구사업소는 급여 품목 전부를 구입·대여로 제공해야 해요. 다만 <b>갖춘 제품(모델)과 받을 수 있는 날짜는 업체마다 달라요</b> → [이 품목으로 문의]로 물어보세요.</p>
    <div class="result-bar" id="resultBar" hidden>
      <strong id="count"></strong>
      <label class="sort">정렬
        <select id="sortSel">
          <option value="grade" selected>평가등급 높은 순</option>
          <option value="name">이름순</option>
        </select>
      </label>
    </div>
    <div id="results"></div>
    <div class="more-wrap"><button class="btn btn-outline" id="moreBtn" type="button" hidden>더 보기</button></div>`;

  const sidoSel = $("#sidoSel"), sggSel = $("#sggSel");

  // ---------- 품목 ----------
  function paintItems() {
    document.querySelectorAll(".wa-tabs [data-tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === state.tab)));
    const shown = ITEMS.filter((i) => state.tab === "all" || i.mode === state.tab);
    $("#waItems").innerHTML = shown.map((i) => {
      const on = state.items.includes(i.key);
      return `
        <label class="wa-item ${on ? "on" : ""}">
          <input type="checkbox" value="${i.key}" ${on ? "checked" : ""} />
          <span class="wa-icon" aria-hidden="true">${i.icon}</span>
          <span class="wa-text"><b>${esc(i.name)}</b><small><span class="wa-mode wa-mode-${i.mode}">${MODE[i.mode]}</span> ${esc(i.rule)}</small></span>
        </label>`;
    }).join("");
    const picked = state.items.map((k) => byKey[k]);
    $("#waSum").innerHTML = picked.length
      ? `<p><b>고른 품목 ${picked.length}개</b> · ${picked.map((i) => `${esc(i.name)}(${MODE[i.mode]})`).join(", ")}
          <button type="button" class="link-btn" id="waClear">모두 지우기</button></p>
         <p class="muted small">1년에 160만 원 한도 안에서 본인부담 15%(감경 9%·6%, 기초생활수급자 0%)로 이용해요. <a href="welfare.html#cost">비용 자세히</a></p>`
      : `<p class="muted small">아직 고르지 않았어요. 품목을 몰라도 지역만 골라서 업체를 볼 수 있어요.</p>`;
  }
  const label = (i) => `${i.name}(${MODE[i.mode]})`;

  // ---------- 지역 ----------
  async function fillSido() {
    const regions = await SH.regionsFor("welfare");
    sidoSel.innerHTML = `<option value="">시·도 선택</option>` + regions.map((r) => `<option>${esc(r)}</option>`).join("");
  }
  function fillSgg() {
    const counts = new Map();
    for (const f of state.list) if (f.district) counts.set(f.district, (counts.get(f.district) || 0) + 1);
    const ds = [...counts.keys()].sort((a, b) => a.localeCompare(b, "ko"));
    if (!ds.includes(state.sgg)) state.sgg = "";
    sggSel.disabled = !state.sido || !ds.length;
    sggSel.innerHTML = state.sido
      ? `<option value="">${esc(state.sido)} 전체 (${state.list.length}곳)</option>` + ds.map((d) => `<option value="${esc(d)}" ${d === state.sgg ? "selected" : ""}>${esc(d)} (${counts.get(d)}곳)</option>`).join("")
      : `<option value="">시·도를 먼저 골라 주세요</option>`;
  }
  async function setSido(sido) {
    state.sido = sido;
    state.list = [];
    if (sido) {
      $("#results").innerHTML = `<p class="muted">불러오는 중…</p>`;
      try { state.list = await SH.facilitiesFor("welfare", sido); } catch (e) {
        console.error(e);
        $("#results").innerHTML = `<div class="empty-box"><p>자료를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.</p></div>`;
        return;
      }
      if (state.sido !== sido) return;
    }
    fillSgg();
  }

  // ---------- 결과 ----------
  function askText() {
    const picked = state.items.map((k) => byKey[k]);
    if (!picked.length) return "";
    return `복지용구 문의드려요.\n필요한 품목: ${picked.map(label).join(", ")}\n갖추신 제품(모델)과 가격, 받을 수 있는 날짜를 알려 주세요.`;
  }
  function cardHtml(f) {
    const ask = askText();
    const askUrl = `${SH.detailUrl(f)}${ask ? `&ask=${encodeURIComponent(ask)}` : ""}#inquiry`;
    return `
      <article class="card lr-card">
        <div class="lr-main">
          <h3 class="card-title"><a href="${SH.detailUrl(f)}">${esc(f.name)}</a></h3>
          <p class="card-loc">${state.near && f.dist != null ? `📍 <b class="near-km">${Near.kmText(f.dist)}</b> · ` : ""}${esc(f.region)} ${esc(f.district)} · 복지용구사업소</p>
        </div>
        <div class="lr-side lr-row">
          ${f.grade ? `<span class="lr-grade" title="국민건강보험공단 장기요양기관 정기평가"><b class="grade-b">${esc(f.grade)}</b>평가등급</span>` : `<span class="lr-grade lr-nog"><b class="grade-b">–</b>평가 없음</span>`}
          <a class="btn btn-primary" href="${askUrl}">${state.items.length ? "이 품목으로 문의" : "문의하기"}</a>
          <a class="lr-more" href="${SH.detailUrl(f)}">상세 보기 ›</a>
        </div>
      </article>`;
  }
  function render() {
    paintItems();
    const box = $("#results");
    if (!state.sido && !state.near) {
      $("#resultBar").hidden = true;
      $("#moreBtn").hidden = true;
      box.innerHTML = `<div class="empty-box"><p>품목을 고른 뒤 시·도를 고르거나 [📍 내 주변에서 찾기]를 눌러 주세요.</p></div>`;
      return;
    }
    const byName = (a, b) => a.name.localeCompare(b.name, "ko");
    const sorter = state.sort === "dist" ? (a, b) => a.dist - b.dist : state.sort === "name" ? byName : (a, b) => SH.gradeRank(a) - SH.gradeRank(b) || byName(a, b);
    const list = state.list.filter((f) => !state.sgg || f.district === state.sgg).sort(sorter);
    $("#resultBar").hidden = false;
    $("#count").textContent = `${state.near ? `내 주변 ${state.near.r}km` : `${state.sido} ${state.sgg || "전체"}`} · 복지용구 업체 ${list.length.toLocaleString()}곳`;
    if (!list.length) {
      box.innerHTML = `<div class="empty-box"><p>${state.near ? `내 위치에서 ${state.near.r}km 안에는 복지용구 업체가 없어요. 반경을 넓혀 보세요.` : "이 지역에는 복지용구 업체가 없어요. 시·군·구를 넓혀 보세요."}<br />배송·설치비는 가격에 포함되어 있어서, 가까운 다른 지역 업체도 이용할 수 있는지 문의해 보세요.</p></div>`;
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
    if (state.items.length) q.set("items", state.items.join(","));
    if (state.near) q.set("near", state.near.r);
    else if (state.sido) q.set("sido", state.sido);
    if (state.sgg) q.set("sgg", state.sgg);
    const s = q.toString();
    history.replaceState(null, "", `${location.pathname}${s ? `?${s}` : ""}`);
  }
  const update = () => { state.shown = PAGE; saveUrl(); render(); };
  const ordered = (keys) => ITEMS.map((i) => i.key).filter((k) => keys.includes(k));

  // ---------- 내 주변에서 찾기 (js/near.js) ----------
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
    nearUi = Near.mount($("#waForm .svc-area"), {
      onFind: async ({ pos, r }) => {
        const regions = await Near.regionsNear(pos, r, ["welfare"]);
        const all = (await Promise.all(regions.map((g) => SH.facilitiesFor("welfare", g)))).flat();
        state.list = Near.within(all, pos, r);
        state.near = { pos, r };
        state.sido = ""; state.sgg = ""; sidoSel.value = "";
        fillSgg();
        $('#sortSel option[value="dist"]').hidden = false;
        state.sort = "dist"; $("#sortSel").value = "dist";
        update();
        $("#resultBar").scrollIntoView({ behavior: "smooth", block: "start" });
      },
    });
  }

  // ---------- 이벤트 ----------
  $("#waItems").addEventListener("change", (e) => {
    const it = byKey[e.target.value];
    if (!it) return;
    let next = state.items.filter((k) => k !== it.key);
    if (e.target.checked) {
      if (it.same) next = next.filter((k) => byKey[k].same !== it.same); // 같은 품목 구입·대여는 하나만
      next.push(it.key);
    }
    state.items = ordered(next);
    update();
  });
  $("#waForm").addEventListener("click", (e) => {
    const t = e.target.closest("[data-tab]");
    if (t) { state.tab = t.dataset.tab; paintItems(); return; }
    if (e.target.id === "waClear") { state.items = []; update(); }
  });
  sidoSel.addEventListener("change", async () => { state.sgg = ""; clearNear(); await setSido(sidoSel.value); update(); });
  sggSel.addEventListener("change", () => { state.sgg = sggSel.value; update(); });
  $("#sortSel").addEventListener("change", (e) => { state.sort = e.target.value; state.shown = PAGE; render(); });
  $("#moreBtn").addEventListener("click", () => { state.shown += PAGE; render(); });

  // ---------- 시작 ----------
  const p = SH.params();
  state.items = ordered((p.get("items") || "").split(","));
  paintItems();
  try { await fillSido(); } catch (e) {
    console.error(e);
    sidoSel.innerHTML = `<option value="">지역 목록을 불러오지 못했어요</option>`;
  }
  const sido = p.get("sido");
  if (sido && [...sidoSel.options].some((o) => o.value === sido)) {
    sidoSel.value = sido;
    state.sgg = p.get("sgg") || "";
    await setSido(sido);
  }
  render();
  if (nearUi && !sido) await Near.autoStart(nearUi);
})();
