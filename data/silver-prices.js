// 실버타운 가격표 — 시설 공식 홈페이지의 가격표에서 확인한 값만 넣습니다.
// 원본 숫자(units)를 그대로 옮겨 두고, 화면용 문구(범위)는 아래 build()가 만듭니다.
// 공식 자료에 없는 항목은 null → 화면에 "시설 확인 필요"로 표시됩니다.
//
// units: 평형(타입)별 { area: 면적(기본 ㎡, areaUnit: "평"이면 평), deposit: 입주보증금 (숫자 또는 [최저, 최고]),
//                      rent: 월 임대료(있을 때만), single/couple: 월 생활비(관리비),
//                      singleTotal/coupleTotal: 공식 표에 합계(생활비+식비 등)가 있으면 그 값 }
// meal: { single, couple } 의무 식비(원) — 없으면 null
// mealIncluded: true 이면 월 생활비에 식비가 이미 포함된 시설
// areaLabel / areaText / depositText: 화면 문구를 직접 지정할 때만 사용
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
  // 하이원빌리지 (용산구) — 공식 표 기준일 2026년 1월
  G1824: {
    checkedAt: "2026-12-03",
    source: "https://highwon.kr/?page_id=2089",
    sourceName: "하이원빌리지 공식 홈페이지",
    contract: null,
    condition: null,
    services: null,
    units: [
      { area: 73, deposit: [330000000, 360000000], single: 1145000, couple: null },
      { area: 107, deposit: [430000000, 460000000], single: 1422000, couple: 1605000 },
      { area: 146, deposit: [560000000, 600000000], single: 1748000, couple: 1930000 },
      { area: 155, deposit: [560000000, 600000000], single: 1794000, couple: 1975000 },
      { area: 193, deposit: [710000000, 730000000], single: 2141000, couple: 2326000 },
    ],
    // 공식 표에는 1인 90식 70만 원만 있음 → 부부는 2인분으로 계산
    meal: { single: 700000, couple: 1400000 },
    mealText: { single: "월 90식(1일 3식) 70만 원", couple: "2인분 140만 원 (공식 표는 1인 70만 원만 표기 → 2배로 계산)" },
    people: { single: "1인", couple: "2인 (107㎡ 이상)" },
    extra: "세대별 전기·수도·급탕·냉난방·통신·케이블 시청료 별도 / 냉장고·에어컨·옷장 외 가전·생활용품은 입주자 준비",
    refund: null,
    note: "2026년 1월 기준. 보증금은 층에 따라 다름. 전용면적은 9.7~25.5평. 기본 관리비와 식비는 조정될 수 있음",
  },
  // 더시그넘하우스 (강남구 자곡동) — 공식 가격표 이미지, 정보 기준 2026년 8월 (단위 천원 → 원)
  G3309: {
    checkedAt: "2026-12-03",
    source: "http://www.signumhaus.com/main/newpage.php?f_id=entry_01",
    sourceName: "더시그넘하우스 공식 홈페이지",
    contract: "4년 단위 재계약 (전세보증금 + 월 생활비)",
    condition: "단독취사 등 독립된 생활이 가능한 만 60세 이상 (배우자는 60세 미만도 가능)",
    services: "일반관리비에 직원 인건비, 공용시설 유지비, 소모품비, 화재보험료, 세대 청소비 포함",
    areaUnit: "평",
    areaLabel: "임대(계약)면적",
    units: [
      ["B", 22.85, 440, 460, 1502, null],
      ["C", 30.73, 560, 660, 1846, 2137],
      ["D", 33.07, 670, 680, 1976, 2266],
      ["E", 35.61, 730, 750, 2084, 2377],
      ["F", 36.10, 730, 740, 2082, 2374],
      ["G", 42.38, 870, 900, 2717, 2717],
      ["H", 48.20, 1030, 1050, 2969, 2969],
      ["I", 48.13, 1030, 1050, 2950, 2950],
      ["J", 48.14, 1030, 1050, 2966, 2966],
      ["K", 48.93, 1050, 1070, 2999, 2999],
      ["L", 49.54, 1070, 1090, 3026, 3026],
    ].map(([, area, lo, hi, s, c]) => ({ area, deposit: [lo * 1e6, hi * 1e6], single: s * 1000, couple: c == null ? null : c * 1000 })),
    meal: { single: 720000, couple: 1440000 },
    mealText: { single: "월 60식 의무 72만 원", couple: "월 60식 의무 144만 원 (2인)" },
    people: { single: "1인", couple: "2인 (B타입 제외)" },
    extra: "세대 난방비, 상하수도비, 전기세, 전화료, TV 수신료, 룸서비스 비용 등 별도",
    refund: "최소 거주 2년 이후 이주 시 보증금 전액 반환 (세대별 1순위 전세권 설정)",
    note: "가격 정보 기준 2026년 8월. G타입 이상은 1인·2인 관리비가 같음. 보증금을 낮추는 저보증금 방식도 있음(상담). 월 생활비는 매년 물가 상승률에 따라 인상",
  },
  // 더시그넘하우스 청라 (인천 서해구) — 일반 세대 기준 (단위 천원 → 원)
  C0608394336: {
    checkedAt: "2026-12-03",
    source: "https://cheongna.signumhaus.com/newpage/newpage.php?f_id=surroundings",
    sourceName: "더시그넘하우스 청라 공식 홈페이지",
    contract: null,
    condition: null,
    services: "일반관리비에 공용시설 유지관리비, 화재보험료, 세대 청소(주 2회) 등 포함",
    areaUnit: "평",
    areaLabel: "계약면적",
    units: [
      ["A1", 21.6, 335000, 1411, 1711],
      ["AA", 43.6, 670000, 2822, 2822],
      ["B1", 26.7, 434000, 1735, 2035],
      ["B2", 29.3, 482000, 1897, 2197],
      ["C", 30.3, 491000, 1965, 2265],
      ["D", 43.7, 732000, 3151, 3151],
      ["E", 45.2, 732000, 3247, 3247],
      ["F", 58.4, 900000, 4105, 4105],
      ["G", 30.1, 464000, 1952, 2252],
      ["H", 35.2, 543000, 2284, 2584],
      ["I", 32.5, 510000, 2108, 2408],
      ["J", 64.8, 990000, 4517, 4517],
      ["PH", 87.6, 1770000, 6785, 6785],
    ].map(([, area, dep, s, c]) => ({ area, deposit: dep * 1000, single: s * 1000, couple: c * 1000 })),
    // 공식 표기: 1인 월 60식 의무 (2026년 1식 12,000원) → 부부는 2인분으로 계산
    meal: { single: 720000, couple: 1440000 },
    mealText: { single: "1인 월 60식 의무 72만 원 (1식 12,000원)", couple: "2인분 144만 원 (1인 60식 의무 기준으로 계산)" },
    people: { single: "1인", couple: "2인" },
    extra: "수도광열비는 세대별 사용량만큼 실비 정산",
    refund: null,
    note: "일반 세대 기준. 저보증금(5천만·1억·2억 원)을 고르면 월 생활비가 달라짐(상담). 일부 큰 타입은 1인·2인 관리비가 같게 표기됨. 일반관리비·식비는 매년 변동 가능",
  },
  // 마리스텔라 (인천 서해구) — 보증금 2025.3.1, 월 생활비 2026.3.1 기준
  G0807: {
    checkedAt: "2026-12-03",
    source: "https://www.marisstella.or.kr/page/page69",
    sourceName: "마리스텔라 공식 홈페이지",
    contract: "3년 계약 (계약금은 보증금의 10%)",
    condition: null,
    services: "월 생활비에 부대시설 사용료, 세대 청소 서비스, 공용시설 관리비 등 포함",
    units: [
      { area: 77.77, deposit: 250000000, rent: 346500, single: 1074000, couple: 1307300, singleTotal: 1798500, coupleTotal: 2409800 },
      { area: 117.95, deposit: 364000000, rent: 485100, single: 1602000, couple: 1872700, singleTotal: 2465100, coupleTotal: 3113800 },
    ],
    meal: { single: 378000, couple: 756000 },
    mealText: { single: "월 45식 의무 37만 8천 원 (초과 시 1식 8,400원)", couple: "월 45식 의무 75만 6천 원 (2인)" },
    people: { single: "1인", couple: "2인" },
    extra: "세대 전기·수도·급탕·난방 요금은 사용량만큼 별도",
    refund: "위약금 보증금의 5% (3년 계약은 2년 이상 거주 시 면제) / 계약 체결 후 계약금은 반환되지 않음",
    note: "월 필수 부담액 = 월 임대료 + 월 생활비 + 식사비. 월 임대료와 식사비는 부가세 포함. 보증금·생활비는 물가 상승률 등에 따라 인상될 수 있음",
  },
  // 노블레스타워 (성북구 종암동) — 공식 가격표 이미지
  G2642: {
    checkedAt: "2026-12-03",
    source: "https://n-tower.co.kr/index.php?module=Html&action=SiteComp&sSubNo=5",
    sourceName: "노블레스타워 공식 홈페이지",
    contract: null,
    condition: "만 60세 이상, 독립적인 생활이 가능한 분 (부부는 한 분만 60세 이상이면 가능)",
    services: null,
    areaLabel: "계약면적",
    units: [
      { area: 60.01, deposit: 330000000, single: 1385000, couple: null, singleTotal: 1812500 },
      { area: 63.08, deposit: [350000000, 360000000], single: 1424000, couple: null, singleTotal: 1851500 },
      { area: 69.9, deposit: 400000000, single: 1499000, couple: 1959000, singleTotal: 1926500, coupleTotal: 2814000 },
      { area: 72.99, deposit: [420000000, 450000000], single: 1541000, couple: 2001000, singleTotal: 1968500, coupleTotal: 2856000 },
      { area: 108.72, deposit: 520000000, single: 1877000, couple: 2337000, singleTotal: 2304500, coupleTotal: 3192000 },
      { area: 120.4, deposit: 550000000, single: 1941000, couple: 2401000, singleTotal: 2368500, coupleTotal: 3256000 },
      { area: 127.03, deposit: 630000000, single: 2000000, couple: 2460000, singleTotal: 2427500, coupleTotal: 3315000 },
      { area: 146.85, deposit: 700000000, single: 2198000, couple: 2658000, singleTotal: 2625500, coupleTotal: 3513000 },
    ],
    meal: { single: 427500, couple: 855000 },
    mealText: { single: "월 45식 의무 42만 7,500원 (1식 9,500원, VAT 포함)", couple: "월 45식 의무 85만 5,000원 (2인)" },
    people: { single: "1인", couple: "2인 (69.90㎡ 이상)" },
    extra: "난방비, 상하수도 요금, 전기세, TV 시청료 등 별도",
    refund: "임대기간 종료 시 보증금 전액 반환 (전세권 설정)",
    note: "같은 평형도 타입(S)에 따라 보증금이 다름. 관리비는 노인복지법 시설비 기준과 기본 운영 서비스를 반영한 금액",
  },
  // 유당마을 (수원시 장안구) — 월 생활비에 90식 포함
  G2620: {
    checkedAt: "2026-12-03",
    source: "https://www.yudang.co.kr/html/silvertown_01.php",
    sourceName: "유당마을 공식 홈페이지",
    contract: "3년 계약 (이후 자동 연장), 계약금은 보증금의 10%",
    condition: "만 60세 이상, 신체·정신적으로 건강해 독립 생활이 가능한 분",
    services: null,
    areaUnit: "평",
    areaLabel: "공급평형",
    mealIncluded: true,
    units: [
      { area: 20, deposit: [220000000, 248000000], single: 2440000, couple: 3780000 }, // 신관
      { area: 25, deposit: 260000000, single: 2495000, couple: 3870000 },
      { area: 27, deposit: [318000000, 330000000], single: 2520000, couple: 3910000 },
      { area: 30, deposit: [355000000, 365000000], single: null, couple: 4050000 },
      { area: 42, deposit: [430000000, 483000000], single: null, couple: 4240000 },
      { area: 15, deposit: [165000000, 175000000], single: 2350000, couple: null }, // 본관
      { area: 24, deposit: [250000000, 280000000], single: 2490000, couple: 3850000 },
      { area: 30, deposit: 330000000, single: null, couple: 4030000 },
      { area: 35, deposit: 370000000, single: null, couple: 4110000 },
    ],
    meal: null,
    mealText: { single: "월 생활비에 90식 포함", couple: "월 생활비에 90식 포함 (2인)" },
    people: { single: "1인 (27평 이하)", couple: "2인 (20평 이상)" },
    extra: null,
    refund: "위약금: 1년 이내 퇴소 시 보증금의 2%, 1~3년 이내 퇴소 시 5%",
    note: "신관·본관 가격을 함께 표시. 본관 15평은 인원 구분 없이 2,350,000원으로 표기돼 있어 1인으로 분류",
  },
  // 동해약천온천실버타운 (강원 동해시)
  A3957: {
    checkedAt: "2026-12-03",
    source: "http://donghaesilver.com/h/b2736/home.php?go=page&num=131",
    sourceName: "동해약천온천실버타운 공식 홈페이지",
    contract: "입주형 1~2년 계약",
    condition: "만 60세 이상, 독립 생활이 가능한 분",
    services: "부대시설: 물리치료실, 간호사실, 온천탕, 세탁실, 헬스클럽, 실외 수영장, 파크골프장 등",
    units: [
      { area: 69.42, deposit: 130000000, single: 1400000, couple: null },
      { area: 76.66, deposit: 150000000, single: 1500000, couple: 2000000 },
      { area: 138.9, deposit: 250000000, single: null, couple: 2200000 },
    ],
    meal: null,
    mealText: null,
    people: { single: "1인 (69.42㎡·76.66㎡)", couple: "2인 (76.66㎡ 이상)" },
    extra: null,
    refund: "입주 1~2년 이내 퇴소 시 위약금 10% 공제",
    note: "공식 표의 '월 이용료(관리비 포함)' 금액. 식비 포함 여부는 표기되어 있지 않아 월 필수 부담액은 비워 둠",
  },
  // 생명의빛홈타운 (가평군)
  P2128: {
    checkedAt: "2026-12-03",
    source: "https://xn--v42b63e8sc68inxa362bg9i.com/1387443247",
    sourceName: "생명의빛홈타운 공식 홈페이지",
    contract: null,
    condition: null,
    services: "월 관리비에 직원 인건비, 시설·서비스 프로그램 이용료, 시설 유지비, 안전 관리비, 제세공과금 등 포함",
    units: [
      { area: 60.84, deposit: 105000000, single: 650000, couple: 700000 }, // A타입 1층
      { area: 60.84, deposit: 120000000, single: 650000, couple: 700000 }, // B타입 2~3층
    ],
    // 공식 표기: 1식 8,000원, 1인 월 22식 의무 → 부부는 2인분으로 계산
    meal: { single: 176000, couple: 352000 },
    mealText: { single: "1인 월 22식 의무 17만 6천 원 (1식 8,000원)", couple: "2인분 35만 2천 원 (1인 22식 의무 기준으로 계산)" },
    people: { single: "1인", couple: "2인" },
    extra: "세대별 공과금 별도 / 추가 식사(자유식) 1식 8,000원",
    refund: "입주보증금은 퇴거 시 반환",
    note: "A타입(1층) 보증금 1억 500만 원, B타입(2~3층) 1억 2,000만 원. 보증금·관리비·식비는 매년 물가·인건비를 반영해 조정될 수 있음",
  },
  // 수동시니어타운 (남양주시) — '나' 요금제(생활유지비 + 의무식대 월납) 기준
  A7797: {
    checkedAt: "2026-12-03",
    source: "http://sudong.org/main/theme/sudong/sub/s3_1.php",
    sourceName: "수동시니어타운 공식 홈페이지",
    contract: "5년 단위 계약 (계약기간 조정 가능)",
    condition: null,
    services: "생활유지비에 시설관리비, 시설이용료 포함",
    areaUnit: "평",
    units: [
      { area: 16, deposit: [10000000, 50000000], single: 700000, couple: 800000 },
      { area: 32, deposit: 100000000, single: 1100000, couple: 1200000 },
    ],
    meal: { single: 500000, couple: 1000000 },
    mealText: { single: "월 의무 식대 50만 원 (1식 7,000원)", couple: "월 의무 식대 100만 원 (2인)" },
    people: { single: "1인", couple: "2인" },
    extra: "세대 공과금(도시가스·전기·수도), 실내 청소·개인 세탁·목욕 서비스 별도",
    refund: "계약기간 내 퇴거 시 위약금 16평 200만 원, 32평 400만 원",
    note: "의무식 포함 요금제 기준. 식사 없이 생활유지비만 내는 요금제(1인 월 70만 원·2인 80만 원, 5년 선납 가능)도 있음. 보증금은 방향·층에 따라 다름",
  },
  // 과학기술인공제회 사이언스빌리지 (대전 유성구) — 기본형, 2026년 7월~ 기준 (보증금 단위 천원 → 원)
  G6198: {
    checkedAt: "2026-12-03",
    source: "https://www.sciencevillage.or.kr/movein/cost",
    sourceName: "사이언스빌리지 공식 홈페이지",
    contract: null,
    condition: "과학기술인공제회 회원 기준 금액 (일반인은 입주보증금만 10% 높음)",
    services: "일반관리비에 직원 인건비, 시설·서비스 이용료, 시설 유지비, 제세공과, 청소료 등 포함",
    areaLabel: "계약면적",
    units: [
      ["A-1", 134.89, 186679, 198227, 1300750, 1520260],
      ["A-1(서향)", 134.89, 166210, 176707, 1239490, 1447770],
      ["A-2", 131.9, 182561, 193854, 1273180, 1491680],
      ["A-3", 133.12, 184254, 195652, 1284410, 1503930],
      ["A-4", 130.03, 179954, 191086, 1254800, 1474320],
      ["A-5", 133.65, 184985, 196430, 1289520, 1509030],
      ["B-1", 81.72, 113106, 120101, 787190, 1006700],
      ["B-2", 80.25, 111091, 117964, 774930, 993430],
      ["B-2(서향)", 80.25, 96829, 103076, 738180, 946460],
      ["B-3", 79.46, 109994, 116798, 766770, 986280],
      ["B-3(서향)", 79.46, 96902, 103088, 731030, 939320],
    ].map(([, area, lo, hi, single, couple]) => ({ area, deposit: [lo * 1000, hi * 1000], single, couple })),
    meal: { single: 540000, couple: 1080000 },
    mealText: { single: "1인 월 60식 의무 54만 원 (1식 9,000원)", couple: "월 60식 의무 108만 원 (2인)" },
    people: { single: "1인", couple: "2인" },
    extra: "세대 난방비, 전기료, 상하수도료, 인터넷, TV 수신료 등 실비 별도",
    refund: "입주보증금은 퇴소 시 반환, 계약기간 동안 변동 없음",
    note: "기본형(2026년 7월~) 기준. 보증금을 5천만 원 단위로 더 내면 일반관리비가 할인되는 '보증금 증액형'도 있음. 일반관리비·식비는 매년 조정될 수 있음",
  },
  // 청심빌리지 (가평군) — 공식 표의 월 비용 합계(생활비+식비+공과금)를 그대로 옮김 (단위 천원 → 원)
  A4108: {
    checkedAt: "2026-12-03",
    source: "http://www.csvillage.com/move_in/cost",
    sourceName: "청심빌리지 공식 홈페이지",
    contract: "1개월 단위(보증금 없음) 또는 1~3년(보증금 있음) 중 선택",
    condition: null,
    services: null,
    areaUnit: "평",
    areaText: { single: "22평 (실평수 10평)", couple: "22평 (실평수 10평) · 34평 (실평수 15평)" },
    depositText: { single: "없음 (1개월 계약) / 1억 원 (1~3년 계약)", couple: "없음 (1개월 계약) / 1억~2억 원 (1~3년 계약)" },
    mealIncluded: false,
    units: [
      // 부부 생활비 = 1인 생활비 + 1인 추가 월 20만 원 (공식 안내)
      { area: 22, deposit: 0, single: 1450000, couple: 1650000, singleTotal: 2300000, coupleTotal: 3300000 },
      { area: 22, deposit: 100000000, single: 1210000, couple: 1410000, singleTotal: 2057000, coupleTotal: 3004000 },
      { area: 34, deposit: 0, single: null, couple: 2000000, coupleTotal: 3700000 },
      { area: 34, deposit: 200000000, single: null, couple: 1780000, coupleTotal: 3424000 },
    ],
    meal: null,
    mealText: {
      single: "표의 식비 74만 7천 원 (90식 기준) / 안내문: 1식 9,000원, 의무 월 60식 54만 원",
      couple: "표의 식비 74만 7천 원 (90식 기준) / 안내문: 1식 9,000원, 의무 월 60식 54만 원",
    },
    people: { single: "1인 (22평)", couple: "2인" },
    extra: "공과금 22평 월 10만 원, 34평 월 15만 원 (월 필수 부담액에 포함)",
    refund: null,
    note: "월 필수 부담액은 공식 표의 월 비용 합계(생활비+식비+공과금). 같은 페이지에 식비 기준이 다르게 적혀 있어(표 747천 원·90식 / 안내문 의무 60식 54만 원) 시설 확인 필요",
  },
};

// ---------- 화면용으로 변환 ----------
const SILVER_PRICES = (() => {
  const won = (n) => n.toLocaleString("ko-KR");
  const eok = (n) => {
    if (n === 0) return "없음";
    const e = Math.floor(n / 1e8), m = Math.round((n % 1e8) / 1e4);
    return [e ? `${e}억` : "", m ? `${m.toLocaleString("ko-KR")}만` : ""].filter(Boolean).join(" ");
  };
  // vals 안에 [최저, 최고] 배열이 섞여 있어도 됨
  const range = (vals, fmt, suffix) => {
    const v = vals.flat().filter((x) => x != null);
    if (!v.length) return null;
    const lo = Math.min(...v), hi = Math.max(...v);
    return lo === hi ? `${fmt(lo)}${suffix}` : `${fmt(lo)}~${fmt(hi)}${suffix}`;
  };

  function plan(d, mode) {
    const us = (d.units || []).filter((u) => u[mode] != null);
    if (!us.length) return null;
    const meal = d.meal?.[mode];
    const included = d.mealIncluded === true;
    const totals = us.map((u) => u[`${mode}Total`] ??
      (included ? u[mode] + (u.rent ?? 0) : meal != null ? u[mode] + (u.rent ?? 0) + meal : null));
    const unit = d.areaUnit || "㎡";
    const fmtArea = unit === "평" ? (a) => String(a) : (a) => a.toFixed(2);
    const areaRange = range(us.map((u) => u.area), fmtArea, unit);
    return {
      area: d.areaText?.[mode] ?? `${d.areaLabel ? `${d.areaLabel} ` : ""}${areaRange} (${us.length}개 타입)`,
      people: d.people?.[mode] ?? null,
      contract: d.contract,
      deposit: d.depositText?.[mode] ?? range(us.map((u) => u.deposit), eok, " 원"),
      // 공식 가격표에 월 임대료 항목이 없으면 "별도 표기 없음"
      rent: range(us.map((u) => u.rent), won, "원") ?? "별도 표기 없음",
      living: range(us.map((u) => u[mode]), won, "원"),
      meal: d.mealText?.[mode] ?? null,
      mealIncluded: included ? true : d.meal || d.mealIncluded === false ? false : null,
      required: totals.every((t) => t != null) ? range(totals, won, "원") : null,
      extra: d.extra,
      refund: d.refund,
      checkedAt: d.checkedAt,
      source: d.source,
      sourceName: d.sourceName,
    };
  }

  // 가격표 하나를 화면용으로 바꿔요 (관리자 페이지에서 입력한 가격표에도 같은 방식을 써요)
  // 관리자 페이지에서 "사이트 화면 그대로" 입력한 가격표 (format: "display") — 적은 문구를 그대로 보여줘요
  const DISPLAY_KEYS = ["area", "people", "deposit", "rent", "living", "required", "meal"];
  function display(d) {
    const t = (v) => (typeof v === "string" && v.trim() ? v.trim() : null);
    const url = (v) => (/^https?:\/\//i.test(t(v) || "") ? t(v) : null); // 링크는 http(s) 주소만
    const side = (m) => {
      if (!d[m]) return null;
      const o = {};
      for (const k of DISPLAY_KEYS) o[k] = t(d[m][k]);
      return {
        ...o,
        contract: t(d.contract),
        mealIncluded: typeof d.mealIncluded === "boolean" ? d.mealIncluded : null,
        extra: t(d.extra),
        refund: t(d.refund),
        checkedAt: t(d.checkedAt),
        source: url(d.source),
        sourceName: t(d.sourceName),
      };
    };
    return {
      single: side("single"),
      couple: side("couple"),
      condition: t(d.condition),
      services: t(d.services),
      note: t(d.note),
      checkedAt: t(d.checkedAt),
      source: url(d.source),
      sourceName: t(d.sourceName),
    };
  }

  function build(d) {
    if (d && d.format === "display") return display(d);
    return {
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
  window.buildSilverPrice = build;

  const out = {};
  for (const [id, d] of Object.entries(SILVER_PRICE_DATA)) out[id] = build(d);
  return out;
})();
