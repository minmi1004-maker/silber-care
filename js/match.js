// 부모님 맞춤 돌봄 찾기 (match.html): 질문 7개 → 규칙으로 추천 서비스 + 지역 시설 후보
// 답은 주소(?sido=&sgg=&grade=...)에 담겨서 새로 고침·공유해도 같은 결과가 나와요.
// 추천 규칙은 recommend() 한 곳에 모여 있어요. 나중에 상담 데이터가 쌓이면 이 부분을 바꾸면 돼요.
(async () => {
  const { $, esc, TYPES } = SH;
  SH.renderChrome("match");
  const box = $("#match");
  const R = window.LTC_RATES;
  const AFTER_LOGIN = "sh-match-consult"; // 로그인하고 돌아오면 상담 신청 칸을 다시 열어요

  const PAGE = { silver: "silvertown.html", homecare: "homecare.html", daycare: "daycare.html", nursing: "nursinghome.html" };
  const NAME = { silver: "실버타운", homecare: "방문요양", daycare: "주야간보호센터", nursing: "요양원" };
  const ICON = { silver: "🏡", homecare: "🏠", daycare: "🚐", nursing: "🛏️" };

  // ---------- 질문 ----------
  const Q = [
    { key: "area", title: "부모님이 지내실 지역은 어디인가요?", sub: "시·군·구까지 고르면 더 가까운 곳을 찾아 드려요." },
    { key: "grade", title: "장기요양등급이 있으신가요?", sub: "모르시면 '아직 없음'을 골라 주세요.", opts: [
      ["1", "1등급"], ["2", "2등급"], ["3", "3등급"], ["4", "4등급"], ["5", "5등급"], ["cog", "인지지원등급"], ["none", "아직 없음·신청 중"]] },
    { key: "mob", title: "평소에 어떻게 움직이세요?", opts: [
      ["walk", "혼자 걸어요", "독립 보행"], ["aid", "지팡이·보행기가 필요해요", "보행 보조"], ["wheel", "휠체어를 타요", ""], ["bed", "대부분 누워 지내요", "와상"]] },
    { key: "needs", title: "어떤 도움이 필요하세요?", sub: "해당하는 것을 모두 골라 주세요.", multi: true, opts: [
      ["meal", "식사", "차리기·먹기"], ["move", "이동", "걷기·옮겨 앉기"], ["cog", "인지활동", "기억력·치매 돌봄"], ["daily", "일상생활", "씻기·옷 입기·화장실"], ["few", "아직 혼자 잘 지내요", ""]] },
    { key: "budget", title: "한 달에 생각하는 비용은 얼마인가요?", sub: "식비 등을 포함해 가족이 내는 돈 기준이에요.", opts: [
      ["50", "50만 원 이하"], ["100", "100만 원 이하"], ["200", "200만 원 이하"], ["300", "300만 원 이하"], ["any", "상관없어요"]] },
    { key: "when", title: "언제부터 이용하고 싶으세요?", opts: [
      ["now", "바로"], ["1m", "1개월 안에"], ["3m", "3개월 안에"], ["look", "미리 알아보는 중"]] },
    { key: "life", title: "어떻게 지내시길 바라세요?", opts: [
      ["home", "집에서", "요양보호사가 집으로 방문"], ["day", "낮에는 센터, 밤에는 집", "주간 보호"], ["facility", "시설에 들어가서", "입소·입주"], ["unsure", "잘 모르겠어요", "추천해 주세요"]] },
  ];

  const p = SH.params();
  const ans = {
    sido: p.get("sido") || "", sgg: p.get("sgg") || "",
    grade: p.get("grade") || "", mob: p.get("mob") || "",
    needs: (p.get("needs") || "").split(",").filter(Boolean),
    budget: p.get("budget") || "", when: p.get("when") || "", life: p.get("life") || "",
  };
  const done = () => ans.sido && ans.grade && ans.mob && ans.needs.length && ans.budget && ans.when && ans.life;
  let step = 0;

  const sidos = [...new Set([...(await SH.regionsFor("nursing")), ...(await SH.regionsFor("silver"))])].sort(SH.regionCmp);

  function saveUrl() {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(ans)) if (v && v.length) q.set(k, Array.isArray(v) ? v.join(",") : v);
    history.replaceState(null, "", `${location.pathname}?${q}`);
  }

  // ---------- 질문 화면 ----------
  async function ask() {
    const q = Q[step];
    const pct = Math.round((step / Q.length) * 100);
    let body = "";
    if (q.key === "area") {
      body = `
        <div class="mq-area">
          <label><span>시·도</span><select id="mqSido"><option value="">골라 주세요</option>${sidos.map((s) => `<option ${s === ans.sido ? "selected" : ""}>${esc(s)}</option>`).join("")}</select></label>
          <label><span>시·군·구 <span class="muted small">(선택)</span></span><select id="mqSgg"><option value="">전체</option></select></label>
        </div>`;
    } else {
      const cur = ans[q.key];
      body = `<div class="mq-opts${q.opts.length > 5 ? " mq-many" : ""}">${q.opts.map(([v, label, small]) => {
        const on = q.multi ? cur.includes(v) : cur === v;
        return `<button type="button" class="mq-opt${on ? " on" : ""}" data-v="${v}" aria-pressed="${on}"><b>${label}</b>${small ? `<small>${small}</small>` : ""}</button>`;
      }).join("")}</div>`;
    }
    box.innerHTML = `
      <div class="mq">
        <div class="mq-progress" aria-hidden="true"><span style="width:${pct}%"></span></div>
        <p class="mq-step">${step + 1} / ${Q.length}</p>
        <h2 class="mq-title">${q.title}</h2>
        ${q.sub ? `<p class="muted">${q.sub}</p>` : ""}
        ${body}
        <div class="mq-nav">
          ${step ? `<button type="button" class="btn btn-outline btn-lg" id="mqBack">← 이전</button>` : "<span></span>"}
          ${q.key === "area" || q.multi ? `<button type="button" class="btn btn-primary btn-lg" id="mqNext">${step === Q.length - 1 ? "결과 보기" : "다음 →"}</button>` : ""}
        </div>
      </div>`;
    $("#mqBack")?.addEventListener("click", () => { step--; ask(); });
    if (q.key === "area") {
      const fillSgg = async () => {
        const s = $("#mqSido").value;
        const list = s ? await districts(s) : [];
        $("#mqSgg").innerHTML = `<option value="">전체</option>` + list.map((d) => `<option ${d === ans.sgg ? "selected" : ""}>${esc(d)}</option>`).join("");
      };
      $("#mqSido").onchange = () => { ans.sgg = ""; fillSgg(); };
      await fillSgg();
      $("#mqNext").onclick = () => {
        if (!$("#mqSido").value) { $("#mqSido").focus(); $("#mqSido").classList.add("mq-need"); return; }
        ans.sido = $("#mqSido").value; ans.sgg = $("#mqSgg").value;
        next();
      };
      return;
    }
    box.querySelectorAll(".mq-opt").forEach((b) => {
      b.onclick = () => {
        const v = b.dataset.v;
        if (!q.multi) { ans[q.key] = v; return next(); }
        let list = ans.needs.filter((x) => x !== v);
        if (!ans.needs.includes(v)) list = v === "few" ? ["few"] : [...list.filter((x) => x !== "few"), v];
        ans.needs = list;
        $(".mq-opts").classList.remove("mq-need");
        box.querySelectorAll(".mq-opt").forEach((o) => { const on = list.includes(o.dataset.v); o.classList.toggle("on", on); o.setAttribute("aria-pressed", on); });
      };
    });
    $("#mqNext")?.addEventListener("click", () => {
      if (!ans.needs.length) { $(".mq-opts").classList.add("mq-need"); return; }
      next();
    });
  }

  function next() {
    // 등급이 있으면 "혼자 잘 지내요"는 고를 수 없게 하지 않아요 — 그대로 둬요
    step++;
    saveUrl();
    if (step >= Q.length) return result();
    ask();
    box.scrollIntoView({ block: "start", behavior: "smooth" });
  }

  async function districts(sido) {
    const set = new Set();
    for (const t of ["nursing", "daycare", "homecare", "silver"]) (await SH.facilitiesFor(t, sido)).forEach((f) => f.district && set.add(f.district));
    return [...set].sort((a, b) => a.localeCompare(b, "ko"));
  }

  // ---------- 추천 규칙 ----------
  // 결과: { main: 시설 종류, apply: 등급 신청 먼저인지, alts: [다른 후보], why: [이유], notes: [주의] }
  function recommend(a) {
    const why = [], notes = [];
    const g = a.grade, mob = a.mob, n = a.needs;
    const hasGrade = /^[1-5]$/.test(g);
    const heavy = mob === "bed" || ((g === "1" || g === "2") && mob === "wheel");
    const needsHelp = n.some((x) => x !== "few") || mob === "wheel" || mob === "bed";
    let main, alts = [], apply = false;

    if (g === "none") {
      if (!needsHelp && (a.life === "facility" || a.life === "unsure")) {
        main = "silver";
        why.push("혼자 생활하실 수 있고 시설 생활을 생각하셔서, 식사·생활 서비스가 있는 실버타운이 맞아요.");
        notes.push("실버타운은 장기요양보험이 적용되지 않아 보증금과 생활비를 모두 직접 내요. 시설마다 금액 차이가 커요.");
      } else {
        apply = true;
        main = a.life === "facility" ? "nursing" : a.life === "home" ? "homecare" : a.life === "day" ? "daycare"
          : heavy ? "nursing" : mob === "walk" || mob === "aid" ? "daycare" : "homecare";
        if (!needsHelp) main = a.life === "home" ? "homecare" : "daycare";
        why.push("방문요양·주야간보호·요양원은 장기요양등급이 있어야 보험이 적용돼요. 먼저 등급을 신청하세요.");
        why.push(`등급을 받으면 ${NAME[main]}를 이용하시기 좋아요.`);
        if (!needsHelp) alts.push("silver");
      }
    } else if (g === "cog") {
      main = "daycare";
      why.push("인지지원등급은 주야간보호센터의 인지활동 프로그램을 이용할 수 있어요.");
      if (a.life === "facility" || a.life === "home") notes.push("인지지원등급은 요양원·방문요양은 이용할 수 없어요.");
    } else {
      const high = g === "1" || g === "2";
      if (a.life === "facility") {
        main = "nursing";
        why.push("시설 입소를 원하셔서 24시간 돌봄을 받는 요양원을 추천해요.");
        if (!high) { notes.push("3~5등급은 등급판정위원회에서 시설급여가 필요하다고 인정받아야 요양원에 들어갈 수 있어요."); alts.push("daycare", "homecare"); }
        else alts.push("homecare");
      } else if (a.life === "home") {
        main = "homecare";
        why.push("집에서 지내길 원하셔서, 요양보호사가 집으로 오는 방문요양을 추천해요.");
        if (mob !== "bed") alts.push("daycare");
        if (high) alts.push("nursing");
      } else if (a.life === "day") {
        if (mob === "bed") {
          main = "homecare";
          why.push("대부분 누워 지내시면 센터까지 오가기 어려울 수 있어 방문요양을 먼저 추천해요.");
          alts.push("daycare", "nursing");
        } else {
          main = "daycare";
          why.push("낮에는 센터에서 식사·돌봄·프로그램을 받고 저녁에 집으로 돌아오는 주야간보호센터를 추천해요.");
          alts.push("homecare");
        }
      } else {
        if (heavy) { main = "nursing"; why.push("돌봄이 많이 필요하신 상태라 24시간 돌봄을 받는 요양원을 추천해요."); alts.push("homecare"); if (!high) notes.push("3~5등급은 등급판정위원회에서 시설급여가 필요하다고 인정받아야 요양원에 들어갈 수 있어요."); }
        else if (n.includes("cog") || mob === "walk" || mob === "aid") { main = "daycare"; why.push(n.includes("cog") ? "기억력·치매 돌봄이 필요하셔서 인지활동 프로그램이 있는 주야간보호센터를 추천해요." : "걸으실 수 있어 낮 동안 센터에서 돌봄과 프로그램을 받는 주야간보호센터를 추천해요."); alts.push("homecare"); }
        else { main = "homecare"; why.push("집에서 필요한 도움을 받는 방문요양을 추천해요."); alts.push("daycare"); }
      }
      if (hasGrade && n.includes("cog") && main !== "daycare") notes.push("치매 돌봄이 필요하면 시설 상세의 프로그램·평가 등급을 꼭 확인해 보세요.");
    }
    if (mob === "wheel" && main === "daycare") notes.push("휠체어를 쓰시면 차량 송영(리프트)이 되는지 센터에 확인하세요.");
    alts = [...new Set(alts)].filter((t) => t !== main);

    // 비용: 급여 본인부담(일반 기준)만 계산 — 식비 등 비급여는 시설마다 달라 따로 확인
    let cost = null;
    if (R && hasGrade && main === "nursing") cost = { kind: "facility", own: R.nursingDay[g] * 30 * R.copay.normal.facility, label: "급여 본인부담(30일, 일반 20%)" };
    else if (R && (hasGrade || g === "cog") && (main === "homecare" || main === "daycare")) cost = { kind: "home", own: R.homeLimit[g] * R.copay.normal.home, label: "월 한도액을 다 쓸 때 본인부담(일반 15%)" };
    const budget = a.budget === "any" ? Infinity : Number(a.budget) * 10000;
    if (cost && cost.own > budget) notes.push(`예상 본인부담이 생각하신 비용보다 많아요. 소득에 따라 본인부담이 40~60% 줄거나(감경) 없을 수 있어요 — 장기요양인정서에서 확인하세요.`);
    if (main === "silver" && a.budget !== "any" && Number(a.budget) <= 100) notes.push("실버타운은 월 생활비만 100만 원이 넘는 곳이 많아요. 가격표를 비교해 보세요.");
    if (a.when === "now") notes.push("바로 이용하시려면 '빈자리 확인된 곳'부터 연락해 보세요. 자리가 없으면 [자리 나면 알림 받기]를 신청할 수 있어요.");
    return { main, alts, apply, why, notes, cost };
  }

  // ---------- 결과 ----------
  async function candidates(type) {
    let list = await SH.facilitiesFor(type, ans.sido);
    let wide = false;
    if (ans.sgg) {
      const near = list.filter((f) => f.district === ans.sgg);
      if (near.length) list = near; else wide = true;
    }
    const vac = window.Vacancy ? await Vacancy.load(type).catch(() => new Map()) : new Map();
    const full = (f) => { const v = vac.get(f.id); return v && Vacancy.freshness(v) === "ok" && v.status === "full"; };
    const open = (f) => Vacancy.isOpen(vac.get(f.id));
    const fit = list.filter((f) => !full(f));
    fit.sort((x, y) => (open(y) - open(x)) || (SH.gradeRank(x) - SH.gradeRank(y)) || ((y.plans ? 1 : 0) - (x.plans ? 1 : 0)) || x.name.localeCompare(y.name, "ko"));
    return { all: list.length, fit, openN: fit.filter(open).length, vac, wide };
  }

  const areaText = () => `${ans.sido}${ans.sgg ? ` ${ans.sgg}` : ""}`;
  const listUrl = (type, wide) => `${PAGE[type]}?area=${encodeURIComponent(ans.sgg && !wide ? `${ans.sido} ${ans.sgg}` : ans.sido)}`;

  async function result() {
    box.innerHTML = `<p class="muted">부모님께 맞는 곳을 찾는 중…</p>`;
    const r = recommend(ans);
    const c = await candidates(r.main);
    const top = c.fit.slice(0, 6);
    const altCounts = await Promise.all(r.alts.map(async (t) => [t, (await candidates(t)).fit.length]));
    const summary = [
      ["지역", areaText()], ["등급", Q[1].opts.find((o) => o[0] === ans.grade)?.[1]], ["거동", Q[2].opts.find((o) => o[0] === ans.mob)?.[1]],
      ["필요한 도움", ans.needs.map((v) => Q[3].opts.find((o) => o[0] === v)?.[1]).join(", ")],
      ["비용", Q[4].opts.find((o) => o[0] === ans.budget)?.[1]], ["시기", Q[5].opts.find((o) => o[0] === ans.when)?.[1]], ["생활", Q[6].opts.find((o) => o[0] === ans.life)?.[1]],
    ];
    box.innerHTML = `
      <div class="mr">
        <p class="mr-lead">부모님께 적합한 돌봄 서비스를 확인해 보세요.</p>
        ${r.apply ? `<div class="mr-apply"><b>📝 먼저 장기요양등급을 신청하세요</b><span>국민건강보험공단에 신청하면 방문조사 후 등급이 나와요(보통 30일 안).</span><a class="btn btn-primary" href="apply.html">신청 방법 보기</a></div>` : ""}
        <div class="mr-card">
          <dl class="mr-dl">
            <div><dt>추천 서비스</dt><dd class="mr-main">${ICON[r.main]} ${NAME[r.main]}</dd></div>
            <div><dt>희망 지역</dt><dd>${esc(areaText())}${c.wide ? ` <small class="muted">(${esc(ans.sgg)}에는 없어서 ${esc(ans.sido)} 전체)</small>` : ""}</dd></div>
            <div><dt>이용 조건에 맞는 시설</dt><dd><b class="mr-n">${c.fit.length.toLocaleString("ko-KR")}곳</b>${c.openN ? ` <span class="vbadge vb-open">빈자리 확인 ${c.openN}곳</span>` : ""}</dd></div>
            ${r.cost ? `<div><dt>예상 비용</dt><dd>${esc(r.cost.label)} <b>약 ${Math.round(r.cost.own / 10000).toLocaleString("ko-KR")}만 원</b><small class="muted"> + 식비 등 비급여 · <a href="cost.html?kind=${r.cost.kind}&grade=${ans.grade}">자세히 계산</a></small></dd></div>` : ""}
          </dl>
          <ul class="mr-why">${r.why.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>
          <div class="mr-btns">
            <button class="btn btn-primary btn-lg" type="button" id="mrCompare" ${top.length < 2 ? "disabled" : ""}>추천 시설 비교하기</button>
            <button class="btn btn-outline btn-lg" type="button" id="mrConsult">💬 상담 신청하기</button>
          </div>
          <p class="mr-small"><a href="${listUrl(r.main, c.wide)}">${esc(NAME[r.main])} ${c.fit.length.toLocaleString("ko-KR")}곳 모두 보기 ›</a></p>
        </div>
        ${r.notes.length ? `<div class="info-box"><strong>알아 두세요</strong><ul>${r.notes.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}
        <div id="mrConsultBox" hidden></div>
        <h2 class="section-title">추천 시설 후보</h2>
        <p class="muted small">빈자리가 확인된 곳 → 공단 평가 등급이 좋은 곳 순서예요. "마감"으로 확인된 곳은 뺐어요.</p>
        ${top.length ? `<div class="mr-list">${top.map((f) => `
          <a class="mr-fac" href="${SH.detailUrl(f)}">
            <b>${esc(f.name)}</b>
            <span class="muted small">${esc(f.district || f.region)}${f.grade ? ` · 평가 ${esc(f.grade)}등급` : ""}</span>
            ${window.Vacancy ? Vacancy.badge(c.vac.get(f.id), r.main) : ""}
          </a>`).join("")}</div>` : `<p class="muted">이 지역에서 찾지 못했어요. 지역을 넓혀 다시 찾아보세요.</p>`}
        ${altCounts.some(([, n]) => n) ? `<h2 class="section-title">이런 서비스도 함께 살펴보세요</h2>
          <div class="mr-alts">${altCounts.filter(([, n]) => n).map(([t, n]) => `<a class="mr-alt" href="${listUrl(t)}">${ICON[t]} <b>${NAME[t]}</b> <span class="muted">${n.toLocaleString("ko-KR")}곳 ›</span></a>`).join("")}</div>` : ""}
        <details class="mr-sum"><summary>내가 고른 답</summary><dl>${summary.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v || "-")}</dd></div>`).join("")}</dl></details>
        <p class="mr-again"><button class="btn btn-outline" type="button" id="mrRestart">처음부터 다시</button>
          <button class="btn btn-ghost" type="button" id="mrEdit">답 고치기</button></p>
        <p class="muted small">이 추천은 고른 답을 바탕으로 한 참고 정보예요. 실제 이용 가능 여부와 비용은 시설·공단에 확인하세요.</p>
      </div>`;

    $("#mrCompare").onclick = () => {
      SH.setCompareItems(r.main, top.slice(0, SH.COMPARE_MAX));
      location.href = `${listUrl(r.main, c.wide)}&compare=1`;
    };
    $("#mrConsult").onclick = () => consult(r);
    if (sessionStorage.getItem(AFTER_LOGIN)) { sessionStorage.removeItem(AFTER_LOGIN); consult(r); }
    $("#mrRestart").onclick = () => { for (const k of Object.keys(ans)) ans[k] = Array.isArray(ans[k]) ? [] : ""; step = 0; history.replaceState(null, "", location.pathname); ask(); };
    $("#mrEdit").onclick = () => { step = 0; ask(); };
    box.scrollIntoView({ block: "start" });
  }

  // ---------- 상담 신청: 시니어 케어 상담팀에게 문의로 보내요 (관리자가 답변) ----------
  async function consult(r) {
    const el = $("#mrConsultBox");
    el.hidden = false;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    const me = SH.authEnabled() ? await SH.currentUser() : null;
    if (!me) {
      Inquiry.loginBox(el, "<b>상담을 신청하려면 로그인해 주세요.</b> 로그인한 뒤 이 화면으로 돌아와요.");
      el.querySelectorAll("[data-oauth]").forEach((b) => b.addEventListener("click", () => sessionStorage.setItem(AFTER_LOGIN, "1"), { capture: true }));
      return;
    }
    const memo = `[맞춤 찾기 상담] 추천: ${NAME[r.main]}${r.apply ? " (등급 신청 먼저)" : ""}\n` +
      `지역 ${areaText()} · 등급 ${Q[1].opts.find((o) => o[0] === ans.grade)?.[1]} · 거동 ${Q[2].opts.find((o) => o[0] === ans.mob)?.[1]}\n` +
      `필요한 도움 ${ans.needs.map((v) => Q[3].opts.find((o) => o[0] === v)?.[1]).join(", ")} · 비용 ${Q[4].opts.find((o) => o[0] === ans.budget)?.[1]} · 시기 ${Q[5].opts.find((o) => o[0] === ans.when)?.[1]} · 생활 ${Q[6].opts.find((o) => o[0] === ans.life)?.[1]}`;
    el.innerHTML = `
      <form class="review-form inquiry-form mr-consult" id="mrForm">
        <h2 class="section-title">시니어 케어 상담 신청</h2>
        <p class="muted small">상담팀이 고르신 답을 보고 알맞은 시설과 이용 방법을 안내해 드려요. 답변은 마이페이지와 메일로 알려 드려요.</p>
        <label>작성자<input name="author" required maxlength="20" value="${esc(SH.userLabel(me).slice(0, 20))}" autocomplete="name" /></label>
        <label>연락처<input name="phone" required maxlength="20" inputmode="tel" autocomplete="tel" placeholder="예: 010-1234-5678" /></label>
        <label>이메일 <span class="muted small">(답변 알림, 선택)</span><input name="email" type="email" maxlength="200" value="${esc(me.email || "")}" /></label>
        <label>더 알려 주실 내용 <span class="muted small">(선택)</span><textarea name="body" rows="3" maxlength="1500" placeholder="예) 어머니가 치매 초기이고, 주말에도 돌봄이 필요해요"></textarea></label>
        <label class="check small"><input type="checkbox" name="agree" required /><span>작성자·연락처·이메일·상담 내용(고른 답 포함)이 <b>시니어 케어 상담팀</b>에 전달되는 것에 동의해요. (<a href="privacy.html" target="_blank">개인정보처리방침</a>)</span></label>
        <label class="check small"><input type="checkbox" name="agree2" required /><span>(민감정보) 상담을 위해 부모님의 <b>장기요양등급·거동 상태·필요한 돌봄</b> 같은 건강 관련 정보를 처리하는 것에 따로 동의해요. 동의하지 않으면 상담 신청을 할 수 없어요.</span></label>
        <p class="form-error" id="mrErr" hidden></p>
        <button class="btn btn-primary btn-lg" type="submit">상담 신청 보내기</button>
      </form>`;
    $("#mrForm").onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target, btn = f.querySelector("button[type=submit]");
      btn.disabled = true; btn.textContent = "보내는 중…"; $("#mrErr").hidden = true;
      try {
        await Inquiry.create({ id: Inquiry.CONSULT_ID, name: "시니어 케어 상담", type: r.main, region: ans.sido },
          { author: f.author.value.trim(), phone: f.phone.value.trim(), email: f.email.value.trim(), body: `${memo}${f.body.value.trim() ? `\n\n${f.body.value.trim()}` : ""}` });
        el.innerHTML = `<p class="save-ok">✅ 상담 신청을 보냈어요. 답변이 오면 <a href="mypage.html#inquiries">마이페이지</a>와 메일로 알려 드려요.</p>`;
      } catch (ex) {
        $("#mrErr").textContent = ex.message; $("#mrErr").hidden = false;
        btn.disabled = false; btn.textContent = "상담 신청 보내기";
      }
    };
  }

  if (done()) result(); else ask();
})();
