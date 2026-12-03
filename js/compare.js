// 실버타운 비교 (최대 3곳, 1인/부부 조건)
window.SilverCompare = (() => {
  const { esc, val } = SH;
  const MAX = 3;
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

  const byId = (id) => SH.silverList().find((f) => f.id === id);
  let onChange = () => {};

  function renderBar() {
    const ids = SH.compareList().filter(byId);
    document.getElementById("compareBar").hidden = ids.length === 0;
    document.getElementById("compareChips").innerHTML =
      ids.map((id) => `<span class="chip">${esc(byId(id).name)}<button data-uncompare="${esc(id)}" aria-label="빼기">✕</button></span>`).join("") +
      `<span class="muted">${ids.length}/${MAX}</span>`;
  }

  function toggle(id, on, cb) {
    if (cb) onChange = cb;
    const ids = SH.compareList();
    if (on && !ids.includes(id)) {
      if (ids.length >= MAX) { alert(`최대 ${MAX}곳까지 비교할 수 있어요.`); onChange(); return; }
      SH.setCompare([...ids, id]);
    } else if (!on) {
      SH.setCompare(ids.filter((x) => x !== id));
    }
    renderBar();
    onChange();
  }

  const ROWS = [
    ["area", "면적"],
    ["people", "입주 인원"],
    ["contract", "계약 방식"],
    ["deposit", "보증금"],
    ["rent", "월 임대료"],
    ["living", "월 생활비"],
    ["meal", "의무 식비"],
    ["mealIncluded", "생활비에 식비 포함"],
    ["required", "월 필수 부담액"],
    ["extra", "별도 비용"],
    ["refund", "보증금 반환·위약금"],
    ["checkedAt", "가격 확인일·출처"],
  ];

  function openCompare() {
    const items = SH.compareList().map(byId).filter(Boolean);
    if (items.length < 2) return alert("2곳 이상 담아야 비교할 수 있어요.");
    const cell = (f, key) => {
      const plan = f.plans?.[mode];
      if (!plan) return val(null);
      if (key === "mealIncluded") return plan.mealIncluded == null ? val(null) : plan.mealIncluded ? "포함 (식비 중복 합산 주의)" : "미포함 (별도 부과)";
      if (key === "checkedAt" && plan.checkedAt && plan.source) {
        return `${esc(plan.checkedAt)}<br><a href="${esc(plan.source)}" target="_blank" rel="noopener">${esc(plan.sourceName || "공식 가격표")}</a>`;
      }
      return val(plan[key]);
    };
    document.getElementById("compareBody").innerHTML = `
      <h2 id="cmpTitle">실버타운 비교</h2>
      <div class="seg" role="radiogroup" aria-label="입주 조건">
        <button type="button" class="${mode === "single" ? "active" : ""}" data-mode="single" role="radio" aria-checked="${mode === "single"}">1인</button>
        <button type="button" class="${mode === "couple" ? "active" : ""}" data-mode="couple" role="radio" aria-checked="${mode === "couple"}">부부</button>
      </div>
      <div class="table-wrap">
        <table class="compare-table">
          <thead><tr><th></th>${items.map((f) => `<th><a href="${SH.detailUrl(f)}">${esc(f.name)}</a><small>${esc(f.region)} ${esc(f.district)}</small></th>`).join("")}</tr></thead>
          <tbody>
            ${ROWS.map(([k, label]) => `<tr><th>${label}</th>${items.map((f) => `<td>${cell(f, k)}</td>`).join("")}</tr>`).join("")}
            <tr><th>전화</th>${items.map((f) => `<td>${f.phone ? `<a href="tel:${esc(f.phone)}">${esc(f.phone)}</a>` : val(null)}</td>`).join("")}</tr>
          </tbody>
        </table>
      </div>
      ${items.filter((f) => f.plans?.note).map((f) => `<p class="muted small">· ${esc(f.name)}: ${esc(f.plans.note)}</p>`).join("")}
      <p class="muted small">"${SH.CHECK}"는 해당 조건의 가격을 아직 확인하지 못했다는 뜻이에요. 가격은 시설 공식 가격표로 확인한 값만 표시하며, 확인일과 출처를 함께 적습니다. 평형(타입)이 여러 개면 가장 낮은 값~가장 높은 값으로 보여드려요.</p>`;
    const m = document.getElementById("compareModal");
    m.hidden = false;
    document.body.style.overflow = "hidden";
  }

  document.addEventListener("click", (e) => {
    const un = e.target.closest("[data-uncompare]");
    if (un) toggle(un.dataset.uncompare, false);
    if (e.target.closest("#compareClear")) { SH.setCompare([]); renderBar(); onChange(); }
    if (e.target.closest("#compareOpen")) openCompare();
    const seg = e.target.closest("[data-mode]");
    if (seg) { mode = seg.dataset.mode; openCompare(); }
    if (e.target.closest("#compareModal [data-close]")) {
      document.getElementById("compareModal").hidden = true;
      document.body.style.overflow = "";
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { document.getElementById("compareModal").hidden = true; document.body.style.overflow = ""; }
  });

  renderBar();
  return { toggle, listen: (cb) => { onChange = cb; } };
})();
