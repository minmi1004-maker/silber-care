// 동행 신청 (companion-apply.html): 서비스 4개 중 고르기 → 그 서비스에 맞는 신청서 → 모쉼 상담팀에게 문의로 보내요.
// SQL 변경 없음: 기존 inquiry_create 사용, facility_id = "companion-{종류}" (Inquiry.isTeam 이 상담팀 문의로 봐요).
// 관리자는 /admin [문의] 탭에서 비용·일정을 답변하고, 보호자는 마이페이지 [내 문의]에서 봐요.
(async () => {
  const { $, esc } = SH;
  const { picks, picked } = Care;
  SH.renderChrome();

  const KINDS = {
    hospital: { name: "병원동행", icon: "🏥", desc: "집 → 병원 → 집, 접수·진료 같이 듣기·약 받기·결과 전달까지", guide: "companion-hospital.html" },
    personal: { name: "개인동행", icon: "🧾", desc: "관공서·은행·장보기·외출을 이동부터 함께", guide: "companion-personal.html" },
    regular: { name: "정기동행", icon: "📅", desc: "매일·매주·매월 정해진 날 돌봄·신체·가사·정서지원", guide: "companion-regular.html" },
    travel: { name: "여행동행", icon: "🧳", desc: "출발부터 이동·관광·식사·숙소까지 모든 일정", guide: "companion-travel.html" },
  };
  const MOB = [["walk", "혼자 걸어요"], ["cane", "지팡이·보행기"], ["help", "부축이 필요해요"], ["wheel", "휠체어"]];
  const MEM = [["ok", "괜찮아요"], ["some", "가끔 깜빡해요"], ["dementia", "치매 진단"]];
  const AGE = ["60대", "70대", "80대", "90대 이상"];
  const GRADE = [["none", "없음"], ["1", "1등급"], ["2", "2등급"], ["3", "3등급"], ["4", "4등급"], ["5", "5등급"], ["cog", "인지지원"], ["?", "모름"]];
  const MOVE = [["taxi", "택시"], ["public", "대중교통"], ["family", "가족 차량"], ["calltaxi", "장애인 콜택시"], ["none", "없음 (이동이 필요 없어요)"], ["undecided", "상담 후 정할게요"]];
  const PREF = [["any", "상관없어요"], ["f", "여성"], ["m", "남성"]];
  const label = (list, v) => (list.find((o) => (Array.isArray(o) ? o[0] : o) === v) || [v, v])[1] ?? v;
  const labels = (list, vs) => vs.map((v) => label(list, v)).join(", ");

  // 서비스별 칸 ---------------------------------------------------------
  const H_TASKS = [["reception", "접수·수납"], ["consult", "진료 같이 듣기"], ["test", "검사실 이동"], ["pharmacy", "약 받기"], ["next", "다음 진료 예약"]];
  const H_REPORT = [["sms", "문자"], ["call", "전화"], ["kakao", "카카오톡"]];
  const P_TASKS = [["office", "관공서(주민센터 등)"], ["bank", "은행"], ["shop", "장보기·시장"], ["beauty", "미용실"], ["visit", "가족·지인 방문"], ["religion", "종교 시설"], ["walk", "산책·나들이"], ["etc", "기타"]];
  const P_HOURS = ["2시간 이내", "2~4시간", "4~6시간", "6시간 넘게"];
  const R_CYCLE = [["daily", "매일"], ["weekly", "매주"], ["monthly", "매월"]];
  const DAYS = ["월", "화", "수", "목", "금", "토", "일"];
  const R_HOURS = ["1시간", "2시간", "3시간", "4시간", "4시간 넘게"];
  const R_PERIOD = ["1개월", "3개월", "6개월", "계속", "아직 모름"];
  const R_HELP = [["care", "돌봄 (안부·식사·약 챙기기)"], ["body", "신체지원 (부축·식사 돕기·산책)"], ["house", "가사지원 (청소·설거지·빨래)"], ["mind", "정서지원 (말벗·취미)"]];
  const T_SCOPE = [["domestic", "국내"], ["abroad", "해외"]];
  const T_STAY = [["day", "당일"], ["night", "숙박"]];
  const T_MOVE = [["train", "기차"], ["bus", "고속·시외버스"], ["plane", "비행기"], ["ship", "배"], ["car", "가족 차량·렌터카"], ["undecided", "상담 후 정할게요"]];
  const T_HELP = [["move", "이동·짐 들기"], ["tour", "관광 함께"], ["meal", "식사 돕기"], ["room", "숙소 돌봄 (씻기·잠자리)"]];

  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); // 한국 날짜
  const sidoSel = (name, ph = "시·도") => `<select name="${name}" required><option value="">${ph}</option>${Care.REGIONS.map((r) => `<option>${r}</option>`).join("")}</select>`;

  // 시간 고르기: 시(5시~22시) + 분(10분 단위). 고른 값은 숨은 칸(name)에 "09:30" 모양으로 담아요
  const HOURS = Array.from({ length: 18 }, (_, i) => i + 5);
  const hourName = (h) => (h < 12 ? `오전 ${h}시` : `오후 ${h === 12 ? 12 : h - 12}시`);
  const timeSel = (name) => `<span class="time-pick" data-time="${name}"><input type="hidden" name="${name}" />
    <select data-part="h" aria-label="시"><option value="">시</option>${HOURS.map((h) => `<option value="${String(h).padStart(2, "0")}">${hourName(h)}</option>`).join("")}</select>
    <select data-part="m" aria-label="분">${["00", "10", "20", "30", "40", "50"].map((m) => `<option value="${m}">${m}분</option>`).join("")}</select></span>`;
  const syncTimes = (f) => f.querySelectorAll(".time-pick").forEach((w) => {
    const h = w.querySelector("[data-part=h]").value, m = w.querySelector("[data-part=m]").value;
    w.querySelector("input").value = h ? `${h}:${m}` : "";
  });

  const FORMS = {
    hospital: () => `
      <fieldset><legend>1. 언제, 어느 병원에 가세요?</legend>
        <div class="date-pair">
          <label>병원 가는 날<input type="date" name="date" required min="${today}" /></label>
          <label>집에서 출발할 시간${timeSel("start")}</label>
        </div>
        <label>진료 예약 시간 <span class="muted small">(알면)</span>${timeSel("appt")}</label>
        <div class="admin-search">${sidoSel("sido", "집 시·도")}<input name="sgg" maxlength="30" required placeholder="집 시·군·구 (예: 강남구)" /></div>
        <label>병원 이름<input name="hospital" required maxlength="60" placeholder="예: ○○대학교병원" /></label>
        <label>진료과 <span class="muted small">(선택)</span><input name="dept" maxlength="30" placeholder="예: 정형외과" /></label>
        <p class="pick-label">병원 안에서 필요한 일 <span class="muted small">(필요 없는 것은 빼 주세요)</span></p>${picks("tasks", H_TASKS, H_TASKS.map((x) => x[0]))}
        <p class="pick-label">진료 결과 전달 방식</p>${picks("report", H_REPORT, ["sms"], "radio")}
        <label>의사에게 여쭤 볼 것 <span class="muted small">(선택)</span><textarea name="ask" rows="2" maxlength="300" placeholder="예) 약을 바꾼 뒤 어지럽다고 하세요. 계속 먹어도 되는지 물어봐 주세요"></textarea></label>
      </fieldset>`,
    personal: () => `
      <fieldset><legend>1. 어떤 볼일이 있으세요?</legend>
        <p class="pick-label">할 일 <span class="muted small">(여러 개 고를 수 있어요)</span></p>${picks("tasks", P_TASKS)}
        <div class="date-pair">
          <label>날짜<input type="date" name="date" required min="${today}" /></label>
          <label>시작 시간${timeSel("start")}</label>
        </div>
        <p class="pick-label">예상 시간</p>${picks("hours", P_HOURS, ["2~4시간"], "radio")}
        <div class="admin-search">${sidoSel("sido", "출발 시·도")}<input name="sgg" maxlength="30" required placeholder="출발 시·군·구 (예: 수원시)" /></div>
        <label>가실 곳 <span class="muted small">(선택)</span><input name="dest" maxlength="80" placeholder="예: ○○동 주민센터, △△시장" /></label>
      </fieldset>`,
    regular: () => `
      <fieldset><legend>1. 얼마나 자주 필요하세요?</legend>
        <p class="pick-label">주기</p>${picks("cycle", R_CYCLE, ["weekly"], "radio")}
        <div id="dayRow"><p class="pick-label">요일 <span class="muted small">(여러 개 고를 수 있어요)</span></p>${picks("days", DAYS)}</div>
        <label id="monthRow" hidden>매월 언제? <input name="monthly" maxlength="40" placeholder="예: 매월 첫째 주 화요일, 매월 15일" /></label>
        <div class="date-pair">
          <label>시작 시간${timeSel("start")}</label>
          <label>시작일<input type="date" name="date" required min="${today}" /></label>
        </div>
        <p class="pick-label">한 번에</p>${picks("hours", R_HOURS, ["2시간"], "radio")}
        <p class="pick-label">기간</p>${picks("period", R_PERIOD, ["1개월"], "radio")}
        <p class="pick-label">필요한 도움 <span class="muted small">(여러 개 고를 수 있어요)</span></p>${picks("help", R_HELP)}
        <div class="admin-search">${sidoSel("sido", "어르신 댁 시·도")}<input name="sgg" maxlength="30" required placeholder="시·군·구 (예: 해운대구)" /></div>
      </fieldset>`,
    travel: () => `
      <fieldset><legend>1. 어떤 여행인가요?</legend>
        <p class="pick-label">여행 지역</p>${picks("scope", T_SCOPE, ["domestic"], "radio")}
        <p class="pick-label">일정</p>${picks("stay", T_STAY, ["night"], "radio")}
        <div class="date-pair">
          <label>출발일<input type="date" name="date" required min="${today}" /></label>
          <label id="endRow">돌아오는 날<input type="date" name="end" min="${today}" /></label>
        </div>
        <div class="admin-search">${sidoSel("sido", "출발 시·도")}<input name="sgg" maxlength="30" required placeholder="출발 시·군·구" /></div>
        <label>여행지<input name="dest" required maxlength="60" placeholder="예: 제주, 경주, 일본 후쿠오카" /></label>
        <p class="pick-label">이동 수단 <span class="muted small">(여러 개)</span></p>${picks("tmove", T_MOVE)}
        <p class="pick-label">함께할 일 <span class="muted small">(여러 개)</span></p>${picks("help", T_HELP, T_HELP.map((x) => x[0]))}
        <label>함께 가는 사람 <span class="muted small">(어르신 포함, 동행인 빼고)</span><input name="people" type="number" inputmode="numeric" min="1" max="20" value="1" required /></label>
        <label>대략적인 일정 <span class="muted small">(선택)</span><textarea name="plan" rows="3" maxlength="500" placeholder="예) 첫날 오전 KTX로 출발, 오후 바닷가 산책 / 둘째 날 시장 구경 후 귀가"></textarea></label>
      </fieldset>`,
  };

  // 공통 칸 -------------------------------------------------------------
  const common = (me, kind) => `
      <fieldset><legend>2. 어르신 상태</legend>
        <p class="pick-label">나이</p>${picks("age", AGE, ["80대"], "radio")}
        <p class="pick-label">성별</p>${picks("gender", [["여", "여성"], ["남", "남성"]], [], "radio")}
        <p class="pick-label">거동</p>${picks("mob", MOB, ["walk"], "radio")}
        <p class="pick-label">기억력</p>${picks("mem", MEM, ["ok"], "radio")}
        <p class="pick-label">장기요양등급</p>${picks("grade", GRADE, ["none"], "radio")}
        <p class="muted small" id="gradeTip" hidden>💡 장기요양 1~5등급이면 <a href="guide-homecare.html" target="_blank">방문요양</a>으로 ${kind === "hospital" ? "병원 동행" : "비슷한 돌봄"}을 받을 수도 있어요 (비용의 15%만 부담, 일반 기준).</p>
        <label>주의할 점 <span class="muted small">(선택)</span><textarea name="note" rows="2" maxlength="300" placeholder="예) 오래 서 있으면 힘들어하세요, 당뇨가 있어요"></textarea></label>
      </fieldset>
      <fieldset><legend>3. 이동·동행인</legend>
        ${kind === "travel" ? "" : `<p class="pick-label">이동 수단</p>${picks("move", MOVE, ["taxi"], "radio")}
        <p class="muted small">동행인이 직접 운전해 모셔다드리지는 않아요. 함께 타고 가며 도와 드려요. 교통비는 이용자가 내요.</p>`}
        <p class="pick-label">동행인 성별</p>${picks("pref", PREF, ["any"], "radio")}
        <label>요청 사항 <span class="muted small">(선택)</span><textarea name="msg" rows="2" maxlength="300" placeholder="예) 어머니가 낯을 가리셔서 미리 전화 한 번 주시면 좋겠어요"></textarea></label>
      </fieldset>
      <fieldset><legend>4. 신청하는 분</legend>
        <label>이름<input name="author" required maxlength="20" autocomplete="name" value="${esc(SH.userLabel(me) === me.email ? "" : SH.userLabel(me).slice(0, 20))}" /></label>
        <label>연락처<input name="phone" required maxlength="20" inputmode="tel" autocomplete="tel" placeholder="예: 010-1234-5678" /></label>
        <label>이메일 <span class="muted small">(답변 알림, 선택)</span><input name="email" type="email" maxlength="200" value="${esc(me.email || "")}" /></label>
      </fieldset>
      <fieldset><legend>5. 동의 (모두 필수)</legend>
        <label class="check small"><input type="checkbox" name="agree" /><span><b>[필수]</b> 이름·연락처·이메일·신청 내용이 <b>모쉼 상담팀</b>에 전달되고, 동행인을 정하면 그 동행인에게 일정·장소·연락처가 전달되는 것에 동의해요. 동행서비스는 장기요양보험이 적용되지 않아 <b>비용을 모두 이용자가 낸다</b>는 것을 확인했어요. (<a href="privacy.html" target="_blank">개인정보처리방침</a>)</span></label>
        <label class="check small"><input type="checkbox" name="agree2" /><span><b>[필수] 건강 정보(민감정보) 처리 동의</b> — 어르신의 거동·기억력·장기요양등급·주의할 점${kind === "hospital" ? "·진료 정보" : ""}을 동행 상담과 동행인 안내에만 써요. 동의하지 않으면 신청할 수 없어요.</span></label>
      </fieldset>`;

  // 신청서 → 문의 글 (2000자 안) ------------------------------------------
  function bodyText(kind, f) {
    const v = (k) => (f[k]?.value || "").trim();
    const L = [];
    const add = (k, val) => { if (val) L.push(`${k}: ${val}`); };
    L.push(`[${KINDS[kind].name} 신청]`);
    if (kind === "hospital") {
      add("날짜", `${v("date")} ${v("start")} 출발${v("appt") ? ` · 진료 예약 ${v("appt")}` : ""}`);
      add("집", `${v("sido")} ${v("sgg")}`);
      add("병원", `${v("hospital")}${v("dept") ? ` (${v("dept")})` : ""}`);
      add("병원 안에서", labels(H_TASKS, picked(f, "tasks")));
      add("진료 결과 전달 방식", label(H_REPORT, f.report.value));
      add("의사에게 여쭤 볼 것", v("ask"));
    } else if (kind === "personal") {
      add("할 일", labels(P_TASKS, picked(f, "tasks")));
      add("날짜", `${v("date")} ${v("start")} 시작 · ${f.hours.value}`);
      add("출발", `${v("sido")} ${v("sgg")}`);
      add("가실 곳", v("dest"));
    } else if (kind === "regular") {
      const c = f.cycle.value;
      add("주기", `${label(R_CYCLE, c)}${c === "weekly" ? ` ${picked(f, "days").join("·")}` : c === "monthly" ? ` ${v("monthly")}` : ""} · ${v("start")}부터 ${f.hours.value}`);
      add("기간", `${v("date")} 시작 · ${f.period.value}`);
      add("필요한 도움", labels(R_HELP, picked(f, "help")).replace(/ \([^)]*\)/g, ""));
      add("장소", `${v("sido")} ${v("sgg")}`);
    } else {
      add("여행", `${label(T_SCOPE, f.scope.value)} · ${label(T_STAY, f.stay.value)} · ${v("dest")}`);
      add("날짜", f.stay.value === "day" ? v("date") : `${v("date")} ~ ${v("end")}`);
      add("출발", `${v("sido")} ${v("sgg")}`);
      add("이동", labels(T_MOVE, picked(f, "tmove")));
      add("함께할 일", labels(T_HELP, picked(f, "help")));
      add("인원", `${v("people")}명 (동행인 빼고)`);
      add("일정", v("plan"));
    }
    add("어르신", `${f.age.value} · ${f.gender.value === "여" ? "여성" : "남성"} · 거동 ${label(MOB, f.mob.value)} · 기억력 ${label(MEM, f.mem.value)} · 등급 ${label(GRADE, f.grade.value)}`);
    add("주의할 점", v("note"));
    if (f.move) add("이동 수단", label(MOVE, f.move.value));
    add("동행인 성별", label(PREF, f.pref.value));
    add("요청 사항", v("msg"));
    return L.join("\n").slice(0, 2000);
  }

  function check(kind, f) {
    const v = (k) => (f[k]?.value || "").trim();
    if (kind === "personal" && !picked(f, "tasks").length) return "할 일을 하나 이상 골라 주세요";
    if (kind === "hospital" && !v("hospital")) return "병원 이름을 적어 주세요";
    if (!v("date")) return "날짜를 골라 주세요";
    if (kind !== "travel" && !v("start")) return "시간을 골라 주세요";
    if (kind === "regular") {
      if (f.cycle.value === "weekly" && !picked(f, "days").length) return "요일을 골라 주세요";
      if (f.cycle.value === "monthly" && !v("monthly")) return "매월 언제인지 적어 주세요";
      if (!picked(f, "help").length) return "필요한 도움을 하나 이상 골라 주세요";
    }
    if (kind === "travel") {
      if (!v("dest")) return "여행지를 적어 주세요";
      if (f.stay.value === "night" && !v("end")) return "돌아오는 날을 골라 주세요";
      if (f.stay.value === "night" && v("end") < v("date")) return "돌아오는 날이 출발일보다 빨라요";
    }
    if (!v("sido") || !v("sgg")) return "시·도와 시·군·구를 적어 주세요";
    if (!f.gender.value) return "어르신 성별을 골라 주세요";
    if (!v("author")) return "이름을 적어 주세요";
    if (!v("phone")) return "연락처를 적어 주세요";
    if (!f.agree.checked || !f.agree2.checked) return "필수 동의 2가지에 모두 체크해 주세요";
    return "";
  }

  // 화면 ---------------------------------------------------------------
  const main = $("#page");
  const params = new URLSearchParams(location.search);
  let kind = KINDS[params.get("type")] ? params.get("type") : "";
  main.innerHTML = `<section class="page-head">
      <div class="container">
        <p class="crumb"><a href="index.html">홈</a> › 동행서비스 › 동행 신청하기</p>
        <p class="kick">동행서비스 <span class="kick-tag">비급여 · 전액 본인 부담</span></p>
        <h1>동행 신청하기<span class="h1-sub">병원동행·개인동행·정기동행·여행동행 신청하기</span></h1>
        <p class="page-intro">필요한 서비스를 고르면 그에 맞는 신청서가 나와요. 신청서를 보내면 <b>모쉼 상담팀</b>이 비용과 일정을 안내해 드려요. 동행서비스는 장기요양보험이 적용되지 않아 비용을 모두 이용자가 내요.</p>
        <ol class="mt-flow" aria-label="신청 순서"><li><b>1</b>서비스 고르기</li><li><b>2</b>신청서 보내기</li><li><b>3</b>상담팀이 비용·일정 안내</li><li><b>4</b>동행인 배정</li></ol>
      </div>
    </section>
    <section class="container section cp-wrap">
    <h2 class="section-title">어떤 동행이 필요하세요?</h2>
    <p class="sec-sub">하나를 고르면 그 서비스에 맞는 신청서가 아래에 나와요.</p>
    <div class="cp-kinds" role="radiogroup" aria-label="동행서비스 고르기">
      ${Object.entries(KINDS).map(([k, x]) => `<button type="button" class="cp-kind" role="radio" data-k="${k}" aria-checked="${k === kind}">
        <span class="cp-icon" aria-hidden="true">${x.icon}</span><b>${x.name}</b><span class="muted small">${x.desc}</span></button>`).join("")}
    </div>
    <div id="box"></div>
    <div class="info-box warn cp-note"><p><b>동행인은 운전·의료 행위·돈 관리를 하지 않아요.</b> 이동은 택시·대중교통·가족 차량·장애인 콜택시로 하고 동행인이 함께 타고 가며 도와 드려요. 교통비는 이용자가 내요.</p></div>
    <p class="cp-guides">서비스 안내 보기 ${Object.values(KINDS).map((x) => `<a class="btn btn-outline" href="${x.guide}">${x.name}</a>`).join("")}</p>
    </section>`;
  const box = $("#box");
  let me = null;
  if (SH.authEnabled()) {
    me = await SH.currentUser();
    SH.onAuthChange((u) => { if ((u?.id || null) !== (me?.id || null)) location.reload(); });
  }

  function show() {
    main.querySelectorAll(".cp-kind").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.k === kind)));
    if (!kind) { box.innerHTML = ""; return; }
    const K = KINDS[kind];
    if (!SH.authEnabled()) { box.innerHTML = `<p class="form-error">지금은 신청할 수 없어요.</p>`; return; }
    if (!me) return Inquiry.loginBox(box, `<b>${K.name}을 신청하려면 로그인해 주세요.</b> 로그인한 뒤 이 화면으로 돌아와요.`);
    box.innerHTML = `
      <form class="fac-form care-form" id="cpForm" novalidate>
        <h2 class="section-title">${K.icon} ${K.name} 신청서 <a class="small" href="${K.guide}">서비스 안내 보기 ›</a></h2>
        ${FORMS[kind]()}
        ${common(me, kind)}
        <p class="form-error" id="cpErr" hidden></p>
        <button class="btn btn-primary btn-lg" type="submit" id="cpBtn">${K.name} 신청 보내기</button>
      </form>`;
    const f = $("#cpForm");
    const sync = () => {
      syncTimes(f);
      if (f.cycle) { $("#dayRow").hidden = f.cycle.value !== "weekly"; $("#monthRow").hidden = f.cycle.value !== "monthly"; }
      if (f.stay) $("#endRow").hidden = f.stay.value === "day";
      $("#gradeTip").hidden = !["1", "2", "3", "4", "5"].includes(f.grade.value) || kind === "travel" || kind === "personal";
    };
    f.addEventListener("change", sync); sync();
    f.onsubmit = async (e) => {
      e.preventDefault();
      syncTimes(f);
      const err = $("#cpErr"), btn = $("#cpBtn");
      const bad = check(kind, f);
      if (bad) { err.textContent = bad; err.hidden = false; err.scrollIntoView({ block: "center" }); return; }
      err.hidden = true; btn.disabled = true; btn.textContent = "보내는 중…";
      try {
        await Inquiry.create({ id: `companion-${kind}`, name: `모쉼 동행 · ${K.name}`, type: null, region: f.sido.value },
          { author: f.author.value.trim(), phone: f.phone.value.trim(), email: f.email.value.trim(), body: bodyText(kind, f) });
        box.innerHTML = `<div class="login-box"><p class="save-ok">✅ ${K.name} 신청을 보냈어요.</p>
          <p>상담팀이 내용을 확인하고 <b>비용과 일정</b>을 안내해 드려요. 답변은 <a href="mypage.html#inquiries">마이페이지</a>와 메일로 알려 드려요.</p>
          <a class="btn btn-primary" href="mypage.html#inquiries">마이페이지에서 보기</a></div>`;
        box.scrollIntoView({ block: "start" });
      } catch (ex) {
        err.textContent = ex.message; err.hidden = false;
        btn.disabled = false; btn.textContent = `${K.name} 신청 보내기`;
      }
    };
  }

  main.querySelectorAll(".cp-kind").forEach((b) => {
    b.onclick = () => {
      kind = b.dataset.k;
      history.replaceState(null, "", `?type=${kind}`);
      show();
      box.scrollIntoView({ behavior: "smooth", block: "start" });
    };
  });
  show();
})();
