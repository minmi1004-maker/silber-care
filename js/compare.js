// 비교 담기·비교하기 (최대 3곳, 같은 유형끼리)
// 실버타운: 1인/부부 가격 비교 · 방문요양/주야간보호/요양원: 평가등급·현원·인력·비용 등 공단 자료 비교
window.Compare = (() => {
  const { esc, val, TYPES, CHECK } = SH;
  const type = document.body.dataset.type;
  const T = TYPES[type];
  const SILVER = type === "silver";
  const MAX = SH.COMPARE_MAX;
  let mode = "single";

  // 비교 바 + 모달을 페이지에 추가
  document.body.insertAdjacentHTML("beforeend", `
    <div class="compare-bar" id="compareBar" hidden>
      <div class="container compare-inner">
        <div id="compareChips" class="compare-chips"></div>
        <div class="compare-actions">
          <button class="btn btn-ghost" id="compareClear" type="button">비우기</button>
          <button class="btn btn-primary" id="compareOpen" type="button">선택한 시설 비교하기</button>
        </div>
      </div>
    </div>
    <div class="modal" id="compareModal" hidden>
      <div class="modal-backdrop" data-close></div>
      <div class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="cmpTitle">
        <button class="modal-close" data-close aria-label="닫기">✕</button>
        <div id="compareBody"></div>
      </div>
    </div>`);

  // 담긴 시설 → 화면용 시설 정보 (실버타운은 최신 가격표와 합쳐서)
  const items = () => SH.compareItems(type)
    .map((x) => (SILVER ? SH.silverList().find((f) => f.id === x.id) : { ...x, type }))
    .filter((f) => f && f.name);
  let onChange = () => {};

  function renderBar() {
    const list = items();
    document.getElementById("compareBar").hidden = list.length === 0;
    document.getElementById("compareChips").innerHTML =
      list.map((f) => `<span class="chip">${esc(f.name)}<button data-uncompare="${esc(f.id)}" aria-label="${esc(f.name)} 빼기">✕</button></span>`).join("") +
      `<span class="muted">${list.length}/${MAX}</span>`;
  }

  // f: 시설 정보 (빼기만 할 때는 id만 있어도 됨)
  function toggle(f, on) {
    if (!SH.toggleCompare({ ...f, type }, on)) alert(`최대 ${MAX}곳까지 비교할 수 있어요.`);
    renderBar();
    onChange();
  }

  // ---------- 실버타운 ----------
  const SILVER_ROWS = [
    ["area", "면적 (공급면적 기준)"],
    ["contract", "계약 방식"],
    ["deposit", "보증금"],
    ["meal", "의무 식사"],
    ["living", "월 생활비 (예상)"],
    ["extra", "별도 비용"],
    ["refund", "위약금 제도"],
    ["checkedAt", "확인일자·출처"],
  ];

  function silverBody(list) {
    const cell = (f, key) => {
      const plan = f.plans?.[mode];
      if (!plan) return val(null);
      if (key === "mealIncluded") return plan.mealIncluded == null ? val(null) : plan.mealIncluded ? "포함 (식비 중복 합산 주의)" : "미포함 (별도 부과)";
      if (key === "checkedAt" && plan.checkedAt && (plan.source || plan.sourceName)) {
        return `${esc(plan.checkedAt)}<br>${/^https?:\/\//.test(plan.source || "")
          ? `<a href="${esc(plan.source)}" target="_blank" rel="noopener">${esc(plan.sourceName || "공식 가격표")}</a>`
          : esc(plan.sourceName || "")}`;
      }
      return val(plan[key]);
    };
    return `
      <h2 id="cmpTitle">실버타운 비교</h2>
      <div class="seg" role="radiogroup" aria-label="입주 조건">
        <button type="button" class="${mode === "single" ? "active" : ""}" data-mode="single" role="radio" aria-checked="${mode === "single"}">1인</button>
        <button type="button" class="${mode === "couple" ? "active" : ""}" data-mode="couple" role="radio" aria-checked="${mode === "couple"}">부부</button>
      </div>
      ${table(list, [
        ...SILVER_ROWS.map(([k, label]) => [label, (f) => cell(f, k)]),
        ["전화", (f) => (f.phone ? `<a href="tel:${esc(f.phone)}">${esc(f.phone)}</a>` : val(null))],
      ])}
      ${list.filter((f) => f.plans?.note).map((f) => `<p class="muted small">· ${esc(f.name)}: ${esc(f.plans.note)}</p>`).join("")}
      <p class="muted small">"${CHECK}"는 해당 조건의 가격을 아직 확인하지 못했다는 뜻이에요. 가격은 시설 공식 가격표로 확인한 값만 표시하며, 확인일과 출처를 함께 적습니다. 평형(타입)이 여러 개면 가장 낮은 값~가장 높은 값으로 보여드려요.</p>`;
  }

  // ---------- 방문요양·주야간보호·요양원 ----------
  const details = new Map(); // id → 공단 상세조회 결과 (undefined: 불러오는 중, null: 실패)
  const LOADING = `<span class="muted">불러오는 중…</span>`;
  // 상세조회 값을 쓰는 칸: 아직 불러오는 중이면 '불러오는 중…'
  const fromD = (fn) => (f) => {
    const D = details.get(f.id);
    if (D === undefined) return LOADING;
    const v = D ? fn(D, f) : null;
    return v == null || v === "" ? val(null) : v;
  };
  const COPAY = { homecare: "15%", daycare: "15%", nursing: "20%" };

  function careRows() {
    const rows = [
      ["평가 등급", (f) => (f.grade ? `<span class="grade grade-${esc(f.grade)}">${esc(f.grade)}등급</span>${f.gradeYear ? `<br><small class="muted">${esc(f.gradeYear)}년 평가</small>` : ""}` : `<span class="muted">평가 전 또는 공개 등급 없음</span>`)],
    ];
    // 방문요양은 정원·현원·프로그램 개념이 없어 빼요
    if (type !== "homecare") {
      rows.push(["정원", (f) => (f.capacity ? `${f.capacity}명` : val(null))]);
      rows.push([type === "nursing" ? "현원·대기" : "이용 인원", fromD((D) => {
        const P = D.people;
        if (!P || !P.capacity) return null;
        return `현원 ${P.now ?? "?"}명 / 정원 ${P.capacity}명${P.waiting != null ? `<br>대기 ${P.waiting}명` : ""}`;
      })]);
    }
    if (type === "nursing") {
      rows.push(["방 유형", fromD((D) => (D.rooms?.length ? D.rooms.map((r) => `${r.beds}인실 ${r.count}개`).join("<br>") : null))]);
    }
    rows.push(["인력 현황", fromD((D) => {
      if (!D.staff?.length) return null;
      const total = D.staff.reduce((s, x) => s + x.count, 0);
      return `<b>총 ${total}명</b><br>` + D.staff.map((s) => `${esc(s.label)} ${s.count}명`).join("<br>");
    })]);
    if (type === "nursing" || type === "daycare") {
      rows.push(["식사재료비", fromD((D) => (D.meal ? esc(D.meal) : null))]);
    }
    rows.push(
      ["본인부담금", () => `장기요양급여비용의 ${COPAY[type]}${type === "homecare" ? "" : `<br><small class="muted">+ 식사재료비 등 비급여</small>`}`],
      [type === "nursing" ? "특징" : "함께 제공 서비스", (f) => (f.tags?.length ? esc(f.tags.join(", ")) : `<span class="muted">없음</span>`)],
      ...(type === "homecare" ? [] : [["프로그램", fromD((D) => (D.programs?.length
        ? `${D.programs.length}개<br><small class="muted">${esc(D.programs.slice(0, 5).join(", "))}${D.programs.length > 5 ? " 등" : ""}</small>`
        : null))]]),
      ["지정 연도", (f) => (f.established ? `${f.established}년` : val(null))],
      ["주소", (f) => val(f.address)],
      ["전화", fromD((D) => (D.phone ? `<a href="tel:${esc(D.phone)}">${esc(D.phone)}</a>` : null))],
    );
    return rows;
  }

  function careBody(list) {
    return `
      <h2 id="cmpTitle">${esc(T.label)} 비교</h2>
      ${table(list, careRows())}
      <p class="muted small">국민건강보험공단 자료 기준이에요. 현원·대기와 인력은 공단에 신고된 값이라 실제와 다를 수 있으니, 이용·입소 가능 여부와 비용은 시설에 직접 확인해 주세요. "${CHECK}"는 공단 자료에 없는 정보예요.</p>`;
  }

  function table(list, rows) {
    return `
      <div class="table-wrap">
        <table class="compare-table">
          <thead><tr><th></th>${list.map((f) => `<th><a href="${SH.detailUrl(f)}">${esc(f.name)}</a><small>${esc(f.region)} ${esc(f.district || "")}</small></th>`).join("")}</tr></thead>
          <tbody>
            ${rows.map(([label, cell]) => `<tr><th>${label}</th>${list.map((f) => `<td>${cell(f)}</td>`).join("")}</tr>`).join("")}
          </tbody>
        </table>
      </div>`;
  }

  function paint() {
    const list = items();
    document.getElementById("compareBody").innerHTML = SILVER ? silverBody(list) : careBody(list);
  }

  function openCompare() {
    const list = items();
    if (list.length < 2) return alert("2곳 이상 담아야 비교할 수 있어요.");
    paint();
    document.getElementById("compareModal").hidden = false;
    document.body.style.overflow = "hidden";
    if (!SILVER) {
      const missing = list.filter((f) => !details.has(f.id) || details.get(f.id) === null);
      missing.forEach((f) => details.delete(f.id));
      Promise.all(missing.map(async (f) => details.set(f.id, await SH.ltcDetail(f)))).then(() => {
        if (!document.getElementById("compareModal").hidden) paint();
      });
    }
  }

  const close = () => {
    document.getElementById("compareModal").hidden = true;
    document.body.style.overflow = "";
  };

  document.addEventListener("click", (e) => {
    const un = e.target.closest("[data-uncompare]");
    if (un) toggle({ id: un.dataset.uncompare }, false);
    if (e.target.closest("#compareClear")) { SH.setCompareItems(type, []); renderBar(); onChange(); }
    if (e.target.closest("#compareOpen")) openCompare();
    const seg = e.target.closest("[data-mode]");
    if (seg) { mode = seg.dataset.mode; paint(); }
    if (e.target.closest("#compareModal [data-close]")) close();
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });

  renderBar();
  return { toggle, listen: (cb) => { onChange = cb; } };
})();
