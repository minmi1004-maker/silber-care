# CLAUDE.md — 시니어 케어 (silber-care)

실버타운과 노인돌봄(방문요양·주야간보호·요양원)을 찾고 비교하는 사이트.
사용자는 주로 **모바일 Claude Code**로 작업하고, 개발자가 아니므로 **설명은 한국어, 쉬운 말로** 한다.

## 작업 규칙
- 빌드 없는 정적 사이트(HTML + 순수 JS + CSS). 프레임워크·번들러를 들이지 않는다.
- 작은 단위로 작업하고, 한 단계가 끝날 때마다 **커밋 + GitHub 푸시**한다 (세션이 언제든 끊길 수 있음).
- `main`에 반영되면 Vercel이 자동 배포한다. 배포 상태는 커밋 status(Vercel)로 확인.
- 커밋 메시지는 한국어로, 무엇을 바꿨는지 한 줄로.
- 작업이 끝나면 아래 "진행 상황"을 갱신한다.

## 구조
| 경로 | 역할 |
|---|---|
| `index.html` | 홈 |
| `silvertown.html` | 실버타운 검색 (1인/부부 비용 비교) |
| `care.html` | 노인돌봄 안내 |
| `homecare.html` / `daycare.html` / `nursinghome.html` | 방문요양 / 주야간보호 / 요양원 검색 |
| `facility.html` | 시설 상세 (`?id=`), 카카오 지도, 건보공단 상세조회, 후기 |
| `grade.html`, `apply.html` | 장기요양등급 안내, 신청·대행 안내 |
| `js/common.js` | 공통(`SH`): 메뉴, 유형 정의, 데이터 로딩, 후기, 카카오 지도 로더 |
| `js/search.js` | 검색·필터·정렬(시·군·구 다중 선택, 유형 탭) |
| `js/compare.js` | 비교 담기·비교하기 |
| `js/facility.js` | 상세 화면 |
| `styles.css` | 전체 디자인 |
| `config.js` | Supabase URL·publishable 키 (공개 가능한 값만) |
| `data-silver.js` | 실버타운 35곳 — **자동 생성, 직접 수정 금지** |
| `data/silver-prices.js` | 실버타운 공식 가격표 (직접 입력, 출처·확인일 필수) |
| `data/ltc/*.json` | 장기요양기관 지역별 데이터(약 2.3만 곳) — **자동 생성** |
| `api/ltc-detail.js` | Vercel 서버 함수: 건보공단 상세조회 API 프록시 (CDN 1일 캐시) |
| `supabase/schema.sql` | 후기 테이블 + RLS(읽기·쓰기만, 수정·삭제 불가) |
| `scripts/` | 데이터 수집·생성 스크립트 (Node, `npm install` 후 실행) |

## 데이터 출처와 갱신
- 실버타운 목록: 공공데이터포털 「한국사회보장정보원_사회복지시설정보서비스」(노인복지주택)
  `node scripts/fetch-facilities.mjs` → `node scripts/build-silver-data.mjs`
- 장기요양기관: 국민건강보험공단 「장기요양기관 시설별 현황」 xlsx + 「평가 결과」 csv
  원본을 `scripts/out/ltc-raw/`에 두고 `node scripts/build-ltc-data.mjs`
- 시설 상세: 건보공단 「장기요양기관 시설별 상세조회 서비스」 → `api/ltc-detail.js`
- 실버타운 가격: 시설 **공식 홈페이지 가격표에서 확인한 값만** 입력. 없는 값은 `null`("시설 확인 필요"로 표시). 추측 금지.

## 키·비밀값
- `DATA_GO_KR_KEY`(공공데이터포털 인증키): Vercel 환경변수 / 로컬은 `scripts/.env`. **절대 커밋 금지.**
- Supabase publishable 키, 카카오 JS 키(`js/common.js`)는 브라우저 공개용이라 코드에 있어도 됨. service_role 키는 넣지 않는다.
- `scripts/out/`, `.env*`, `.vercel`은 `.gitignore` 처리됨.

## 진행 상황 (2026-12-03 기준)
### 완료
- 실버타운 / 노인돌봄 메뉴 구조, 장기요양등급·신청 안내 페이지
- 실버타운 35곳(공공데이터), 장기요양기관 약 2.3만 곳(건보공단, 평가등급 포함)
- 실버타운 15곳 공식 가격표 + 출처·확인일, 1인/부부 비용 비교
- 시·군·구 다중 선택 검색, 유형 탭, 지역순 정렬
- 비교 담기·비교하기 (실버타운 + 노인돌봄)
- 카카오 지도(검색 결과 지도, 상세 위치), 건보공단 상세조회 API 연동
- 후기 Supabase 저장

### 다음 할 일 (우선순위 순)
1. 실버타운 나머지 20곳 공식 가격 입력
2. 후기 관리: 로그인 또는 스팸 방지, 신고 기능
3. 공공데이터 정기 갱신 방법 마련
4. 실제 휴대폰 화면 점검, 상세조회 API 오류 점검
