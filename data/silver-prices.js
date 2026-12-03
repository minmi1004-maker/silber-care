// 실버타운 가격표 — 시설 공식 홈페이지의 가격표에서 확인한 값만 넣습니다.
// 원본 숫자(units)를 그대로 옮겨 두고, 화면용 문구(범위)는 아래 build()가 만듭니다.
// 공식 자료에 없는 항목은 null → 화면에 "시설 확인 필요"로 표시됩니다.
//
// units: 평형(타입)별 { area: 전용·공급면적(㎡), deposit: 입주보증금, single/couple: 월 생활비(관리비),
//                      singleTotal/coupleTotal: 공식 표에 합계(생활비+식비)가 있으면 그 값 }
// meal: { single, couple } 의무 식비(원) — 없으면 null
const SILVER_PRICE_DATA = {
  // 서울시니어스타워(주) 서울본부 = 서울시니어스 서울타워 (중구 다산로 72)
  G2203: {
    checkedAt: "2026-12-03",
    source: "https://m.sst.co.kr/seniors/seoul.asp?mua=1&mub=1",
    sourceName: "서울시니어스타워 공식 홈페이지",
    contract: "임대보증금 방식 (최소 의무 거주 3년)",
    condition: null,
    services: "주 2회 세대 청소, 난방비·수도세, 부대시설 이용료 (월 생활비에 포함)",
    units: [
      { area: 49.6, deposit: 230000000, single: 1559630, couple: null },
      { area: 76.03, deposit: 320000000, single: 2099580, couple: 2427030 },
      { area: 99.2, deposit: 390000000, single: 2552380, couple: 2823930 },
    ],
    meal: { single: 720000, couple: 1440000 },
    mealText: { single: "월 90식 의무 72만 원 (1식 8,000원)", couple: "월 90식 의무 144만 원 (2인)" },
    people: { single: "1인 (49.60㎡는 1인만)", couple: "2인 (76.03㎡ 이상)" },
    extra: "식비, 전기세, TV 수신료·케이블, 소모품 교체 별도 / 세탁 서비스 주 2회 월 10만 원(선택)",
    refund: "3년 이내 개인 사유 해지 시 총 보증금의 5% 위약금",
    note: "월 생활비는 매년 서울시 생활물가지수·인건비를 반영해 바뀔 수 있음",
  },
  // 서울시니어스타워(주) 분당본부 = 서울시니어스 분당타워 (성남시 분당구 구미동)
  A3908: {
    checkedAt: "2026-12-03",
    source: "https://m.sst.co.kr/seniors/bundang.asp?mua=1&mub=3",
    sourceName: "서울시니어스타워 공식 홈페이지",
    contract: null,
    condition: "단독생활이 가능한 분 (보행이 어렵거나 인지기능이 떨어지면 입주 제한, 계약 전 문진으로 확인)",
    services: "세대 난방비, 주 2회 세대 청소, 부대시설 이용 (헬스장·사우나·수영장·의원·물리치료실 등)",
    units: [
      { area: 83.06, deposit: 325000000, single: 1606440, couple: 2106440 },
      { area: 141.78, deposit: 546000000, single: 1964090, couple: 2464090 },
      { area: 150.16, deposit: 535000000, single: 2062920, couple: 2562920 },
      { area: 150.88, deposit: 585000000, single: 2023500, couple: 2523500 },
      { area: 159.98, deposit: 643000000, single: 2080940, couple: 2580940 },
      { area: 164.82, deposit: 637000000, single: 2105840, couple: 2605840 },
      { area: 218.22, deposit: 990000000, single: 2445320, couple: 2945320 },
      { area: 264.36, deposit: 1185000000, single: 2727880, couple: 3227880 },
      { area: 311.4, deposit: 1410000000, single: 3026300, couple: 3526300 },
    ],
    // 공식 표기: 자율선택식 월 최소 47만 원, 월 60식 648,000원 / 90식 866,880원으로 변경 가능 (2인 금액은 표기 없음)
    meal: { single: 470000, couple: null },
    mealText: {
      single: "자율선택식 월 최소 47만 원 (60식 648,000원·90식 866,880원 선택 가능)",
      couple: "자율선택식 (2인 금액은 공식 표에 없음)",
    },
    people: { single: "1인", couple: "2인" },
    extra: "식비, 전기료, 케이블TV, 인터넷, 상하수도비, 급탕비, 세대 소모품 교체비 별도",
    refund: null,
    note: "월 생활비는 매년 물가·인건비를 반영해 바뀔 수 있음. 월 필수 부담액(1인)은 식비 최소 47만 원 기준",
  },
  // 서울시니어스타워(주) 가양본부 = 서울시니어스 가양타워 (강서구 화곡로68길 102)
  A4603: {
    checkedAt: "2026-12-03",
    source: "https://m.sst.co.kr/seniors/gayang.asp?mua=1&mub=4",
    sourceName: "서울시니어스타워 공식 홈페이지",
    contract: null,
    condition: "단독생활이 가능한 분 (보행이 어렵거나 인지기능이 떨어지면 입주가 어려울 수 있음, 계약 전 문진으로 확인)",
    services: "부대시설: 클리닉, 헬스센터, 사우나, 수영장, 노래방, 바둑실, 서예실, 당구장, 골프 퍼팅장 등",
    units: [
      [39.06, 993970, null], [40.26, 1006150, null], [40.39, 1007520, null], [41.42, 1017990, null],
      [45.49, 1059480, null], [45.58, 1060510, null], [45.99, 1064580, null], [52.91, 1135460, null],
      [65.23, 1261040, null], [70.52, 1315420, 1790420], [74.83, 1359310, 1834310], [84.12, 1454190, 1929190],
      [87.11, 1484590, 1959590], [103.3, 1680020, 2155020], [108.43, 1732390, 2207390], [108.47, 1732670, 2207670],
      [113.42, 1783340, 2258340], [114.69, 1796160, 2271160], [115.28, 1802230, 2277230], [118.19, 1831940, 2306940],
      [118.24, 1832640, 2307640], [161.86, 2277980, 2752980], [162.55, 2285070, 2760070], [163.42, 2294210, 2769210],
      [164.1, 2300930, 2775930],
    ].map(([area, single, couple]) => ({ area, deposit: null, single, couple })),
    meal: { single: 570000, couple: 1140000 },
    mealText: { single: "월 60식 의무 57만 원", couple: "월 60식 의무 114만 원 (2인)" },
    people: { single: "1인", couple: "2인 (70.52㎡ 이상)" },
    extra: "세대 난방비, 급탕비, 전기료, TV 수신료 등 별도",
    refund: null,
    note: "공식 홈페이지에 입주보증금은 표시되어 있지 않음. 생활비는 매년 물가·인건비를 반영해 바뀔 수 있음",
  },
  // 서울시니어스타워(주) 강남본부 = 서울시니어스 강남타워 (강남구 자곡동)
  G1767: {
    checkedAt: "2026-12-03",
    source: "https://m.sst.co.kr/seniors/gangnam.asp?mua=1&mub=5",
    sourceName: "서울시니어스타워 공식 홈페이지",
    contract: "매물별 상이: 소유권 이전(16·26·31평), 개인 전세(26·31평), 회사 임대(전화 문의)",
    condition: "독립적인 생활이 가능한 분 (방문 문진·입주상담 후 대기자 등록)",
    services: "일반관리비에 공용시설 유지비, 화재보험료, 직원 인건비, 세대 청소비 등 포함",
    units: [
      { area: 53.45, deposit: null, single: 1255140, couple: 1355140, singleTotal: 1825140, coupleTotal: 2495140 },
      { area: 57.39, deposit: null, single: 1330200, couple: 1430200, singleTotal: 1900200, coupleTotal: 2570200 },
      { area: 81.79, deposit: null, single: 1795800, couple: 1895800, singleTotal: 2365800, coupleTotal: 3035800 },
      { area: 87.26, deposit: null, single: 1900760, couple: 2000760, singleTotal: 2470760, coupleTotal: 3140760 },
      // 공식 표에 103.14㎡ 2인 식비가 570,000원(1인 금액)으로 적혀 있어 합계도 그대로 옮김 — 시설 확인 필요
      { area: 103.14, deposit: null, single: 2197260, couple: 2297260, singleTotal: 2767260, coupleTotal: 2867260 },
    ],
    meal: { single: 570000, couple: 1140000 },
    mealText: { single: "월 60식 의무 57만 원", couple: "월 60식 의무 114만 원 (2인)" },
    people: { single: "1인", couple: "2인" },
    extra: "세대 난방비, 상하수도비, 급탕비, 전기세, 전화료, TV 수신료(케이블), 룸서빙비, 세대 수리비 등 별도",
    refund: null,
    note: "공식 홈페이지에 입주보증금·매매가는 표시되어 있지 않음. 생활비(관리비+식비)는 매년 소비자물가지수에 따라 바뀔 수 있음",
  },
};

// ---------- 화면용으로 변환 ----------
const SILVER_PRICES = (() => {
  const won = (n) => n.toLocaleString("ko-KR");
  const eok = (n) => {
    const e = Math.floor(n / 1e8), m = Math.round((n % 1e8) / 1e4);
    return [e ? `${e}억` : "", m ? `${m.toLocaleString("ko-KR")}만` : ""].filter(Boolean).join(" ");
  };
  const range = (vals, fmt, suffix) => {
    const v = vals.filter((x) => x != null);
    if (!v.length) return null;
    const lo = Math.min(...v), hi = Math.max(...v);
    return lo === hi ? `${fmt(lo)}${suffix}` : `${fmt(lo)}~${fmt(hi)}${suffix}`;
  };

  function plan(d, mode) {
    const us = d.units.filter((u) => u[mode] != null);
    if (!us.length) return null;
    const meal = d.meal?.[mode];
    const totals = us.map((u) => u[`${mode}Total`] ?? (meal != null ? u[mode] + meal : null));
    return {
      area: `${range(us.map((u) => u.area), (a) => a.toFixed(2), "㎡")} (${us.length}개 타입)`,
      people: d.people?.[mode] ?? null,
      contract: d.contract,
      deposit: range(us.map((u) => u.deposit), eok, " 원"),
      rent: null,
      living: range(us.map((u) => u[mode]), won, "원"),
      meal: d.mealText?.[mode] ?? null,
      mealIncluded: d.meal ? false : null,
      required: totals.every((t) => t != null) ? range(totals, won, "원") : null,
      extra: d.extra,
      refund: d.refund,
      checkedAt: d.checkedAt,
      source: d.source,
      sourceName: d.sourceName,
    };
  }

  const out = {};
  for (const [id, d] of Object.entries(SILVER_PRICE_DATA)) {
    out[id] = {
      single: plan(d, "single"),
      couple: plan(d, "couple"),
      condition: d.condition,
      services: d.services,
      note: d.note,
      checkedAt: d.checkedAt,
      source: d.source,
      sourceName: d.sourceName,
    };
  }
  return out;
})();
