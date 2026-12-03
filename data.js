// 시설 데이터
// - 실버타운: data-silver.js (공공데이터포털 「한국사회보장정보원_사회복지시설정보서비스」)
// - 주야간보호·방문요양: data/ltc/*.json (국민건강보험공단 공공데이터, 지역을 고르면 불러옴)

const FACILITY_TYPES = {
  silver: { label: "실버타운", icon: "🏢" },
  daycare: { label: "주야간보호센터", icon: "🚐" },
  homecare: { label: "방문요양센터", icon: "🏠" },
};

const FACILITIES = typeof SILVER_FACILITIES !== "undefined" ? SILVER_FACILITIES : [];
