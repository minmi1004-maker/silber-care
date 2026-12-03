// 시설 데이터
// - 실버타운: data-silver.js (공공데이터포털 실제 데이터)
// - 주야간보호·방문요양: 아래 SAMPLE_FACILITIES (가상 예시, 실제 기관과 무관) — 다음 단계에서 공공데이터로 교체 예정

const FACILITY_TYPES = {
  silver: { label: "실버타운", icon: "🏢" },
  daycare: { label: "주야간보호센터", icon: "🚐" },
  homecare: { label: "방문요양센터", icon: "🏠" },
};

const SAMPLE_FACILITIES = [
  {
    id: "f4", name: "온누리 주간보호센터", type: "daycare", region: "서울", district: "노원구",
    priceMin: 15, priceMax: 30, priceUnit: "만원/월(본인부담)", deposit: null,
    grade: "A", capacity: 45, established: 2016,
    tags: ["송영 서비스", "인지 프로그램", "물리치료"],
    desc: "인지 강화 프로그램과 물리치료가 강점인 주야간보호센터입니다.",
  },
  {
    id: "f5", name: "다정한 하루 데이케어", type: "daycare", region: "경기", district: "성남시",
    priceMin: 18, priceMax: 35, priceUnit: "만원/월(본인부담)", deposit: null,
    grade: "A", capacity: 60, established: 2019,
    tags: ["치매 전문", "토요일 운영", "식단 관리"],
    desc: "치매 전문 교육을 받은 요양보호사가 상주하며 토요일에도 운영합니다.",
  },
  {
    id: "f6", name: "새봄 주야간보호센터", type: "daycare", region: "대구", district: "수성구",
    priceMin: 12, priceMax: 25, priceUnit: "만원/월(본인부담)", deposit: null,
    grade: "B", capacity: 35, established: 2014,
    tags: ["송영 서비스", "원예 치료"],
    desc: "소규모로 운영되어 어르신 한 분 한 분께 세심한 관심을 드립니다.",
  },
  {
    id: "f7", name: "꽃길 데이센터", type: "daycare", region: "부산", district: "동래구",
    priceMin: 14, priceMax: 28, priceUnit: "만원/월(본인부담)", deposit: null,
    grade: "B", capacity: 40, established: 2017,
    tags: ["음악 치료", "목욕 서비스"],
    desc: "음악·미술 치료 프로그램과 목욕 서비스를 제공합니다.",
  },
  {
    id: "f8", name: "한마음 방문요양센터", type: "homecare", region: "서울", district: "송파구",
    priceMin: 10, priceMax: 25, priceUnit: "만원/월(본인부담)", deposit: null,
    grade: "A", capacity: 120, established: 2011,
    tags: ["방문목욕", "가족요양 상담", "주말 가능"],
    desc: "10년 넘게 운영한 방문요양센터. 방문목욕과 가족요양 상담을 함께 제공합니다.",
  },
  {
    id: "f9", name: "늘곁에 재가복지센터", type: "homecare", region: "경기", district: "고양시",
    priceMin: 9, priceMax: 22, priceUnit: "만원/월(본인부담)", deposit: null,
    grade: "A", capacity: 90, established: 2016,
    tags: ["방문간호 연계", "요양보호사 매칭"],
    desc: "어르신 성향에 맞춘 요양보호사 매칭을 꼼꼼하게 해드립니다.",
  },
  {
    id: "f10", name: "따뜻한손 방문요양", type: "homecare", region: "인천", district: "연수구",
    priceMin: 8, priceMax: 20, priceUnit: "만원/월(본인부담)", deposit: null,
    grade: "C", capacity: 50, established: 2020,
    tags: ["주말 가능", "남성 요양보호사"],
    desc: "남성 요양보호사 배치가 가능하고 주말 방문도 운영합니다.",
  },
  {
    id: "f11", name: "솔바람 주간보호센터", type: "daycare", region: "인천", district: "부평구",
    priceMin: 13, priceMax: 27, priceUnit: "만원/월(본인부담)", deposit: null,
    grade: "A", capacity: 50, established: 2015,
    tags: ["송영 서비스", "재활 운동"],
    desc: "재활 운동 전문 인력이 상주하는 주간보호센터입니다.",
  },
  {
    id: "f12", name: "도란도란 방문요양센터", type: "homecare", region: "대구", district: "달서구",
    priceMin: 9, priceMax: 21, priceUnit: "만원/월(본인부담)", deposit: null,
    grade: "B", capacity: 70, established: 2013,
    tags: ["방문목욕", "병원 동행"],
    desc: "병원 동행과 방문목욕까지, 집에서 받는 종합 돌봄 서비스.",
  },
].map((f) => ({ ...f, source: "sample" }));

const FACILITIES = [
  ...(typeof SILVER_FACILITIES !== "undefined" ? SILVER_FACILITIES : []),
  ...SAMPLE_FACILITIES,
];

// 예시 후기 (사용자가 작성한 후기는 브라우저 localStorage에 추가로 저장됩니다)
const SEED_REVIEWS = [
  { facilityId: "f4", author: "보호자 최**", relation: "자녀", rating: 5, scores: { facility: 4, staff: 5, program: 5, meal: 4, value: 5 }, text: "선생님들이 정말 친절하세요. 아버지 인지 기능이 유지되는 게 느껴집니다.", date: "2026-11-02" },
  { facilityId: "f4", author: "보호자 정**", relation: "배우자", rating: 4, scores: { facility: 4, staff: 5, program: 4, meal: 3, value: 4 }, text: "송영 시간이 정확해서 좋아요. 식사 메뉴는 조금 단조로운 편.", date: "2026-07-15" },
  { facilityId: "f5", author: "보호자 한**", relation: "자녀", rating: 5, scores: { facility: 5, staff: 5, program: 5, meal: 5, value: 4 }, text: "치매 초기인 어머니를 맡기기 불안했는데 매일 알림장을 보내주셔서 안심돼요.", date: "2026-10-30" },
  { facilityId: "f6", author: "보호자 윤**", relation: "자녀", rating: 3, scores: { facility: 3, staff: 4, program: 3, meal: 3, value: 4 }, text: "선생님들은 좋은데 공간이 조금 좁아요.", date: "2026-06-18" },
  { facilityId: "f8", author: "보호자 강**", relation: "자녀", rating: 5, scores: { facility: 4, staff: 5, program: 4, meal: 4, value: 5 }, text: "요양보호사님이 가족처럼 챙겨주세요. 센터 연락도 빠릅니다.", date: "2026-11-20" },
  { facilityId: "f9", author: "보호자 조**", relation: "자녀", rating: 4, scores: { facility: 4, staff: 4, program: 4, meal: 4, value: 4 }, text: "처음 매칭된 분과 안 맞았는데 바로 바꿔주셨어요.", date: "2026-09-05" },
  { facilityId: "f10", author: "보호자 임**", relation: "배우자", rating: 3, scores: { facility: 3, staff: 3, program: 3, meal: 3, value: 4 }, text: "주말 방문은 좋은데 담당자가 자주 바뀌어요.", date: "2026-05-27" },
  { facilityId: "f11", author: "보호자 오**", relation: "자녀", rating: 5, scores: { facility: 5, staff: 5, program: 5, meal: 4, value: 5 }, text: "재활 운동 덕분에 아버지 걸음이 많이 좋아지셨어요!", date: "2026-10-08" },
];
