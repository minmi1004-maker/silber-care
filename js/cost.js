// 장기요양 비용 계산기 (cost.html) — 금액표는 data/ltc-rates.js
(() => {
  const { $, esc } = SH;
  SH.renderChrome("care");
  const R = window.LTC_RATES;
  const form = $("#costForm"), out = $("#costResult");
  const won = (n) => `${Math.round(n).toLocaleString("ko-KR")}원`;
  const man = (n) => { // 1,234,567 → "약 123만 원"
    const m = Math.round(n / 10000);
    return m >= 1 ? `약 ${m.toLocaleString("ko-KR")}만 원` : "";
  };
  const num = (el) => Number(String(el.value || "").replace(/[^\d]/g, "")) || 0;
  const GRADES = [["1", "1등급"], ["2", "2등급"], ["3", "3등급"], ["4", "4등급"], ["5", "5등급"], ["cog", "인지지원"]];

  const p = new URLSearchParams(location.search);
  let kind = p.get("kind") === "home" ? "home" : "facility";
  let grade = GRADES.some(([k]) => k === p.get("grade")) ? p.get("grade") : "1";
  let copay = R.copay[p.get("copay")] ? p.get("copay") : "normal";
  let useTouched = false;

  $("#costCopay").innerHTML = Object.entries(R.copay).map(([k, c]) =>
    `<label><input type="radio" name="copay" value="${k}" ${k === copay ? "checked" : ""} /><span>${esc(c.label)}<small data-rate="${k}"></small></span></label>`).join("");
  $("#rateSource").textContent = `금액 기준: ${R.year}년 · ${R.source} (확인일 ${R.checked})`;
  if (R.nextNote) { $("#nextNote").textContent = R.nextNote; $("#nextNote").hidden = false; }

  // 천 단위 쉼표
  form.querySelectorAll("input[inputmode=numeric]").forEach((el) => {
    el.addEventListener("input", () => {
      const n = num(el);
      el.value = n ? n.toLocaleString("ko-KR") : "";
      if (el.name === "use") useTouched = true;
      calc();
    });
  });
  form.addEventListener("change", (e) => {
    if (e.target.name === "kind") { kind = e.target.value; paintGrades(); }
    if (e.target.name === "grade") { grade = e.target.value; useTouched = false; }
    if (e.target.name === "copay") copay = e.target.value;
    calc();
  });

  function paintGrades() {
    const allowed = kind === "facility" ? GRADES.filter(([k]) => k !== "cog") : GRADES;
    if (!allowed.some(([k]) => k === grade)) grade = "1";
    $("#costGrade").innerHTML = allowed.map(([k, l]) =>
      `<label><input type="radio" name="grade" value="${k}" ${k === grade ? "checked" : ""} /><span>${l}</span></label>`).join("");
    form.querySelectorAll("[data-for]").forEach((f) => (f.hidden = f.dataset.for !== kind));
    form.querySelector(`input[name=kind][value=${kind}]`).checked = true;
    useTouched = false;
  }

  function calc() {
    const c = R.copay[copay];
    const rate = kind === "facility" ? c.facility : c.home;
    form.querySelectorAll("[data-rate]").forEach((el) => {
      const x = R.copay[el.dataset.rate];
      el.textContent = `${Math.round((kind === "facility" ? x.facility : x.home) * 100)}%`;
    });
    $("#gradeNote").textContent = kind === "facility"
      ? (grade === "1" || grade === "2" ? "" : "3~5등급은 등급판정위원회에서 시설급여가 필요하다고 인정받은 경우에만 요양원에 들어갈 수 있어요.")
      : (grade === "cog" ? "인지지원등급은 주로 주야간보호(인지활동 프로그램)를 이용해요." : "");

    let rows, total, gov, mine, extra, head;
    if (kind === "facility") {
      const days = Number(form.days.value);
      const perDay = R.nursingDay[grade];
      const benefit = perDay * days;
      gov = benefit * (1 - rate);
      mine = benefit * rate;
      const meal = num(form.meal) * days, room = num(form.room) * days, etc = num(form.etc);
      extra = meal + room + etc;
      head = `요양원 ${grade}등급 · ${days}일`;
      rows = [
        ["장기요양 급여비용", `${won(perDay)} × ${days}일 = ${won(benefit)}`],
        ["└ 공단이 내 줘요", won(gov), "gov"],
        [`└ 본인부담 (${Math.round(rate * 100)}%)`, won(mine), "mine"],
        ["식비", meal ? `${won(num(form.meal))} × ${days}일 = ${won(meal)}` : "시설에 확인", meal ? "mine" : "ask"],
        ["상급침실료", room ? `${won(num(form.room))} × ${days}일 = ${won(room)}` : "다인실이면 없음", room ? "mine" : ""],
        ["그 밖에", etc ? won(etc) : "-", etc ? "mine" : ""],
      ];
    } else {
      const limit = R.homeLimit[grade];
      if (!useTouched) form.use.value = limit.toLocaleString("ko-KR");
      const use = num(form.use);
      const inLimit = Math.min(use, limit), over = Math.max(use - limit, 0);
      gov = inLimit * (1 - rate);
      mine = inLimit * rate + over;
      extra = num(form.homeEtc);
      $("#useNote").innerHTML = `${grade === "cog" ? "인지지원등급" : `${grade}등급`} 월 한도액은 <b>${won(limit)}</b>이에요. 처음에는 한도액을 다 쓴다고 가정해요. 센터에서 알려 준 한 달 금액이 있으면 바꿔 적어 보세요.`;
      head = `재가급여 ${grade === "cog" ? "인지지원등급" : `${grade}등급`}`;
      rows = [
        ["월 한도액", won(limit)],
        ["한 달 이용 금액", won(use)],
        ["└ 공단이 내 줘요", won(gov), "gov"],
        [`└ 본인부담 (${Math.round(rate * 100)}%)`, won(inLimit * rate), "mine"],
        ...(over ? [["한도를 넘은 금액 (전액 본인)", won(over), "mine"]] : []),
        ["식비 등 비급여", extra ? won(extra) : "-", extra ? "mine" : ""],
      ];
    }
    total = mine + extra;
    const noExtra = kind === "facility" && !num(form.meal);
    out.innerHTML = `
      <p class="cost-head">${esc(head)}</p>
      <p class="cost-total-label">한 달에 우리 가족이 내는 돈</p>
      <p class="cost-total">${won(total)}</p>
      <p class="muted small">${man(total)}${noExtra ? " + 식비(시설에 확인)" : ""}</p>
      <table class="cost-table">${rows.map(([k, v, cls]) => `<tr class="${cls || ""}"><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join("")}</table>
      <p class="cost-gov">공단이 내 주는 돈 <b>${won(gov)}</b></p>
      <p class="muted small">참고용 계산이에요. 실제 금액은 시설·이용 시간에 따라 달라요.</p>`;
  }

  paintGrades();
  calc();
})();
