// 모쉼 — 모든 페이지가 함께 쓰는 코드 (메뉴, 데이터, 후기, 유틸)
const SH = (() => {
  const SITE_NAME = "모쉼";

  const TYPES = {
    silver: {
      label: "실버타운", icon: "🏢", page: "silvertown.html",
      intro: "독립적으로 거주하면서 식사·생활 편의·여가 서비스를 이용하는 주거시설입니다.",
    },
    homecare: {
      label: "방문요양", icon: "🏠", page: "homecare.html",
      intro: "요양보호사가 집으로 방문해 식사·이동 등 일상생활을 돕습니다.",
    },
    daycare: {
      label: "주야간보호센터", icon: "🚐", page: "daycare.html",
      intro: "일정 시간 센터에서 식사와 돌봄을 받고 프로그램에 참여한 뒤 집으로 돌아옵니다.",
    },
    nursing: {
      label: "요양원", icon: "🛏️", page: "nursinghome.html",
      intro: "시설에 입소해 생활하며 식사·이동 등 일상적인 돌봄을 받습니다.",
    },
    welfare: {
      label: "복지용구", icon: "🦯", page: "welfare-search.html",
      intro: "지팡이·휠체어·전동침대 등 복지용구를 사거나 빌려주는 복지용구사업소입니다.",
    },
    // 방문목욕·방문간호 전문 기관 (방문요양·주야간보호를 함께 하지 않는 곳). 검색은 서비스로 찾기 화면에서
    bath: {
      label: "방문목욕", icon: "🛁", page: "service.html", svc: "bath",
      intro: "목욕 장비를 갖고 집으로 찾아와 목욕을 도와드립니다.",
    },
    nurse: {
      label: "방문간호", icon: "🩺", page: "service.html", svc: "nurse",
      intro: "간호사 등이 집으로 찾아와 간호·건강 관리를 합니다.",
    },
    short: {
      label: "단기보호", icon: "🛌", page: "service.html", svc: "short",
      intro: "며칠~몇 달 동안 시설에서 지내며 돌봄을 받습니다.",
    },
  };
  const CHECK = "시설 확인 필요";
  const LTC_SOURCE = "국민건강보험공단 「장기요양기관 시설별 현황」·「장기요양기관 평가 결과」";

  // ---------- 유틸 ----------
  const $ = (sel, root = document) => root.querySelector(sel);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const params = () => new URLSearchParams(location.search);
  const val = (v) => (v == null || v === "" ? `<span class="need-check">${CHECK}</span>` : esc(v));
  const gradeText = (f) => (f.grade ? `${f.grade}등급${f.gradeYear ? ` (${f.gradeYear}년 평가)` : ""}` : "");
  const gradeRank = (f) => (f.grade ? "ABCDE".indexOf(f.grade) : 9);
  // 서비스별 평가 등급: 그 서비스가 주 업무면 f.grade, 같이 하는 서비스면 f.serviceGrades (예: 방문요양센터의 방문목욕)
  const SERVICE_OF = { homecare: "방문요양", daycare: "주야간보호", bath: "방문목욕", nurse: "방문간호", short: "단기보호", welfare: "복지용구" };
  const serviceGrade = (f, service) => (SERVICE_OF[f.type] === service ? f.grade : f.serviceGrades?.[service]) || null;
  const letterRank = (g) => (g ? "ABCDE".indexOf(g) : 9);
  const detailUrl = (f) => `facility.html?id=${encodeURIComponent(f.id)}&r=${encodeURIComponent(f.region)}`;
  const mapSearchUrl = (f) => `https://map.kakao.com/link/search/${encodeURIComponent(f.address || `${f.region} ${f.district} ${f.name}`)}`;

  // 상단 메뉴 (2026-12-19 사용자 구성). href 가 없으면 "준비 중"
  const MENU = [
    { label: "장기요양", href: "grade.html", sub: [["grade.html", "장기요양등급 안내"], ["apply.html", "장기요양 신청 안내"], ["cost.html", "비용 계산기"]] },
    { label: "모;쉼 서비스", href: "care.html#learn", sub: [["guide-homecare.html", "방문요양"], ["guide-bath.html", "방문목욕"], ["guide-nurse.html", "방문간호"], ["guide-daycare.html", "주야간보호"], ["guide-short.html", "단기보호"], ["guide-dementia.html", "치매전담 보호"], ["welfare.html", "복지용구"]] },
    { label: "요양 신청", href: "match.html", sub: [["match.html", "맞춤 찾기"], ["service.html", "서비스로 신청"], ["welfare-apply.html", "복지용구"]] },
    { label: "요양 시설 찾기", href: "care.html#find", sub: [["homecare.html", "방문요양"], ["daycare.html", "주야간보호센터"], ["nursinghome.html", "요양원"]] },
    { label: "실버타운 찾기", href: "silvertown.html", sub: [["silvertown.html", "실버타운 찾기"]] },
    { label: "간호·간병", href: "caregiving.html", sub: [["caregiving.html", "간병 요청하기"], ["care-jobs.html", "간병인으로 일하기"]] },
    { label: "동행서비스", href: "companion-apply.html", sub: [["companion-hospital.html", "병원동행"], ["companion-personal.html", "개인동행"], ["companion-regular.html", "정기동행"], ["companion-travel.html", "여행동행"], ["companion-apply.html", "동행 신청하기"]] },
    { label: "마이페이지", href: "mypage.html" },
  ];
  const pageFile = (h) => (h || "").split(/[?#]/)[0].split("/").pop();

  // ---------- 머리말·꼬리말 ----------
  function renderChrome() {
    let here = pageFile(location.pathname) || "index.html";
    if (!here.includes(".")) here += ".html";
    const activeGroup = MENU.find((g) => pageFile(g.href) === here && !(g.href || "").includes("#")) || MENU.find((g) => (g.sub || []).some(([h]) => h && pageFile(h) === here)) || MENU.find((g) => pageFile(g.href) === here);
    // 시안 A (2026-12-20): 머리 메뉴 + 한 판으로 펼치는 하위 메뉴(메가메뉴), 1180px 이하는 ☰ 전체 메뉴
    const label = (t) => `<span class="nm">${t.replace(";", '<span class="semi">;</span>')}</span>`;
    const cur = (h) => (h && pageFile(h) === here ? ` aria-current="page"` : "");
    const chev = `<svg class="chev" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 3l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>`;
    const NOTE = { "요양 신청": "서비스를 잘 모르면<br>맞춤 찾기부터", "실버타운 찾기": "지역과 1인·부부 입주 비용을 비교해 보세요" };
    const groups = MENU.filter((g) => g.label !== "마이페이지");
    const header = $("#site-header");
    if (header) {
      header.className = "site-hd";
      header.innerHTML = `
        <a class="skip" href="#main-start">본문 바로가기</a>
        <div class="wrap hd">
          <a class="logo" href="index.html" aria-label="모쉼 첫 화면"><img src="img/logo.svg?v=20261220" alt="" width="44" height="44" /><b>모<i>;</i>쉼</b></a>
          <nav class="gnb" aria-label="주 메뉴">
            <ul>
              ${groups.map((g, i) => `<li class="${g.sub ? "has-sub" : ""}${g === activeGroup ? " on" : ""}" data-col="${i}"><a href="${g.href}"${g === activeGroup ? ` aria-current="true"` : ""}>${label(g.label)}${g.sub ? chev : ""}</a></li>`).join("")}
              <li class="my"><a href="mypage.html"${cur("mypage.html")}>마이페이지</a></li>
            </ul>
            <div class="mega" role="region" aria-label="하위 메뉴 전체">
              <div class="wrap">
                <div class="mega-in">
                  ${groups.map((g) => `<div class="mcol"><h3><a href="${g.href}">${label(g.label)}</a></h3>${g.sub ? `<ul>${g.sub.map(([h, l]) => `<li><a href="${h}"${cur(h)}>${l}</a></li>`).join("")}</ul>` : ""}${NOTE[g.label] ? `<p class="sub-note">${NOTE[g.label]}</p>` : ""}</div>`).join("")}
                </div>
                <div class="mega-foot">내 문의·견학·간병·빈자리 알림은 <a href="mypage.html">마이페이지</a>에서 볼 수 있어요.</div>
              </div>
            </div>
          </nav>
          <button class="nav-toggle" type="button" aria-expanded="false" aria-controls="mnav" aria-label="전체 메뉴 열기">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>전체 메뉴
          </button>
        </div>
        <div class="mnav" id="mnav" role="dialog" aria-label="전체 메뉴">
          <div class="mnav-hd"><b>모;쉼 전체 메뉴</b><button class="mnav-close" type="button">닫기 ✕</button></div>
          <div class="mnav-body">
            ${groups.map((g) => g.sub ? `<details${g === activeGroup ? " open" : ""}><summary>${label(g.label)}</summary><ul>${g.sub.map(([h, l]) => `<li><a href="${h}"${cur(h)}>${l}</a></li>`).join("")}${pageFile(g.href) && !g.sub.some(([h]) => h === g.href) ? `<li class="all"><a href="${g.href}">${label(g.label)} 전체 보기</a></li>` : ""}</ul></details>`
              : `<div class="solo"><a href="${g.href}"${cur(g.href)}>${label(g.label)}</a></div>`).join("")}
            <div class="solo"><a href="mypage.html"${cur("mypage.html")}>마이페이지</a></div>
          </div>
        </div>`;
      const main = $("main");
      if (main && !main.id) main.id = "main-start";
      const tg = header.querySelector(".nav-toggle");
      const setOpen = (open) => {
        document.body.classList.toggle("mnav-open", open);
        tg.setAttribute("aria-expanded", String(open));
        tg.setAttribute("aria-label", open ? "전체 메뉴 닫기" : "전체 메뉴 열기");
        if (open) header.querySelector(".mnav-close").focus(); else tg.focus();
      };
      tg.onclick = () => setOpen(true);
      header.querySelector(".mnav-close").onclick = () => setOpen(false);
      document.addEventListener("keydown", (e) => { if (e.key === "Escape" && document.body.classList.contains("mnav-open")) setOpen(false); });
      const cols = header.querySelectorAll(".mcol");
      header.querySelectorAll(".gnb li[data-col]").forEach((li) => {
        const on = () => cols.forEach((c, i) => c.classList.toggle("on", String(i) === li.dataset.col));
        li.addEventListener("mouseenter", on); li.addEventListener("focusin", on);
      });
    }
    const footer = $("#site-footer");
    if (footer) {
      footer.className = "site-ft";
      footer.innerHTML = `
        <div class="wrap">
          <p class="fname">모<i>;</i>쉼</p>
          <p class="footer-links"><a href="privacy.html"><b>개인정보처리방침</b></a> · <a href="mypage.html#partner">시설 담당자</a> · <a href="care-jobs.html">간병인 등록</a> · <a href="https://blog.naver.com/mosuim" target="_blank" rel="noopener me">네이버 블로그</a></p>
          <p class="biz">주식회사 브레인메디 · 대표 이영섭 · 경기 용인시 수지구 신수로 767, A동 1504, 1505호<br><span class="nw">사업자등록번호 369-81-02342</span> · <span class="nw">TEL <a href="tel:1544-0437">1544-0437</a></span> · <span class="nw">EMAIL <a href="mailto:brainmedi1@gmail.com">brainmedi1@gmail.com</a></span></p>
          <p class="note">시설 정보 출처: 공공데이터포털(한국사회보장정보원 「사회복지시설정보」, ${LTC_SOURCE}).
          비용·입소 가능 여부 등 최신 정보는 시설에 직접 확인해 주세요. 장기요양 문의: 국민건강보험공단 <a href="tel:1577-1000">1577-1000</a> (평일 09~18시, 유료)</p>
        </div>`;
    }
  }

  // ---------- 시설 데이터 ----------
  const silverList = () => (typeof SILVER_FACILITIES !== "undefined" ? SILVER_FACILITIES : []).map((f) => applyInfo({
    ...f,
    plans: (typeof SILVER_PRICES !== "undefined" && SILVER_PRICES[f.id]) || null,
  }, infoCache.get(f.id)));

  // ---------- 관리자가 입력한 시설 정보 (Supabase facility_info) ----------
  // 공공데이터·코드 파일보다 우선해서 보여줘요. 비어 있는 칸은 원래 정보를 그대로 써요.
  const infoCache = new Map();
  async function fetchInfo(query) {
    const cfg = window.SUPABASE_CONFIG || {};
    if (!cfg.url || !cfg.anonKey) return [];
    try {
      const res = await fetch(`${cfg.url}/rest/v1/facility_info?select=*&${query}`,
        { headers: { apikey: cfg.anonKey }, signal: AbortSignal.timeout(8000) });
      return res.ok ? await res.json() : [];
    } catch { return []; }
  }
  let silverInfoPromise = null;
  const loadSilverInfo = () => (silverInfoPromise ||= fetchInfo("facility_type=eq.silver").then((rows) => {
    rows.forEach((r) => infoCache.set(r.facility_id, r));
    return rows;
  }));
  async function facilityInfo(id, fresh = false) {
    if (!fresh && infoCache.has(id)) return infoCache.get(id);
    const [row] = await fetchInfo(`facility_id=eq.${encodeURIComponent(id)}`);
    infoCache.set(id, row || null);
    return row || null;
  }
  // 사진은 우리 Supabase 보관함 주소만 보여줘요
  const safePhotos = (list) => (list || []).filter((u) => typeof u === "string" && u.startsWith(`${(window.SUPABASE_CONFIG || {}).url}/storage/v1/object/public/`));
  function applyInfo(f, info) {
    if (!f || !info) return f;
    const o = { ...f, info, photos: safePhotos(info.photos), extra: info.extra || {} };
    for (const k of ["phone", "intro"]) if (info[k]) o[k] = info[k];
    if (info.prices && typeof window.buildSilverPrice === "function") o.plans = window.buildSilverPrice(info.prices);
    return o;
  }

  let ltcIndexPromise = null;
  const ltcIndex = () => (ltcIndexPromise ||= fetch("data/ltc/index.json").then((r) => {
    if (!r.ok) throw new Error(`지역 목록을 불러오지 못했어요 (${r.status})`);
    return r.json();
  }));

  const regionCache = new Map();
  const fromLtc = (x, region) => ({
    id: x.id, name: x.n, type: x.t, region, district: x.d, address: x.a,
    phone: null, established: x.y, capacity: x.c, grade: x.g, gradeYear: x.gy, serviceGrades: x.sg || null,
    tags: x.s || [], source: "nhis", xy: x.xy || null, // xy: [위도, 경도] (scripts/add-geo.mjs)
    // 공단 상세조회용: 장기요양기관기호(11자리) + 기관유형코드
    ltcCode: x.id.slice(0, 11), pttn: x.p || null,
  });

  // 공단 상세조회 (서버 함수 /api/ltc-detail 경유, 실패하면 null)
  async function ltcDetail(f) {
    if (f.source !== "nhis" || !f.pttn) return null;
    try {
      const res = await fetch(`/api/ltc-detail?code=${encodeURIComponent(f.ltcCode)}&pttn=${encodeURIComponent(f.pttn)}`,
        { signal: AbortSignal.timeout(10000) });
      return res.ok ? await res.json() : null;
    } catch { return null; }
  }
  async function loadRegion(region) {
    if (!regionCache.has(region)) {
      regionCache.set(region, (async () => {
        const idx = await ltcIndex();
        const meta = idx.regions[region];
        if (!meta) return [];
        const res = await fetch(`data/ltc/${meta.file}`);
        if (!res.ok) throw new Error(`${region} 데이터를 불러오지 못했어요 (${res.status})`);
        return (await res.json()).map((x) => fromLtc(x, region));
      })());
    }
    return regionCache.get(region);
  }

  // 시·도 보여 주는 순서 (2026-12-04 사용자 지정). 목록에 없는 이름은 맨 뒤에 가나다순
  const REGION_ORDER = ["서울", "경기", "인천", "강원", "대전", "세종", "충북", "충남", "전북", "경북", "대구", "전남", "광주", "경남", "부산", "울산", "제주"];
  function regionCmp(a, b) {
    const i = REGION_ORDER.indexOf(a), j = REGION_ORDER.indexOf(b);
    return (i < 0 ? 99 : i) - (j < 0 ? 99 : j) || String(a || "").localeCompare(String(b || ""), "ko");
  }

  async function regionsFor(type) {
    if (type === "silver") return [...new Set(silverList().map((f) => f.region))].sort(regionCmp);
    const idx = await ltcIndex();
    return Object.keys(idx.regions).filter((r) => idx.regions[r][type] > 0).sort(regionCmp);
  }

  async function facilitiesFor(type, region) {
    if (type === "silver") {
      await loadSilverInfo();
      return silverList().filter((f) => !region || f.region === region);
    }
    if (!region) return [];
    return (await loadRegion(region)).filter((f) => f.type === type);
  }

  async function findFacility(id, region) {
    const info = await facilityInfo(id, true);
    const s = silverList().find((f) => f.id === id);
    if (s) return applyInfo(s, info);
    if (!region) return null;
    return applyInfo((await loadRegion(region)).find((f) => f.id === id) || null, info);
  }

  // ---------- 후기 · 로그인 · 신고 (Supabase) ----------
  // 읽기는 누구나, 쓰기·신고는 로그인한 사람만 (규칙은 supabase/02-login-spam-report.sql 에서 데이터베이스가 검사)
  const SB = window.SUPABASE_CONFIG || {};
  const useDb = Boolean(SB.url && SB.anonKey);
  let sbClient = null;
  const sb = () => {
    if (!useDb || !window.supabase) return null;
    if (!sbClient) {
      sbClient = window.supabase.createClient(SB.url, SB.anonKey, {
        auth: { flowType: "pkce", detectSessionInUrl: true, persistSession: true, autoRefreshToken: true },
      });
    }
    return sbClient;
  };
  const SCORE_LABELS = { facility: "시설·청결", staff: "직원 친절", program: "프로그램", meal: "식사", value: "가격 대비 만족" };
  const REPORT_REASONS = ["욕설·비방", "광고·스팸", "허위 사실", "개인정보 노출", "기타"];
  const fromRow = (r) => ({
    id: r.id, userId: r.user_id || null, hidden: Boolean(r.hidden),
    facilityId: r.facility_id, author: r.author, relation: r.relation, rating: r.rating,
    scores: { facility: r.score_facility, staff: r.score_staff, program: r.score_program, meal: r.score_meal, value: r.score_value },
    text: r.body, date: r.created_at.slice(0, 10),
  });
  const LOCAL_KEY = "dolbom-reviews-v1";

  // 데이터베이스 오류를 사용자가 이해할 수 있는 말로
  function friendlyError(err, fallback) {
    const code = err?.code, msg = err?.message || "";
    if (code === "P0001") return msg; // 스팸 방지 규칙이 보낸 안내 문구
    if (code === "23505") return msg.includes("report") ? "이미 신고한 후기예요" : "이 시설에는 이미 후기를 남기셨어요";
    if (code === "42501" || /row-level security|permission denied|JWT/i.test(msg)) return "로그인이 필요해요. 다시 로그인해 주세요";
    if (code === "42P01" || /review_reports/.test(msg)) return "신고 기능을 준비하고 있어요. 잠시 후 다시 시도해 주세요";
    return fallback;
  }

  // 로그인 상태
  const authEnabled = () => Boolean(sb());
  // 로그인 방법별 켜기/끄기는 config.js 에서 (kakaoLogin, googleLogin, emailLogin)
  const kakaoEnabled = () => authEnabled() && SB.kakaoLogin === true;
  const googleEnabled = () => authEnabled() && SB.googleLogin === true;
  const emailEnabled = () => authEnabled() && SB.emailLogin !== false;
  async function currentUser() {
    const c = sb();
    if (!c) return null;
    const { data } = await c.auth.getSession();
    return data.session?.user || null;
  }
  function onAuthChange(cb) {
    const c = sb();
    if (c) c.auth.onAuthStateChange((_event, session) => cb(session?.user || null));
  }
  const userLabel = (u) => {
    const m = u?.user_metadata || {};
    return m.name || m.nickname || m.full_name || m.preferred_username || u?.email || "회원";
  };
  // 로그인 후 돌아올 주소 (지금 보고 있는 시설 화면, 로그인 처리용 값은 뺌)
  const returnUrl = () => {
    const u = new URL(location.href);
    ["code", "error", "error_code", "error_description"].forEach((k) => u.searchParams.delete(k));
    u.hash = "";
    return u.toString();
  };
  async function sendEmailCode(email) {
    const { error } = await sb().auth.signInWithOtp({ email, options: { emailRedirectTo: returnUrl(), shouldCreateUser: true } });
    if (error) throw new Error(/rate|seconds|limit/i.test(error.message)
      ? "인증 메일을 너무 자주 요청했어요. 잠시 후 다시 시도해 주세요"
      : "인증 메일을 보내지 못했어요. 이메일 주소를 확인해 주세요");
  }
  async function verifyEmailCode(email, token) {
    const { error } = await sb().auth.verifyOtp({ email, token, type: "email" });
    if (error) throw new Error("인증번호가 맞지 않거나 시간이 지났어요. 다시 받아 주세요");
  }
  // 카카오·구글 로그인: 해당 사이트로 갔다가 지금 보던 화면으로 돌아와요
  const PROVIDER_NAMES = { kakao: "카카오", google: "구글" };
  async function oauthLogin(provider) {
    const { error } = await sb().auth.signInWithOAuth({ provider, options: { redirectTo: returnUrl() } });
    if (error) throw new Error(`${PROVIDER_NAMES[provider] || ""} 로그인을 시작하지 못했어요`);
  }
  async function logout() { await sb()?.auth.signOut(); }

  async function reviewsFor(id) {
    if (!useDb) {
      try { return (JSON.parse(localStorage.getItem(LOCAL_KEY)) || []).filter((r) => r.facilityId === id); }
      catch { return []; }
    }
    const c = sb();
    if (c) {
      const { data, error } = await c.from("reviews").select("*").eq("facility_id", id).order("created_at", { ascending: false });
      if (error) throw new Error("후기를 불러오지 못했어요");
      return data.map(fromRow);
    }
    const res = await fetch(`${SB.url}/rest/v1/reviews?select=*&facility_id=eq.${encodeURIComponent(id)}&order=created_at.desc`, { headers: { apikey: SB.anonKey } });
    if (!res.ok) throw new Error(`후기를 불러오지 못했어요 (${res.status})`);
    return (await res.json()).map(fromRow);
  }

  async function saveReview(r) {
    if (!useDb) {
      const all = JSON.parse(localStorage.getItem(LOCAL_KEY) || "[]");
      all.push(r);
      localStorage.setItem(LOCAL_KEY, JSON.stringify(all));
      return;
    }
    const c = sb();
    if (!c || !(await currentUser())) throw new Error("로그인 후 후기를 남길 수 있어요");
    const row = {
      facility_id: r.facilityId, author: r.author, relation: r.relation, rating: r.rating,
      score_facility: r.scores.facility, score_staff: r.scores.staff, score_program: r.scores.program,
      score_meal: r.scores.meal, score_value: r.scores.value, body: r.text,
      facility_name: r.facilityName?.slice(0, 100) || null, facility_region: r.region?.slice(0, 10) || null,
    };
    let { error } = await c.from("reviews").insert(row);
    // 시설 이름 칸(03-admin.sql)이 아직 없으면 이름 없이 다시 저장
    if (error && /facility_name|facility_region/.test(error.message || "")) {
      delete row.facility_name; delete row.facility_region;
      ({ error } = await c.from("reviews").insert(row));
    }
    if (error) throw new Error(friendlyError(error, "후기를 저장하지 못했어요"));
  }

  async function deleteReview(id) {
    const { error, count } = await sb().from("reviews").delete({ count: "exact" }).eq("id", id);
    if (error || !count) throw new Error(friendlyError(error, "후기를 삭제하지 못했어요"));
  }

  async function reportReview(reviewId, reason, detail) {
    if (!(await currentUser())) throw new Error("로그인 후 신고할 수 있어요");
    const { error } = await sb().from("review_reports").insert({ review_id: reviewId, reason, detail: detail || null });
    if (error) throw new Error(friendlyError(error, "신고를 접수하지 못했어요"));
  }

  // ---------- 비교 담기 (유형별 따로, 페이지를 옮겨도 유지) ----------
  // 실버타운은 id만, 장기요양기관은 지역 파일을 다시 받지 않도록 필요한 정보를 함께 저장해요
  const COMPARE_MAX = 3;
  const cmpKey = (type) => `sh-compare-${type}`;
  const compareItems = (type = "silver") => {
    try { return (JSON.parse(sessionStorage.getItem(cmpKey(type))) || []).map((x) => (typeof x === "string" ? { id: x } : x)); }
    catch { return []; }
  };
  const compareList = (type = "silver") => compareItems(type).map((x) => x.id);
  const cmpSnap = (f) => (f.source === "nhis"
    ? (({ id, name, type, region, district, address, capacity, established, grade, gradeYear, tags, source, ltcCode, pttn }) =>
        ({ id, name, type, region, district, address, capacity, established, grade, gradeYear, tags, source, ltcCode, pttn }))(f)
    : { id: f.id });
  const setCompareItems = (type, items) => sessionStorage.setItem(cmpKey(type), JSON.stringify(items.map(cmpSnap)));
  // 담기/빼기. 가득 찼으면 false
  function toggleCompare(f, on) {
    const items = compareItems(f.type);
    const has = items.some((x) => x.id === f.id);
    if (on && !has) {
      if (items.length >= COMPARE_MAX) return false;
      setCompareItems(f.type, [...items, f]);
    } else if (!on && has) {
      setCompareItems(f.type, items.filter((x) => x.id !== f.id));
    }
    return true;
  }

  // ---------- 카카오 지도 ----------
  // JavaScript 키는 브라우저에 공개되는 키예요. 카카오 개발자 콘솔에 등록한 도메인에서만 동작합니다.
  const KAKAO_JS_KEY = "b15e93d3db6401a1238aa6138757e6b1";
  let kakaoReady = null;
  function kakaoMaps() {
    if (!kakaoReady) {
      kakaoReady = new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${KAKAO_JS_KEY}&libraries=services&autoload=false`;
        s.onload = () => window.kakao.maps.load(() => resolve(window.kakao));
        s.onerror = () => reject(new Error("지도를 불러오지 못했어요"));
        document.head.appendChild(s);
      });
      kakaoReady.catch(() => { kakaoReady = null; });
    }
    return kakaoReady;
  }

  // 주소 → 좌표. 한 번 찾은 좌표는 이 브라우저에 저장해 두고 다시 쓰지 않아요.
  const GEO_KEY = "sh-geo-v1";
  let geoCache;
  try { geoCache = JSON.parse(localStorage.getItem(GEO_KEY)) || {}; } catch { geoCache = {}; }
  const saveGeo = () => { try { localStorage.setItem(GEO_KEY, JSON.stringify(geoCache)); } catch { /* 저장 공간이 꽉 차도 지도는 동작 */ } };
  // "도로명 번호 ○층 (동, 건물명)" → 도로명 번호까지만 남겨 검색이 잘 되게 해요
  const addrCandidates = (addr) => {
    const base = addr.replace(/\s*\(.*$/, "").trim();
    const road = base.match(/^(.*?(?:로|길)\s*\d+(?:-\d+)?)/)?.[1];
    return [...new Set([base, road].filter(Boolean))];
  };
  // 주소 검색이 안 되면(새 행정구역 이름 등) 시설 이름으로 장소를 찾되,
  // 찾은 장소 주소에 원래 주소의 동·도로명이 들어 있을 때만 믿어요.
  const placeTokens = (addr) => (addr.match(/[가-힣0-9]+(?:동|읍|면|리|로|길)(?=[\s,)]|$)/g) || []).filter((t) => t.length >= 2);
  async function geocode(addr, name = "") {
    if (!addr) return null;
    if (addr in geoCache) return geoCache[addr];
    const kakao = await kakaoMaps();
    const { Status } = kakao.maps.services;
    const geocoder = new kakao.maps.services.Geocoder();
    const find = (q) => new Promise((res) => geocoder.addressSearch(q, (r, status) =>
      res(status === Status.OK && r[0] ? { lat: Number(r[0].y), lng: Number(r[0].x) } : null)));
    let hit = null;
    for (const q of addrCandidates(addr)) { hit = await find(q); if (hit) break; }
    if (!hit && name) {
      const places = new kakao.maps.services.Places();
      const tokens = placeTokens(addr);
      const list = await new Promise((res) => places.keywordSearch(name, (r, status) => res(status === Status.OK ? r : [])));
      const ok = list.find((p) => tokens.some((t) => `${p.address_name} ${p.road_address_name}`.includes(t)));
      if (ok) hit = { lat: Number(ok.y), lng: Number(ok.x) };
    }
    geoCache[addr] = hit;
    saveGeo();
    return hit;
  }

  return {
    SITE_NAME, TYPES, CHECK, LTC_SOURCE, SCORE_LABELS,
    $, esc, params, val, gradeText, gradeRank, serviceGrade, letterRank, SERVICE_OF, detailUrl, mapSearchUrl,
    renderChrome, silverList, loadSilverInfo, facilityInfo, safePhotos, ltcIndex, regionsFor, REGION_ORDER, regionCmp, facilitiesFor, findFacility,
    reviewsFor, saveReview, deleteReview, reportReview, REPORT_REASONS,
    sb, friendlyError, authEnabled, kakaoEnabled, googleEnabled, emailEnabled, currentUser, onAuthChange, userLabel, sendEmailCode, verifyEmailCode, oauthLogin, logout,
    COMPARE_MAX, compareItems, compareList, toggleCompare, setCompareItems, kakaoMaps, geocode, ltcDetail,
  };
})();
