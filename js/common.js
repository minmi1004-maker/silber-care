// 시니어 케어 — 모든 페이지가 함께 쓰는 코드 (메뉴, 데이터, 후기, 유틸)
const SH = (() => {
  const SITE_NAME = "시니어 케어";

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
  const detailUrl = (f) => `facility.html?id=${encodeURIComponent(f.id)}&r=${encodeURIComponent(f.region)}`;
  const mapSearchUrl = (f) => `https://map.kakao.com/link/search/${encodeURIComponent(f.address || `${f.region} ${f.district} ${f.name}`)}`;

  // ---------- 머리말·꼬리말 ----------
  function renderChrome(active = "") {
    const sub = [
      ["grade.html", "장기요양등급 안내"],
      ["apply.html", "장기요양 신청·대행 안내"],
      ["homecare.html", "방문요양"],
      ["daycare.html", "주야간보호센터"],
      ["nursinghome.html", "요양원"],
    ];
    const header = $("#site-header");
    if (header) {
      header.className = "site-header";
      header.innerHTML = `
        <div class="container header-inner">
          <a href="index.html" class="logo">🏡 <strong>${SITE_NAME}</strong></a>
          <nav class="nav" aria-label="주 메뉴">
            <a href="silvertown.html" class="nav-link ${active === "silver" ? "active" : ""}">실버타운</a>
            <div class="nav-item">
              <a href="care.html" class="nav-link ${active === "care" ? "active" : ""}">노인돌봄 <span aria-hidden="true">▾</span></a>
              <div class="submenu">${sub.map(([href, label]) => `<a href="${href}">${label}</a>`).join("")}</div>
            </div>
          </nav>
        </div>`;
    }
    const footer = $("#site-footer");
    if (footer) {
      footer.className = "site-footer";
      footer.innerHTML = `
        <div class="container">
          <p><strong>${SITE_NAME}</strong> · 실버타운과 노인돌봄 정보를 한곳에서</p>
          <p>시설 정보 출처: 공공데이터포털(한국사회보장정보원 「사회복지시설정보」, ${LTC_SOURCE}).
          비용·입소 가능 여부 등 최신 정보는 시설에 직접 확인해 주세요.</p>
          <p>장기요양 문의: 국민건강보험공단 <a href="tel:1577-1000">1577-1000</a> (평일 09~18시, 유료)</p>
        </div>`;
    }
  }

  // ---------- 시설 데이터 ----------
  const silverList = () => (typeof SILVER_FACILITIES !== "undefined" ? SILVER_FACILITIES : []).map((f) => ({
    ...f,
    plans: (typeof SILVER_PRICES !== "undefined" && SILVER_PRICES[f.id]) || null,
  }));

  let ltcIndexPromise = null;
  const ltcIndex = () => (ltcIndexPromise ||= fetch("data/ltc/index.json").then((r) => {
    if (!r.ok) throw new Error(`지역 목록을 불러오지 못했어요 (${r.status})`);
    return r.json();
  }));

  const regionCache = new Map();
  const fromLtc = (x, region) => ({
    id: x.id, name: x.n, type: x.t, region, district: x.d, address: x.a,
    phone: null, established: x.y, capacity: x.c, grade: x.g, gradeYear: x.gy,
    tags: x.s || [], source: "nhis",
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

  async function regionsFor(type) {
    if (type === "silver") return [...new Set(silverList().map((f) => f.region))].sort((a, b) => a.localeCompare(b, "ko"));
    const idx = await ltcIndex();
    return Object.keys(idx.regions).filter((r) => idx.regions[r][type] > 0).sort((a, b) => a.localeCompare(b, "ko"));
  }

  async function facilitiesFor(type, region) {
    if (type === "silver") return silverList().filter((f) => !region || f.region === region);
    if (!region) return [];
    return (await loadRegion(region)).filter((f) => f.type === type);
  }

  async function findFacility(id, region) {
    const s = silverList().find((f) => f.id === id);
    if (s) return s;
    if (!region) return null;
    return (await loadRegion(region)).find((f) => f.id === id) || null;
  }

  // ---------- 후기 (Supabase) ----------
  const SB = window.SUPABASE_CONFIG || {};
  const useDb = Boolean(SB.url && SB.anonKey);
  const sbHeaders = () => ({
    apikey: SB.anonKey,
    ...(SB.anonKey?.startsWith("eyJ") ? { Authorization: `Bearer ${SB.anonKey}` } : {}),
    "Content-Type": "application/json",
  });
  const SCORE_LABELS = { facility: "시설·청결", staff: "직원 친절", program: "프로그램", meal: "식사", value: "가격 대비 만족" };
  const fromRow = (r) => ({
    facilityId: r.facility_id, author: r.author, relation: r.relation, rating: r.rating,
    scores: { facility: r.score_facility, staff: r.score_staff, program: r.score_program, meal: r.score_meal, value: r.score_value },
    text: r.body, date: r.created_at.slice(0, 10),
  });
  const LOCAL_KEY = "dolbom-reviews-v1";

  async function reviewsFor(id) {
    if (!useDb) {
      try { return (JSON.parse(localStorage.getItem(LOCAL_KEY)) || []).filter((r) => r.facilityId === id); }
      catch { return []; }
    }
    const res = await fetch(`${SB.url}/rest/v1/reviews?select=*&facility_id=eq.${encodeURIComponent(id)}&order=created_at.desc`, { headers: sbHeaders() });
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
    const res = await fetch(`${SB.url}/rest/v1/reviews`, {
      method: "POST",
      headers: { ...sbHeaders(), Prefer: "return=minimal" },
      body: JSON.stringify({
        facility_id: r.facilityId, author: r.author, relation: r.relation, rating: r.rating,
        score_facility: r.scores.facility, score_staff: r.scores.staff, score_program: r.scores.program,
        score_meal: r.scores.meal, score_value: r.scores.value, body: r.text,
      }),
    });
    if (!res.ok) throw new Error(`후기를 저장하지 못했어요 (${res.status})`);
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
    $, esc, params, val, gradeText, gradeRank, detailUrl, mapSearchUrl,
    renderChrome, silverList, ltcIndex, regionsFor, facilitiesFor, findFacility,
    reviewsFor, saveReview, COMPARE_MAX, compareItems, compareList, toggleCompare, setCompareItems, kakaoMaps, geocode, ltcDetail,
  };
})();
