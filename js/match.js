// 부모님 맞춤 돌봄 찾기 (match.html): 질문 7개 → 규칙으로 "받을 수 있는 서비스" 카드(추천 표시, 등급상 안 되는 건 관련 있을 때만 흐리게 + 이유) → 카드를 누르면 그 서비스를 하는 지역 업체
// 답은 주소(?sido=&sgg=&grade=...)에 담겨서 새로 고침·공유해도 같은 결과가 나와요.
// 추천 규칙은 recommend() 한 곳에 모여 있어요. 나중에 상담 데이터가 쌓이면 이 부분을 바꾸면 돼요.
(async () => {
  const { $, esc, TYPES } = SH;
  SH.renderChrome("match");
  const box = $("#match");
  const R = window.LTC_RATES;
  const AFTER_LOGIN = "sh-match-consult"; // 로그인하고 돌아오면 상담 신청 칸을 다시 열어요

  const PAGE = { silver: "silvertown.html", homecare: "homecare.html", daycare: "daycare.html", nursing: "nursinghome.html", welfare: "welfare-search.html" };
  const NAME = { silver: "실버타운", homecare: "방문요양", daycare: "주야간보호", nursing: "요양원", bath: "방문목욕", nurse: "방문간호", short: "단기보호", welfare: "복지용구" };
  const ICON = { silver: "🏡", homecare: "🏠", daycare: "🚐", nursing: "🛏️", bath: "🛁", nurse: "🩺", short: "🛌", welfare: "🦯" };
  const GUIDE = { silver: "silvertown.html", homecare: "guide-homecare.html", daycare: "guide-daycare.html", nursing: "guide-nursing.html", bath: "guide-bath.html", nurse: "guide-nurse.html", short: "guide-short.html", welfare: "welfare.html" };
  const DESC = {
    silver: "식사·생활 서비스가 있는 노인 주거 시설이에요.",
    homecare: "요양보호사가 집으로 와서 식사·씻기·집안일을 도와요.",
    daycare: "낮 동안 센터에서 식사·돌봄·프로그램을 받고 집으로 돌아와요.",
    nursing: "시설에 입소해 24시간 돌봄을 받아요.",
    bath: "요양보호사 2명이 집으로 와서 목욕을 도와요.",
    nurse: "간호사 등이 집으로 와서 간호·건강관리를 해요.",
    short: "며칠 동안 기관에 머물며 돌봄을 받아요.",
    welfare: "지팡이·휠체어·침대 같은 용품을 15%만 내고 사거나 빌려요.",
  };
  // 방문목욕·방문간호·단기보호는 "서비스로 찾기"와 같은 방법으로: 그 서비스를 하는 기관(기관번호 11자리로 합침)
  const TAG = { bath: "방문목욕", nurse: "방문간호", short: "단기보호" };
  const PREF = { bath: ["bath", "homecare", "daycare", "short"], nurse: ["nurse", "homecare", "daycare", "short"], short: ["short", "daycare", "homecare", "bath", "nurse"] };
  const CAN_COMPARE = ["silver", "homecare", "daycare", "nursing"];
  // "어떤 도움이 필요하세요?" 답 → 함께 추천할 서비스
  const NEED_SVC = { bath: "bath", nurse: "nurse", short: "short", equip: "welfare" };

  // ---------- 질문 ----------
  const Q = [
    { key: "area", title: "부모님이 지내실 지역은 어디인가요?", sub: "시·군·구까지 고르면 더 가까운 곳을 찾아 드려요." },
    { key: "grade", title: "장기요양등급이 있으신가요?", sub: "모르시면 '아직 없음'을 골라 주세요.", opts: [
      ["1", "1등급"], ["2", "2등급"], ["3", "3등급"], ["4", "4등급"], ["5", "5등급"], ["cog", "인지지원등급"], ["none", "아직 없음·신청 중"]] },
    { key: "mob", title: "평소에 어떻게 움직이세요?", opts: [
      ["walk", "혼자 걸어요", "독립 보행"], ["aid", "지팡이·보행기가 필요해요", "보행 보조"], ["wheel", "휠체어를 타요", ""], ["bed", "대부분 누워 지내요", "와상"]] },
    { key: "needs", title: "어떤 도움이 필요하세요?", sub: "해당하는 것을 모두 골라 주세요.", multi: true, opts: [
      ["meal", "식사", "차리기·먹기"], ["move", "이동", "걷기·옮겨 앉기"], ["cog", "인지활동", "기억력·치매 돌봄"], ["daily", "일상생활", "씻기·옷 입기·화장실"],
      ["bath", "목욕", "집에서 목욕시켜 드리기 힘들어요"], ["nurse", "간호", "상처 소독·약·건강 관리"], ["short", "며칠 맡기기", "가족이 잠시 돌보기 어려워요"], ["equip", "용품", "휠체어·침대·보행기 등"],
      ["few", "아직 혼자 잘 지내요", ""]] },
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
      if (a.life === "facility") alts.push("nursing");
      if (a.life === "home") alts.push("homecare");
    } else {
      const high = g === "1" || g === "2";
      if (a.life === "facility") {
        main = "nursing";
        why.push("시설 입소를 원하셔서 24시간 돌봄을 받는 요양원을 추천해요.");
        if (!high) alts.push("daycare", "homecare");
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
        if (heavy) { main = "nursing"; why.push("돌봄이 많이 필요하신 상태라 24시간 돌봄을 받는 요양원을 추천해요."); alts.push("homecare"); }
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

  // ---------- 받을 수 있는 서비스 목록 ----------
  // 등급 때문에 이용할 수 없으면 이유(문자열), 이용할 수 있으면 "" (서비스별 이용 등급: 장기요양급여 제공기준 고시 제2조)
  function blockReason(t, g) {
    if (g !== "cog") return "";
    if (t === "nursing") return "요양원은 1·2등급부터 들어갈 수 있어요. 3~5등급은 등급판정위원회에서 시설 돌봄이 필요하다고 인정받아야 하고, 인지지원등급은 입소할 수 없어요.";
    if (t === "homecare") return "방문요양은 1~5등급부터 이용할 수 있어요(5등급은 치매 어르신의 인지활동형). 인지지원등급은 가족휴가제 종일 방문요양(1년 12일 안)만 이용할 수 있어요.";
    if (t === "bath" || t === "nurse") return `${NAME[t]}${t === "nurse" ? "는" : "은"} 장기요양 1~5등급부터 이용할 수 있어요.`;
    return "";
  }
  // 이용할 수 있지만 알아 둘 점
  function cardNote(t, g) {
    if (t === "nursing" && /^[3-5]$/.test(g)) return "3~5등급은 등급판정위원회에서 시설 돌봄이 필요하다고 인정받아야 들어갈 수 있어요.";
    if (t === "homecare" && g === "5") return "5등급은 치매가 있는 어르신의 인지활동형 방문요양 위주로 이용해요.";
    if (t === "short" && g === "cog") return "인지지원등급은 가족휴가제(1년 12일 안)로 이용할 수 있어요.";
    if (t === "nurse") return "의사의 방문간호지시서가 필요해요.";
    if (g === "none" && t !== "silver") return "장기요양등급을 받은 뒤 이용할 수 있어요.";
    return "";
  }
  // 받을 수 있는 서비스 모두: 추천 → 필요하다고 고른 것 → 함께 추천 → 나머지 (등급상 안 되는 것은 block)
  const ORDER = ["homecare", "daycare", "bath", "nurse", "short", "nursing", "welfare"];
  function serviceList(r, a) {
    const list = [];
    const add = (t, why) => { if (!list.some((x) => x.t === t)) list.push({ t, why }); };
    add(r.main, r.why[r.why.length - 1]);
    const needWhy = {
      bath: "목욕이 힘드시다고 하셔서, 요양보호사 2명이 집으로 와서 목욕을 돕는 방문목욕도 추천해요.",
      nurse: "간호가 필요하시다고 하셔서, 간호사 등이 집으로 오는 방문간호도 추천해요.",
      short: "며칠 맡길 곳이 필요하시다고 하셔서, 기관에 머무는 단기보호도 추천해요.",
      equip: "필요한 용품은 복지용구로 1년 160만 원 한도 안에서 15%만 내고 사거나 빌릴 수 있어요.",
    };
    const picked = new Set(a.needs.map((n) => NEED_SVC[n]).filter(Boolean));
    for (const n of a.needs) if (NEED_SVC[n]) add(NEED_SVC[n], needWhy[n]);
    for (const t of r.alts) add(t, DESC[t]);
    if (["aid", "wheel", "bed"].includes(a.mob) && r.main !== "silver") add("welfare", "지팡이·보행기·휠체어·침대 같은 용품은 복지용구로 15%만 내고 사거나 빌릴 수 있어요.");
    if (r.main !== "silver") for (const t of ORDER) add(t, DESC[t]); // 장기요양 서비스는 모두 보여 줘요
    return list.map((x) => ({ ...x, picked: picked.has(x.t), block: blockReason(x.t, a.grade), note: cardNote(x.t, a.grade) }));
  }
  // 카드의 "○원부터 (본인부담 약 ○원)"
  function fromText(t) {
    const F = R?.serviceFrom, g = ans.grade;
    const part = (n, rate) => Math.floor((n * rate) / 10) * 10;
    if (t === "welfare") return "1년 160만 원 한도 · 본인부담 15%";
    if (t === "silver") return "보증금·생활비 모두 본인 부담";
    let unit, won, rate = 0.15;
    if (t === "nursing") {
      if (!R) return "";
      unit = "하루"; rate = 0.2;
      won = /^[1-5]$/.test(g) ? R.nursingDay[g] : Math.min(...Object.values(R.nursingDay));
    } else {
      const f = F?.[t];
      if (!f) return "";
      unit = f.unit;
      won = typeof f.won === "number" ? f.won : (f.won[g] ?? Math.min(...Object.values(f.won)));
    }
    return `${unit} ${won.toLocaleString("ko-KR")}원부터 <span class="muted">(본인부담 약 ${part(won, rate).toLocaleString("ko-KR")}원)</span>`;
  }

  // ---------- 결과 ----------
  async function itemsFor(t) {
    if (!TAG[t]) return SH.facilitiesFor(t, ans.sido);
    const lists = await Promise.all(["homecare", "daycare", "bath", "nurse", "short"].map((k) => SH.facilitiesFor(k, ans.sido)));
    const map = new Map();
    for (const f of lists.flat()) {
      if (f.type !== t && !(f.tags || []).includes(TAG[t])) continue;
      const code = f.id.slice(0, 11), cur = map.get(code);
      if (!cur || PREF[t].indexOf(f.type) < PREF[t].indexOf(cur.type)) map.set(code, f);
    }
    return [...map.values()];
  }

  const vacCache = {};
  const vacFor = (type) => {
    if (!window.Vacancy || !Vacancy.KIND[type]) return Promise.resolve(new Map());
    return (vacCache[type] ||= Vacancy.load(type).catch(() => new Map()));
  };

  // 그 서비스의 평가 등급 (방문목욕·방문간호·단기보호는 방문요양센터 등이 같이 하는 경우가 많아 서비스별 등급을 봐요)
  const gradeFor = (f, t) => (TAG[t] ? SH.serviceGrade(f, TAG[t]) : f.grade);
  const candCache = {};
  function candidates(type) { return (candCache[type] ||= findCandidates(type)); }
  async function findCandidates(type) {
    let list = await itemsFor(type);
    let wide = false;
    if (ans.sgg) {
      const near = list.filter((f) => f.district === ans.sgg);
      if (near.length) list = near; else wide = true;
    }
    const kinds = [...new Set(list.map((f) => f.type))];
    const vac = new Map((await Promise.all(kinds.map(vacFor))).flatMap((m) => [...m]));
    const full = (f) => { const v = vac.get(f.id); return v && Vacancy.freshness(v) === "ok" && v.status === "full"; };
    const open = (f) => (window.Vacancy ? Vacancy.isOpen(vac.get(f.id)) : false);
    const fit = list.filter((f) => !full(f));
    fit.sort((x, y) => (open(y) - open(x)) || (SH.letterRank(gradeFor(x, type)) - SH.letterRank(gradeFor(y, type))) || ((y.plans ? 1 : 0) - (x.plans ? 1 : 0)) || x.name.localeCompare(y.name, "ko"));
    return { all: list.length, fit, openN: fit.filter(open).length, vac, wide };
  }

  const areaText = () => `${ans.sido}${ans.sgg ? ` ${ans.sgg}` : ""}`;
  function listUrl(type, wide) {
    if (TAG[type]) return `service.html?svc=${type}&sido=${encodeURIComponent(ans.sido)}${ans.sgg && !wide ? `&sgg=${encodeURIComponent(ans.sgg)}` : ""}`;
    return `${PAGE[type]}?area=${encodeURIComponent(ans.sgg && !wide ? `${ans.sido} ${ans.sgg}` : ans.sido)}`;
  }
  function costText(t, r) {
    const g = ans.grade;
    if (!R || !(/^[1-5]$/.test(g) || g === "cog")) return "";
    if (t === "nursing" && /^[1-5]$/.test(g)) return `급여 본인부담(30일, 일반 20%) <b>약 ${Math.round(R.nursingDay[g] * 30 * R.copay.normal.facility / 10000).toLocaleString("ko-KR")}만 원</b> + 식비 등 비급여 · <a href="cost.html?kind=facility&grade=${g}">자세히 계산</a>`;
    if (["homecare", "daycare", "bath", "nurse", "short"].includes(t)) return `재가 서비스를 합쳐 한 달 한도액 ${R.homeLimit[g].toLocaleString("ko-KR")}원 안에서 15%를 내요 (한도를 다 쓰면 <b>약 ${Math.round(R.homeLimit[g] * R.copay.normal.home / 10000).toLocaleString("ko-KR")}만 원</b>) · <a href="cost.html?kind=home&grade=${g}">자세히 계산</a>`;
    if (t === "welfare") return `1년 160만 원 한도, 일반 본인부담 15% (한도를 다 쓰면 <b>24만 원</b>)`;
    return "";
  }

  async function result() {
    box.innerHTML = `<p class="muted">부모님께 맞는 서비스를 찾는 중…</p>`;
    const r = recommend(ans);
    const svcs = serviceList(r, ans);
    const ok = svcs.filter((x) => !x.block), blocked = svcs.filter((x) => x.block);
    const counts = Object.fromEntries(await Promise.all(ok.map(async (x) => [x.t, (await candidates(x.t)).fit.length])));
    let pick = ok.some((x) => x.t === p.get("pick")) ? p.get("pick") : ok[0]?.t;
    const summary = [
      ["지역", areaText()], ["등급", Q[1].opts.find((o) => o[0] === ans.grade)?.[1]], ["거동", Q[2].opts.find((o) => o[0] === ans.mob)?.[1]],
      ["필요한 도움", ans.needs.map((v) => Q[3].opts.find((o) => o[0] === v)?.[1]).join(", ")],
      ["비용", Q[4].opts.find((o) => o[0] === ans.budget)?.[1]], ["시기", Q[5].opts.find((o) => o[0] === ans.when)?.[1]], ["생활", Q[6].opts.find((o) => o[0] === ans.life)?.[1]],
    ];
    box.innerHTML = `
      <div class="mr">
        <p class="mr-lead">부모님이 받을 수 있는 서비스예요.</p>
        ${r.apply ? `<div class="mr-apply"><b>📝 먼저 장기요양등급을 신청하세요</b><span>국민건강보험공단에 신청하면 방문조사 후 등급이 나와요(보통 30일 안).</span><a class="btn btn-primary" href="apply.html">신청 방법 보기</a></div>` : ""}
        <p class="muted small">서비스를 누르면 ${esc(areaText())}에서 그 서비스를 하는 곳이 아래에 나와요. 추천 서비스는 미리 열어 뒀어요.</p>
        <div class="mr-svcs" role="tablist">${ok.map((x) => `
          <button type="button" class="mr-svc" role="tab" data-t="${x.t}" aria-selected="${x.t === pick}">
            <span class="mr-svc-head"><span class="mr-svc-icon" aria-hidden="true">${ICON[x.t]}</span><b>${NAME[x.t]}</b>${x.t === r.main ? `<span class="mr-best">추천</span>` : ""}</span>
            ${x.picked ? `<span class="mr-picked">✔ 필요하다고 고르셨어요</span>` : ""}
            <span class="mr-svc-why">${esc(x.why)}</span>
            ${fromText(x.t) ? `<span class="mr-svc-cost">${fromText(x.t)}</span>` : ""}
            <span class="mr-svc-n">하는 곳 ${(counts[x.t] || 0).toLocaleString("ko-KR")}곳 보기 ›</span>
          </button>`).join("")}</div>
        <div id="mrPanel" class="mr-card" role="tabpanel"></div>
        ${blocked.length ? `<h2 class="section-title">지금 등급으로는 이용할 수 없어요</h2>
          <div class="mr-svcs">${blocked.map((x) => `
            <div class="mr-svc mr-svc-off">
              <span class="mr-svc-head"><span class="mr-svc-icon" aria-hidden="true">${ICON[x.t]}</span><b>${NAME[x.t]}</b><span class="mr-no">이용 불가</span></span>
              <span class="mr-svc-why">${esc(x.block)}</span>
              <span class="mr-svc-links"><a href="${GUIDE[x.t]}">자세히 알아보기 ›</a> <a href="apply.html">등급 신청·변경 안내 ›</a></span>
              <span class="muted small">어르신 상태가 나빠지셨다면 등급을 다시 받을(변경 신청) 수 있어요.</span>
            </div>`).join("")}</div>` : ""}
        ${r.notes.length ? `<div class="info-box"><strong>알아 두세요</strong><ul>${r.notes.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}
        <p class="muted small">여러 서비스를 함께 하는 곳을 찾으려면 <a href="service.html?sido=${encodeURIComponent(ans.sido)}${ans.sgg ? `&sgg=${encodeURIComponent(ans.sgg)}` : ""}">서비스로 찾기 ›</a></p>
        <div id="mrConsultBox" hidden></div>
        <details class="mr-sum"><summary>내가 고른 답</summary><dl>${summary.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v || "-")}</dd></div>`).join("")}</dl></details>
        <p class="mr-again"><button class="btn btn-outline" type="button" id="mrRestart">처음부터 다시</button>
          <button class="btn btn-ghost" type="button" id="mrEdit">답 고치기</button></p>
        <p class="muted small">이 추천은 고른 답을 바탕으로 한 참고 정보예요. 실제 이용 가능 여부와 비용은 시설·공단에 확인하세요.</p>
      </div>`;

    async function showPanel(t) {
      pick = t;
      box.querySelectorAll(".mr-svc[data-t]").forEach((b) => b.setAttribute("aria-selected", b.dataset.t === t));
      const q = new URLSearchParams(location.search); q.set("pick", t); history.replaceState(null, "", `${location.pathname}?${q}`);
      const x = ok.find((s) => s.t === t);
      const panel = $("#mrPanel");
      // 휴대폰: 고른 서비스 카드 바로 아래에 목록을 열어요 (컴퓨터는 카드 묶음 아래)
      const sel = box.querySelector(`.mr-svc[data-t="${t}"]`);
      if (matchMedia("(max-width: 600px)").matches && sel) sel.after(panel);
      else box.querySelector(".mr-svcs[role=tablist]").after(panel);
      panel.innerHTML = `<p class="muted">찾는 중…</p>`;
      const c = await candidates(t);
      if (pick !== t) return;
      const top = c.fit.slice(0, 6);
      const cost = costText(t, r);
      const hasVac = Boolean(window.Vacancy && Vacancy.KIND[t]);
      panel.innerHTML = `
        <h2 class="mr-panel-title">${ICON[t]} ${NAME[t]}${t === "silver" ? "" : " 하는 곳"} <a class="guide-link" href="${GUIDE[t]}">${t === "silver" ? "실버타운 보기" : "자세히 알아보기"} ›</a></h2>
        <dl class="mr-dl">
          <div><dt>지역</dt><dd>${esc(areaText())}${c.wide ? ` <small class="muted">(${esc(ans.sgg)}에는 없어서 ${esc(ans.sido)} 전체)</small>` : ""}</dd></div>
          <div><dt>이용할 수 있는 곳</dt><dd><b class="mr-n">${c.fit.length.toLocaleString("ko-KR")}곳</b>${hasVac && c.openN ? ` <span class="vbadge vb-open">빈자리 확인 ${c.openN}곳</span>` : ""}</dd></div>
          ${cost ? `<div><dt>예상 비용</dt><dd>${cost}</dd></div>` : ""}
        </dl>
        ${x.note ? `<p class="mr-note">ℹ️ ${esc(x.note)}</p>` : ""}
        ${t === r.main && r.why.length > 1 ? `<ul class="mr-why">${r.why.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}
        <p class="muted small">${hasVac ? `빈자리가 확인된 곳 → 공단 평가 등급이 좋은 곳 순서예요. "마감"으로 확인된 곳은 뺐어요.` : "공단 평가 등급이 좋은 곳 순서예요."}</p>
        ${top.length ? `<div class="mr-list">${top.map((f) => `
          <a class="mr-fac" href="${SH.detailUrl(f)}">
            <b>${esc(f.name)}</b>
            <span class="muted small">${esc(f.district || f.region)}${gradeFor(f, t) ? ` · ${TAG[t] ? `${esc(TAG[t])} ` : ""}평가 ${esc(gradeFor(f, t))}등급` : ""}</span>
            ${hasVac && f.type === t ? Vacancy.badge(c.vac.get(f.id), f.type) : ""}
          </a>`).join("")}</div>` : `<p class="muted">이 지역에서 찾지 못했어요. 지역을 넓혀 다시 찾아보세요.</p>`}
        <div class="mr-btns">
          ${CAN_COMPARE.includes(t) ? `<button class="btn btn-primary btn-lg" type="button" id="mrCompare" ${top.length < 2 ? "disabled" : ""}>이 곳들 비교하기</button>` : `<a class="btn btn-primary btn-lg" href="${listUrl(t, c.wide)}">${c.fit.length.toLocaleString("ko-KR")}곳 모두 보기</a>`}
          <button class="btn btn-outline btn-lg" type="button" id="mrConsult">💬 상담 신청하기</button>
        </div>
        ${CAN_COMPARE.includes(t) ? `<p class="mr-small"><a href="${listUrl(t, c.wide)}">${esc(NAME[t])} ${c.fit.length.toLocaleString("ko-KR")}곳 모두 보기 ›</a></p>` : ""}`;
      $("#mrCompare")?.addEventListener("click", () => {
        SH.setCompareItems(t, top.slice(0, SH.COMPARE_MAX));
        location.href = `${listUrl(t, c.wide)}&compare=1`;
      });
      $("#mrConsult").onclick = () => consult(r, svcs);
    }
    box.querySelectorAll(".mr-svc[data-t]").forEach((b) => { b.onclick = async () => { await showPanel(b.dataset.t); (matchMedia("(max-width: 600px)").matches ? b : $("#mrPanel")).scrollIntoView({ behavior: "smooth", block: "start" }); }; });
    if (pick) await showPanel(pick);
    else $("#mrPanel").innerHTML = `<p class="muted">이 지역에서 이용할 수 있는 서비스를 찾지 못했어요.</p>`;
    if (sessionStorage.getItem(AFTER_LOGIN)) { sessionStorage.removeItem(AFTER_LOGIN); consult(r, svcs); }
    $("#mrRestart").onclick = () => { for (const k of Object.keys(ans)) ans[k] = Array.isArray(ans[k]) ? [] : ""; step = 0; history.replaceState(null, "", location.pathname); ask(); };
    $("#mrEdit").onclick = () => { step = 0; ask(); };
    box.scrollIntoView({ block: "start" });
  }

  // ---------- 상담 신청: 모쉼 상담팀에게 문의로 보내요 (관리자가 답변) ----------
  async function consult(r, svcs = []) {
    const el = $("#mrConsultBox");
    el.hidden = false;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    const me = SH.authEnabled() ? await SH.currentUser() : null;
    if (!me) {
      Inquiry.loginBox(el, "<b>상담을 신청하려면 로그인해 주세요.</b> 로그인한 뒤 이 화면으로 돌아와요.");
      el.querySelectorAll("[data-oauth]").forEach((b) => b.addEventListener("click", () => sessionStorage.setItem(AFTER_LOGIN, "1"), { capture: true }));
      return;
    }
    const memo = `[맞춤 찾기 상담] 추천: ${NAME[r.main]}${r.apply ? " (등급 신청 먼저)" : ""}${svcs.length > 1 ? ` · 함께 본 서비스: ${svcs.filter((x) => x.t !== r.main).map((x) => NAME[x.t] + (x.block ? "(이용 불가)" : "")).join(", ")}` : ""}\n` +
      `지역 ${areaText()} · 등급 ${Q[1].opts.find((o) => o[0] === ans.grade)?.[1]} · 거동 ${Q[2].opts.find((o) => o[0] === ans.mob)?.[1]}\n` +
      `필요한 도움 ${ans.needs.map((v) => Q[3].opts.find((o) => o[0] === v)?.[1]).join(", ")} · 비용 ${Q[4].opts.find((o) => o[0] === ans.budget)?.[1]} · 시기 ${Q[5].opts.find((o) => o[0] === ans.when)?.[1]} · 생활 ${Q[6].opts.find((o) => o[0] === ans.life)?.[1]}`;
    el.innerHTML = `
      <form class="review-form inquiry-form mr-consult" id="mrForm">
        <h2 class="section-title">모쉼 상담 신청</h2>
        <p class="muted small">상담팀이 고르신 답을 보고 알맞은 시설과 이용 방법을 안내해 드려요. 답변은 마이페이지와 메일로 알려 드려요.</p>
        <label>작성자<input name="author" required maxlength="20" value="${esc(SH.userLabel(me).slice(0, 20))}" autocomplete="name" /></label>
        <label>연락처<input name="phone" required maxlength="20" inputmode="tel" autocomplete="tel" placeholder="예: 010-1234-5678" /></label>
        <label>이메일 <span class="muted small">(답변 알림, 선택)</span><input name="email" type="email" maxlength="200" value="${esc(me.email || "")}" /></label>
        <label>더 알려 주실 내용 <span class="muted small">(선택)</span><textarea name="body" rows="3" maxlength="1500" placeholder="예) 어머니가 치매 초기이고, 주말에도 돌봄이 필요해요"></textarea></label>
        <label class="check small"><input type="checkbox" name="agree" required /><span>작성자·연락처·이메일·상담 내용(고른 답 포함)이 <b>모쉼 상담팀</b>에 전달되는 것에 동의해요. (<a href="privacy.html" target="_blank">개인정보처리방침</a>)</span></label>
        <label class="check small"><input type="checkbox" name="agree2" required /><span>(민감정보) 상담을 위해 부모님의 <b>장기요양등급·거동 상태·필요한 돌봄</b> 같은 건강 관련 정보를 처리하는 것에 따로 동의해요. 동의하지 않으면 상담 신청을 할 수 없어요.</span></label>
        <p class="form-error" id="mrErr" hidden></p>
        <button class="btn btn-primary btn-lg" type="submit">상담 신청 보내기</button>
      </form>`;
    $("#mrForm").onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target, btn = f.querySelector("button[type=submit]");
      btn.disabled = true; btn.textContent = "보내는 중…"; $("#mrErr").hidden = true;
      try {
        await Inquiry.create({ id: Inquiry.CONSULT_ID, name: "모쉼 상담", type: r.main, region: ans.sido },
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
