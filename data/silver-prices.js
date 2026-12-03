// 실버타운 가격표 (직접 확인한 값만 입력)
// 시설 ID(data-silver.js 의 id)별로 1인(single)·부부(couple) 조건을 적습니다.
// 모르는 항목은 빼거나 null 로 두면 화면에 "시설 확인 필요"로 표시됩니다.
//
// 예시 형식 (실제 값이 아님):
// "A0000": {
//   single: {
//     area: "전용 49㎡", people: "1인", contract: "임대(보증금+월세)",
//     deposit: "3억 원", rent: "없음", living: "월 150만 원", meal: "월 30식 의무",
//     mealIncluded: false,          // 생활비에 식비 포함 여부
//     required: "월 210만 원",       // 월 필수 부담액 (생활비 + 의무식비 등)
//     extra: "관리비·전기료 별도", refund: "퇴거 시 전액 반환",
//     checkedAt: "2026-12-01", source: "시설 공식 가격표"
//   },
//   couple: { ... }
// }
const SILVER_PRICES = {};
