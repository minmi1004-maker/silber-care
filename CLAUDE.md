# CLAUDE.md — 시니어 케어 (silber-care)

실버타운과 노인돌봄(방문요양·주야간보호·요양원)을 찾고 비교하고, 간병인을 연결하는 사이트.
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
| `grade.html`, `apply.html` | 장기요양등급 안내(인정점수·판정기준 표, 등급별 이용 가능한 급여 표 — 사용자 제공 2026-12-04), 신청·대행 안내 |
| `admin.html` + `js/admin.js` | 관리자 페이지 (noindex, 메뉴에 링크 없음, 주소로 직접 접속). 현황·신고 후기 처리·전체 후기·회원 탈퇴 처리 |
| `js/admin-contacts.js` | 관리자 > 시설 모으기 탭(`AdminContacts`): 연락처 한 곳 추가·붙여넣기로 여러 곳, 상태 거르기, 수신 동의 체크, 초대 메일 보내기 |
| `unsubscribe.html` | 시설 초대(광고) 메일 수신 거부 (`?t=토큰`, 버튼을 눌러야 처리) |
| `js/admin-facility.js` | 시설 정보 입력 화면: 관리자 > 시설 정보 탭(모든 시설) + 마이페이지 > 시설 정보(담당자, `ctx.facilities`로 내 시설만, 출처는 항상 "업체 제공", 담당자 지정·전체 삭제 없음) |
| `mypage.html` + `js/mypage.js` | 마이페이지 (상단 메뉴, noindex): 탭 `#inquiries` 내 문의 / `#partner` 받은 문의(담당자) 또는 담당자 신청 / `#facility` 시설 정보 수정(담당자만) / `#account` 내 정보·로그아웃·관리자 페이지 링크 |
| `js/partner.js` | `Partner`: 담당자 받은 문의 목록·답변(`renderInbox`), 담당자 아니면 신청 화면(`renderApply`) |
| `inquiries.html`, `partner.html` | 옛 주소 → 마이페이지로 자동 이동 (예전 메일 링크용) |
| `js/partner-apply.js` | 시설 담당자 신청 양식(시설 선택·신청자 정보·사업자등록증 첨부·필수 동의 3개), 내 신청 내역 |
| `partner-terms.html` | 시설 담당자 약관 (버전 2026-12-04, 허위 신청 책임·회사 책임 제한·고객 정보 보호). 바꾸면 `PartnerApply.TERMS_VERSION`도 올릴 것 |
| `js/inquiry.js` | 문의 공통(`Inquiry`): 남기기·목록·대화 카드·답변·로그인 버튼 |
| `privacy.html` | 개인정보처리방침 (운영: 브레인메디, 책임자 이영섭, 푸터에 링크). 수집 항목·위탁 업체가 바뀌면 함께 고칠 것 |
| `caregiving.html` | 간병 안내 (상단 메뉴 "간병"): 이용 순서, 간병 형태, 간호·간병통합서비스, 회사는 연결만 한다는 안내 |
| `care-request.html` + `js/care-request.js` | 보호자 간병 요청서 (장소·기간·형태·환자 상태·연락처, 약관·민감정보 동의 2개). `?id=번호`면 내 요청 고치기 |
| `care-jobs.html` + `js/care-jobs.js` | 간병인: 등록 신청(자격증·신분 서류 첨부, 동의 3개) → 심사 중 → 승인 후 탭 `#jobs` 간병 일감·지원 / `#mine` 내 지원(선택되면 보호자 연락처) / `#profile` 내 정보(새 일감 메일 켜기·끄기, 받은 후기) |
| `js/care.js` | 간병 공통(`Care`): 선택지 이름, 요청 표, 간병인 소개, 칩 선택(`picks`) |
| `care-terms.html` | 간병 서비스 이용약관 (버전 2026-12-04, 회사는 연결만·계약 당사자 아님). 바꾸면 `Care.TERMS_VERSION`도 올릴 것 |
| `js/common.js` | 공통(`SH`): 메뉴, 유형 정의, 데이터 로딩, 후기, 카카오 지도 로더 |
| `js/search.js` | 검색·필터·정렬(시·군·구 다중 선택, 유형 탭, 시·도 지도 선택 연결, 시설 이름·주소 검색 `?q=` — 지역 없이 검색하면 전국) |
| `js/kr-map.js` + `js/kr-map-data.js` | 시·도 지도 선택(`KrMap.mount`): 마우스 올리면 색 바뀜 + 지역 이름·시설 수 표시, 누르면 시·도 선택(다시 누르면 해제), 시설 없는 지역은 흐리게. 지도 모양은 MapSVG(CC BY 4.0, 출처 표시 필수) |
| `js/vacancy.js` | 빈자리 정보(`Vacancy`): 상세 카드(`card`), 검색 결과 표시(`badge`), 입력 화면(`editor` — 마이페이지 [빈자리] 탭·관리자 [시설 정보]), 14일 지나면 "오래됨"·30일 지나면 "정보 없음" |
| `js/compare.js` | 비교 담기·비교하기 |
| `js/facility.js` | 상세 화면 |
| `styles.css` | 전체 디자인 — Figma 「시니어 케어 \| 반응형 웹 디자인」 기준(베이지·갈색, 카드 둥글기 14px, 버튼 9px, Pretendard, 데스크톱 본문 폭 1216px / 760px 이하 모바일 ☰ 메뉴). 색은 맨 위 `:root` 변수로 관리 |
| `img/hero.jpg`, `img/hero-900.jpg` | 홈 메인 사진·노인돌봄/간병 안내 배너 (Figma 「에셋 · 메인 영상 포스터」를 JPG로 줄임) |
| `config.js` | Supabase URL·publishable 키 (공개 가능한 값만) |
| `data-silver.js` | 실버타운 35곳 — **자동 생성, 직접 수정 금지** |
| `data/silver-prices.js` | 실버타운 공식 가격표 (직접 입력, 출처·확인일 필수). `window.buildSilverPrice(d)`로 화면용 변환 — 관리자 입력 가격표(`format: "display"`, 문구 그대로)도 같은 함수 사용 |
| `data/ltc/*.json` | 장기요양기관 지역별 데이터(약 2.3만 곳) — **자동 생성** |
| `api/ltc-detail.js` | Vercel 서버 함수: 건보공단 상세조회 API 프록시 (CDN 1일 캐시) |
| `supabase/schema.sql` | 후기 테이블 (1단계) |
| `supabase/02-login-spam-report.sql` | 로그인 후기·스팸 방지·신고 (2단계, schema.sql 다음에 실행) |
| `supabase/04-facility-info.sql` | 시설 정보 표(`facility_info`: 누구나 읽기, 관리자만 쓰기) + 사진 보관함(Storage `facility-photos`) (4단계) |
| `supabase/05-inquiries.sql` | 문의하기: `facility_managers`(시설 담당자), `inquiries`·`inquiry_messages`, `inquiry_create`·`inquiry_reply`, `admin_set_manager`·`admin_list_managers`, `admin_stats`에 문의 숫자 (5단계) |
| `supabase/06-inquiry-contact-notify.sql` | 문의 연락처·이메일 칸, 새 `inquiry_create`(8칸), 알림: `private.settings`(알림 주소·비밀번호) + `inquiry_messages` 트리거 → pg_net 으로 `/api/notify` 호출 (6단계) |
| `supabase/07-manager-applications.sql` | 담당자 신청 `manager_applications`, 비공개 Storage `manager-docs`(본인 폴더·관리자만), `manager_apply`, `admin_decide_application`(승인 → `facility_managers`), `admin_stats` 신청 수, 신청·심사 알림 메일(`private.send_notify`) (7단계) |
| `supabase/09-manager-facility-edit.sql` | 시설 담당자가 자기 시설 `facility_info`·사진(`facility-photos/{시설번호}/`) 쓰기, 담당자 저장 시 출처 "업체 제공" 강제, 수정 기록 `facility_info_history`(관리자만 읽기) (9단계) |
| `supabase/10-application-retention.sql` | 담당자 신청 보관 기간: `ended_at`(담당 해제 시각, `facility_managers` 트리거로 자동 기록), `admin_retention_targets`(지울 목록: 기간 지난 신청 + 주인 없는 파일), `admin_purge_applications` (10단계) |
| `supabase/11-caregiving.sql` | 간병 매칭: `caregivers`(심사)·`care_requests`·`care_proposals`, 비공개 Storage `caregiver-docs`, 함수 `caregiver_apply/update`, `admin_decide_caregiver`, `care_request_create`, `care_jobs`(연락처·병원 이름 뺌), `care_propose/withdraw`, `care_my_proposals`, `care_request_proposals`(이름 일부만), `care_accept`(서로 연락처 공개), `care_request_set_status`, 알림 메일, `admin_stats` 간병 숫자 (11단계) |
| `supabase/12-caregiving-2.sql` | 간병 2단계: `care_reviews`(완료된 간병만, 요청당 1개)·`care_review_create`·`care_caregiver_reviews`·`admin_care_review_action`, `care_request_proposals`에 평점, `care_request_update`(찾는 중일 때만), `caregivers.notify_jobs` + 8칸 `caregiver_update`, 새 요청 → 맞는 간병인 최대 30명 알림(`care_new_job`), 반려 간병인 1년 뒤 파기(`admin_caregiver_retention_targets`·`admin_purge_caregivers`) (12단계) |
| `supabase/13-vacancy.sql` | 빈자리 `facility_vacancy`(누구나 읽기, 관리자·그 시설 담당자만 쓰기). 상태 open/wait/full, 요양원 여·남 빈자리, 주야간 빈자리, 실버타운 1인·부부 세대, 대기 인원·예상 기간·한 줄 안내. 확인 시각 `checked_at`은 트리거가 DB 시계로 기록 (13단계) |
| `supabase/14-vacancy-alerts.sql` | 빈자리 알림 `vacancy_alerts`(본인만, 시설 알림 또는 시·도+종류 지역 알림, 1인 30개), "가능"으로 바뀌면 메일(`vacancy_open`), `vacancy_alert_counts`(담당자·관리자에게 기다리는 사람 수), `facility_managers.notify_vacancy`·`manager_set_notify_vacancy`, 매주 확인 메일 `private.vacancy_weekly`(pg_cron 월 10시, 6개월 지난 알림 삭제) (14단계) |
| `supabase/15-facility-contacts.sql` | 시설 모으기: `facility_contacts`(관리자만, 이메일·전화·수신 동의), `admin_facility_contacts`(담당자 있음·신청 중 표시), `admin_send_invites`(동의한 곳만, 담당자 있는 곳·30일 안 보낸 곳 제외, 한 번 50곳·하루 200통), `facility_contact_optout`(로그인 없이 수신 거부), 매주 정리 `private.facility_contacts_cleanup` (15단계) |
| `supabase/08-notify-timeout.sql` | 알림 요청 기다리는 시간 5초 → 20초 (`private.send_notify` 공통 함수로 통일) (8단계) |
| `api/notify.js` | Vercel 서버 함수: 문의 알림 메일 발송(Gmail SMTP, nodemailer). 환경변수 `NOTIFY_SECRET`·`GMAIL_USER`·`GMAIL_APP_PASSWORD` |
| `package.json` | 서버 함수용 패키지(nodemailer)만. 사이트는 빌드 없음 |
| `supabase/03-admin.sql` | 관리자 명단(`admins`)·`is_admin()`·관리자 함수(`admin_stats`, `admin_review_action`, `admin_list_users`, `admin_delete_user`), 후기에 시설 이름·지역 저장 (3단계) |
| `js/vendor/supabase-js-*.js` | Supabase 브라우저 라이브러리 (로그인용, 시설 상세에서만 불러옴) |
| `scripts/` | 데이터 수집·생성 스크립트 (Node, `npm install` 후 실행) |

## 데이터 출처와 갱신
- 실버타운 목록: 공공데이터포털 「한국사회보장정보원_사회복지시설정보서비스」(노인복지주택)
  `node scripts/fetch-facilities.mjs` → `node scripts/build-silver-data.mjs`
- 장기요양기관: 국민건강보험공단 「장기요양기관 시설별 현황」(data.go.kr 15124763, 반기 갱신) xlsx + 「평가 결과」(15104801) csv
  `node scripts/download-ltc.mjs`(자동 다운로드, 키 불필요) → `node scripts/build-ltc-data.mjs`
- **자동 갱신**: `.github/workflows/update-data.yml` — 매달 2일 04:23(한국시간) GitHub 서버에서 위 스크립트 실행 →
  `scripts/check-data.mjs` 점검(장기요양 10%·실버타운 20% 넘게 줄면 실패 = 반영 안 함, 날짜만 바뀌면 되돌림) → 바뀐 게 있으면 main 커밋 → Vercel 배포.
  실버타운은 GitHub 저장소 Secret `DATA_GO_KR_KEY`가 있어야 실행(없으면 건너뜀). 바로 실행: GitHub > Actions > 공공데이터 갱신 > Run workflow
  ⚠ 이 작업 환경(Claude)에서는 data.go.kr 접속이 막혀 있음. main 에 봇 커밋이 생길 수 있으니 작업 브랜치는 push 전에 main 을 먼저 merge
- 시설 상세: 건보공단 「장기요양기관 시설별 상세조회 서비스」 → `api/ltc-detail.js`
- 실버타운 가격: 시설 **공식 홈페이지 가격표에서 확인한 값만** 입력. 없는 값은 `null`("시설 확인 필요"로 표시). 추측 금지.

## 키·비밀값
- `DATA_GO_KR_KEY`(공공데이터포털 인증키): Vercel 환경변수 / 로컬은 `scripts/.env`. **절대 커밋 금지.**
- 문의 알림 메일: Vercel 환경변수 `NOTIFY_SECRET`(06 SQL 실행 결과 값, DB `private.settings`와 같아야 함), `GMAIL_USER`, `GMAIL_APP_PASSWORD`. **절대 커밋 금지.**
- Supabase publishable 키, 카카오 JS 키(`js/common.js`)는 브라우저 공개용이라 코드에 있어도 됨. service_role 키는 넣지 않는다.
- `scripts/out/`, `.env*`, `.vercel`은 `.gitignore` 처리됨.

## 로그인 설정 (Supabase 대시보드에서 사용자가 직접) — 1~6 완료(2026-12-04)
1. SQL Editor에서 `supabase/02-login-spam-report.sql` 실행
2. Authentication > URL Configuration: Site URL `https://silber-care-theta.vercel.app`, Redirect URLs에 `https://silber-care-theta.vercel.app/**` 추가
3. 실제 서비스용 메일 발송(SMTP) 연결 — 기본 메일은 팀원 주소로만 가고, SMTP를 연결해야 메일 양식도 고칠 수 있음
   현재: Gmail SMTP(smtp.gmail.com:465, 앱 비밀번호, 하루 500통). 정식 도메인을 사면 Resend 등으로 교체 예정
4. Authentication > Emails > Templates의 "Confirm sign up"과 "Magic link or OTP" 두 양식에 `{{ .Token }}`(인증번호) 넣기
5. 카카오: Kakao Developers에 "시니어 케어" 전용 앱 새로 등록(다른 사업 앱과 분리, 개인 개발자 비즈 앱 전환 — 이메일 동의항목 때문) → Supabase Authentication > Providers > Kakao에 REST API 키·Client Secret 입력,
   카카오 Redirect URI에 `https://bekmkpgohtbjcnrpnuyf.supabase.co/auth/v1/callback` 등록 → `config.js`의 `kakaoLogin: true`
6. 구글: Google Cloud Console OAuth 동의 화면(프로덕션 게시) + OAuth 클라이언트(웹), 승인된 리디렉션 URI에 위 Supabase callback 등록
   → Supabase Providers > Google에 Client ID·Secret → `config.js`의 `googleLogin: true`, 그다음 `emailLogin: false`(이메일 로그인 숨김)

## 진행 상황 (2026-12-04 기준)
### 완료
- 실버타운 / 노인돌봄 메뉴 구조, 장기요양등급·신청 안내 페이지
- 실버타운 35곳(공공데이터), 장기요양기관 약 2.3만 곳(건보공단, 평가등급 포함)
- 실버타운 15곳 공식 가격표 + 출처·확인일, 1인/부부 비용 비교
- 시·군·구 다중 선택 검색, 유형 탭, 지역순 정렬
- 비교 담기·비교하기 (실버타운 + 노인돌봄)
- 카카오 지도(검색 결과 지도, 상세 위치), 건보공단 상세조회 API 연동
  - 지도 키: 기존 "브레인메디" 카카오 앱의 JavaScript 키 유지. 카카오맵 무료 사용량은 계정당 처음 켠 앱 하나에만 주어져서,
    "시니어 케어" 앱에서 지도를 켜면 유료(월렛 연결)가 됨 → 시니어 케어 앱은 로그인 전용 (2026-12-04 확인)
  - 브레인메디 앱의 JavaScript SDK 도메인에 `https://silber-care-theta.vercel.app` 이 있어야 지도가 나옴
- 후기 Supabase 저장
- 후기 로그인(이메일 인증번호), 스팸 방지, 신고 (2026-12-04 배포, 휴대폰에서 로그인·작성·삭제·스팸 차단 확인 완료)
  - 쓰기·신고는 로그인한 사람만. 한 시설 1개, 하루 5개, 주소·전화번호·반복 글자·같은 글 차단 (DB 트리거)
  - 신고 3건이면 자동 숨김(`reviews.hidden`), 본인 후기 삭제 가능, 수정 불가
  - 카카오 로그인: 2026-12-04 설정 완료, 버튼 켬(`config.js`의 `kakaoLogin: true`), 휴대폰에서 로그인·후기 작성 확인 완료
  - 구글 로그인: 2026-12-04 설정 완료, 버튼 켬(`googleLogin: true`). Google Cloud 프로젝트 `senior-care`, 웹 클라이언트, 프로덕션 게시, 휴대폰에서 로그인 확인 완료
  - 이메일 로그인은 숨김(`emailLogin: false`, 코드·Supabase 설정은 그대로라 true로 바꾸면 다시 보임)
  - 처음 로그인하면 자동 가입(별도 회원가입 없음). 로그인 화면: 카카오 → 구글
  - 개인정보처리방침 페이지 추가(2026-12-04, 시행일 같은 날). 회원 탈퇴는 아직 이메일 요청 방식
  - (참고) KOE004 = 카카오 앱에서 카카오 로그인 사용 설정 OFF
  - 신고 기능은 다른 계정으로 아직 확인 안 함

- 관리자 페이지 1단계 (2026-12-04 배포·설정·접속 확인 완료): `/admin`. 관리자 권한은 DB 함수가 검사(관리자 아니면 거부)
  - 신고 후기: 문제없음(신고 기록 삭제·다시 보이기)/숨기기/삭제, 전체 후기 검색·삭제, 회원 목록·탈퇴 처리(후기·신고·계정 삭제)
  - Supabase에서 `03-admin.sql` 실행, 대표 계정 관리자 지정 완료. 관리자 추가는 `/admin`에 로그인하면 나오는 SQL 한 줄 실행

- 관리자 페이지 2단계 (2026-12-04 배포, `04-facility-info.sql` 실행 완료, 사진 올리기 확인 완료)
  - 사진은 올리는 즉시 저장, 나머지 칸(소개·연락처·가격 등)은 [저장] 버튼을 눌러야 저장됨 → 화면 아래 고정 저장 막대·저장 안 한 변경 경고 표시
  - 관리자가 입력한 정보(`facility_info`)가 공공데이터·코드 파일보다 우선 (`SH.findFacility`, 실버타운은 `SH.loadSilverInfo`로 검색·비교에도 반영)
  - 실버타운 가격표: 사이트 상세 화면의 표와 같은 모양(면적·보증금·월 생활비 등, 1인/부부 칸)으로 **적은 글자 그대로** 입력 (평형별 숫자 입력 없음).
    저장 모양은 `prices.format = "display"` → `buildSilverPrice`가 그대로 화면에 씀. 지금 사이트에 보이는 문구를 불러와 고치고, 고치지 않고 저장하면 가격은 저장 안 함(코드 파일 그대로 사용)
  - 실버타운 상세 화면 항목(2026-12-04 사용자 지정): 기본 정보 = 주소·설립·운영 / 이용 정보 = 입주 조건, 1인·부부 입주, 면적(공급면적 기준), 계약 방식, 보증금, 의무 식사,
    월 생활비(예상), 생활 서비스(생활비에 포함된 서비스), 별도 비용, 위약금 제도, 확인일자, 출처, 참고사항. 비교 화면도 같은 항목. 관리자 가격표 입력도 같은 순서
  - 홈페이지·이메일은 입력·표시하지 않음(2026-12-04 사용자 결정: 고객 문의는 업체로 직접이 아니라 우리 플랫폼으로). 노인돌봄 상세의 공단 홈페이지도 숨김
  - 출처: 관리자 화면에서 "업체 제공"(새 입력 기본값) 또는 "직접 입력(이름·주소)" 선택
  - 노인돌봄 추가 정보(`extra`): hours, serviceArea, visit, programs, nonbenefit → 상세 화면의 "시설 확인 필요" 칸을 채움
  - 사진: 긴 변 1600px로 줄여 Storage에 올림, 최대 10장, 첫 장이 대표. 우리 Storage 주소만 표시(`SH.safePhotos`)

- 문의하기 (2026-12-04 배포, `05`·`06` SQL 실행, Vercel 환경변수 3개 설정, **새 문의·답변·추가 질문 알림 메일, 내 문의함 답변·추가 질문 모두 실제 확인 완료**)
  - 시설 상세: "💬 문의하기" 버튼 + "문의하기" 탭. 로그인 필요, 시설 담당자·상담팀 전달 동의 체크 필수
  - 문의 칸(2026-12-04 사용자 지정): 작성자 · 연락처(필수) · 이메일(선택, 로그인 이메일 미리 채움, 답변 알림 받을 주소) · 문의내용 — 06 SQL 필요
  - 전화 문의 버튼·상담 연락처 줄·비교표 전화 줄 삭제(2026-12-04 사용자 결정: 문의는 플랫폼으로만). 관리자 화면 전화번호 칸도 삭제
  - 상단 메뉴에 "내 문의함"
  - 알림 메일: 새 문의·추가 질문 → 그 시설 담당자 + 관리자(숨은 참조), 답변 → 고객(문의 때 적은 이메일, 없으면 로그인 이메일)
  - 볼 수 있는 사람: 문의한 고객 / 그 시설 담당자(`facility_managers`) / 관리자. 쓰기는 DB 함수로만(하루 10건, 같은 글 차단)
  - 담당자가 없는 시설은 관리자가 `/admin` [문의] 탭에서 "시니어 케어" 이름으로 답변
  - 담당자 지정: 담당자가 먼저 카카오·구글 로그인 → `/admin` [시설 정보] → 시설 선택 → 맨 아래 "시설 담당자"에서 회원 검색·지정
  - 담당자에게 보이는 것: 문의 칸에 적은 작성자·연락처·이메일·내용 (로그인 계정 정보는 안 보임). 개인정보처리방침에 제3자 제공(시설)·알림 메일 내용 추가
  - 푸터에 "시설 담당자" 링크
  - 알림 문제 확인: Supabase SQL `select status_code, content::text, created from net._http_response order by created desc limit 5;`
    → status_code가 비어 있음(NULL) = 시간 초과(08 SQL로 20초로 늘림) / 401 비밀번호 불일치 / 500 메일 설정 없음 / 502 + EAUTH·535 = Gmail 앱 비밀번호 틀림(평소 로그인 비밀번호는 안 됨, 앱 비밀번호 16자리만) / 200 ok
  - Vercel 환경변수를 고치면 반드시 Redeploy 해야 적용됨
  - 아직 없음: 카카오 알림톡, 문의 삭제

- 시설 담당자 신청 (2026-12-04 배포, `07`·`08` SQL 실행, **신청 → 관리자 알림 → 승인·반려 → 신청자 메일까지 실제 확인 완료**)
  - `/partner`에서 담당자가 아니면 신청 양식: 시설 찾기 → 이름·직책·연락처·이메일 → 사업자등록번호·사업자등록증(사진·PDF 10MB, 비공개) → 필수 동의 3개(사실 확인·책임, 약관, 개인정보)
  - 약관(`partner-terms.html`): 허위 신청·허위 정보 책임은 신청자, 회사·제3자 손해 배상, 회사는 고의·중대한 과실 없으면 책임 제한(약관규제법상 전부 면책은 무효라 이렇게 씀), 위반 시 지정 해제·수사기관 제공
  - 관리자 `/admin` [담당자 신청] 탭: 서류 보기(5분짜리 비공개 링크) → 승인(자동 담당자 지정) / 반려(사유 필수, 신청자에게 보임) / 승인 취소
  - 메일: 새 신청 → 관리자, 승인·반려 → 신청자
  - 관리자가 [시설 정보]에서 직접 지정하는 방법도 그대로 있음
  - 약관·동의 문구는 변호사 검토 권장

- 마이페이지 (2026-12-04 배포, `09` SQL 실행, **담당자 계정으로 문의 답변·시설 정보 수정까지 실제 확인 완료**)
  - 상단 메뉴 "내 문의함" → "마이페이지". 로그인·로그아웃, 내 문의, 내 정보(로그인 방법·가입일, 관리자면 관리자 페이지 링크, 탈퇴는 이메일 요청)
  - 시설 담당자: 받은 문의(답변) + 시설 정보(소개·사진·가격표·추가 정보) 직접 수정 → 저장 즉시 사이트 반영, 수정 기록은 관리자만 볼 수 있게 DB에 남음
  - 알림 메일 링크도 `/mypage#inquiries`, `/mypage#partner`로 바꿈

- 담당자 신청 서류 자동 파기 (2026-12-04 배포, `10` SQL 실행 완료)
  - 보유 기간: 반려 후 1년 / 승인 건은 담당 해제 후 1년 / 회원 탈퇴 시 바로 (개인정보처리방침·약관·신청 동의 문구에 반영)
  - Supabase는 DB에서 Storage 파일을 직접 못 지워서, 관리자가 `/admin`을 열 때 화면이 자동으로 파일 삭제 → 신청서 삭제 (결과 문구 표시)
  - 회원 탈퇴 처리 때 그 회원 폴더(`manager-docs/{회원번호}/`) 파일도 먼저 지움. 남은 파일(주인 없는 파일)도 다음 접속 때 정리
  - 담당자 신청 탭에 "○○에 자동 파기" 날짜 표시

- 공공데이터 매달 자동 갱신 (2026-12-04, GitHub Actions. 장기요양기관 시험 실행 성공 — 현재 자료가 최신이라 바뀐 내용 없음).
  실버타운 자동 갱신은 사용자가 GitHub Secret `DATA_GO_KR_KEY` 등록 후 동작
- (시설 정보 받기는 마이페이지 > 시설 정보로 해결: 승인된 담당자가 직접 입력)

- 간병 매칭 1단계 (2026-12-04 배포, `11` SQL 실행 완료 — 실제 계정으로 요청·지원·선택·메일은 아직 확인 전). 벤치마킹: carenine.co.kr (작업 환경에서 접속 불가라 직접 확인은 못 함)
  - 보호자: 간병 요청 → 지원 메일 → 마이페이지 [간병]에서 간병인 비교(이름 첫 글자·성별·나이대·경력·자격·잘하는 돌봄·소개·금액) → 선택 → 서로 연락처 공개 → 간병 완료/취소
  - 간병인: 등록 신청(서류) → 관리자 `/admin` [간병] 탭에서 승인·반려·활동 정지 → 간병 일감(지역 필터) 보고 금액 제시 지원 → 선택되면 메일
  - 결제·수수료 없음 (보호자·간병인이 직접). 환자 이름 안 받음, 건강 정보는 민감정보 별도 동의
  - ⚠ 사업화 전 확인: 직업안정법(유료·무료 직업소개사업 등록/직업정보제공사업 신고 해당 여부), 간병 중 사고 대비 보험, 약관·동의 문구 변호사 검토

- 간병 2단계 (2026-12-04 배포, `12` SQL 실행 완료 — 실제 확인 전)
  - 간병 후기: 보호자가 [간병 완료]를 누른 요청에만 별점(1~5)+글, 요청당 1개, 수정 불가, 전화번호 차단.
    그 간병인이 다른 요청에 지원하면 보호자 화면에 평점·후기 수·[후기 보기]. 간병인은 내 정보에서 받은 후기 확인. 관리자 [간병] > 간병 후기에서 숨기기·삭제
  - 간병 요청 수정: 마이페이지 [간병] > "요청 내용 고치기" (간병인을 찾는 중일 때만)
  - 새 간병 요청 알림: 시·도·근무 형태·희망 성별이 맞는 승인 간병인에게 메일(요청 1건당 무작위 최대 30명, 숨은 참조 — Gmail 하루 500통 한도 때문). 간병인이 내 정보에서 끌 수 있음
  - 간병인 서류 보관: 반려 후 1년 지나면 신청 정보·서류 파기, 주인 없는 서류 파일 정리 (관리자가 `/admin` 열 때 자동, 담당자 신청과 같은 방식). 승인·정지된 간병인은 탈퇴 시까지
  - 개인정보처리방침·간병 약관·간병인 동의 문구에 후기·알림·보관 기간 반영 (약관 버전은 같은 날이라 그대로 2026-12-04)

- 디자인 변경 (2026-12-04, Figma 반영): 색·글꼴·카드·버튼 전체 교체, 머리말(글자 로고, 모바일 ☰ 전체 메뉴), 바닥글(베이지 바탕), 홈(메인 사진 + "어떤 도움이 필요하세요?" 3칸 + 서비스별 4칸), 노인돌봄·간병 안내 배너
  - 메인 "영상"은 Figma에 영상 파일이 없어 포스터 사진만 넣음(일시정지 버튼도 영상이 생기면 추가). 시설 상세의 라운지 사진은 실제 시설 사진으로 오해될 수 있어 넣지 않음
  - 작업 환경: figma.com 그림을 받으려고 개인 환경 "silber-care"(www.figma.com 허용)를 만들어 씀

- 시·도 지도 선택 (2026-12-04): 실버타운·방문요양·주야간보호·요양원 검색 화면 왼쪽(휴대폰은 위)에 대한민국 지도(컴퓨터 폭 최대 430px). 기존 시·도 선택 상자와 서로 연동, 고른 시·군·구가 있는 시·도는 중간 색
- 시설 이름·주소 검색 (2026-12-04): 검색 상자 맨 위. 띄어쓰기 무시, 이름·주소·시군구에서 찾음. 지역을 고르면 그 안에서, 안 고르면 전국(노인돌봄은 시·도 파일 17개를 모두 받아서 처음엔 조금 걸림)
- 시·도 보여 주는 순서 (2026-12-04 사용자 지정): 서울·경기·인천·강원·대전·세종·충북·충남·전북·경북·대구·전남·광주·경남·부산·울산·제주. `SH.REGION_ORDER`/`SH.regionCmp`(js/common.js) 한 곳에서 관리 — 시·도 선택 상자, 시·군·구 목록, 지역순 정렬, 간병 지역(`Care.REGIONS`도 같은 순서로), 관리자 시설 목록에 적용
- 시설 소개 화면 (2026-12-04, 사용자가 예시 화면 보고 결정): 시설 상세의 "기본 정보"와 "이용 정보" 사이에 "시설 소개 ✔ 업체 제공" 묶음 (자료가 하나도 없으면 안 보임)
  - 사진: 컴퓨터는 큰 사진 + 작은 사진 4장(장수에 따라 1~5칸 모양, 6장 이상이면 "+N 사진 모두 보기"), 휴대폰은 옆으로 넘기기 + 아래 작은 사진 줄 + "1 / 10". 누르면 크게 보기(‹ ›, 키보드 ←→·Esc, 휴대폰 밀기)
  - 글: 따옴표 장식 카드에 한 줄 제목 → 소개(빈 줄로 문단 나눔) → 특징 태그
  - 입력: 관리자 [시설 정보]·마이페이지 [시설 정보]의 "시설 소개" 칸에 한 줄 제목(40자)·소개·특징 태그(쉼표, 최대 8개·15자) 추가. 제목·태그는 `facility_info.extra.headline`·`extra.tags`(배열)에 저장 — SQL 변경 없음

- 빈자리 정보 1단계 (2026-12-05, 코드 배포 — **`13-vacancy.sql` 실행 필요**, 실행 전에는 상세 화면에 "시설에 문의 필요"만 보임)
  - 상세 화면: 시설 이름 아래 빈자리 카드(🟢 가능 / 🟡 대기 / 🔴 마감, 칸별 숫자, 한 줄 안내, "✔ 시설 확인 · 날짜"), [빈자리 문의하기] → 문의 탭 + 문의내용 미리 채움. 정보 없으면 한 줄짜리 "시설에 문의 필요"
  - 검색 결과: 카드마다 빈자리 표시, 정렬 "빈자리 있는 곳 먼저", 결과 위 "빈자리" 고르기(항공권 "직항만"처럼, 2026-12-05 사용자 요청):
    전체 / 마감 빼기(14일 이내 "마감"으로 확인된 곳만 뺌, 정보 없는 곳은 남김) / 빈자리 확인된 곳만(14일 이내 + 가능). 버튼마다 곳 수 표시, 0곳이면 흐리게 + 안내 문구
  - 입력: 마이페이지 [빈자리] 탭(담당자, 시설별), 관리자 [시설 정보] 맨 아래 "빈자리". [변동 없음] 한 번이면 확인 날짜 갱신, 숫자는 −/+ 버튼
  - 공단 자료 현원·대기는 그대로 "이용 정보" 표에 참고로 둠
  - 검색 화면 4개에 `config.js`가 빠져 있어 관리자 입력 정보(실버타운 가격 등)가 검색·비교에 반영 안 되던 것도 함께 고침
- 빈자리 알림 2단계 (2026-12-05, 코드 배포 — **`14-vacancy-alerts.sql` 실행 필요**, pg_cron 필요)
  - 보호자: 상세 화면 [🔔 자리 나면 알림 받기] → 이 시설 / 같은 시·도의 같은 종류 시설 체크 → "가능"으로 바뀌면 메일. 마이페이지 [빈자리 알림] 탭에서 보기·취소. 6개월 지나면 자동 삭제
  - 담당자: 빈자리 입력 화면에 "알림 기다리는 사람 수"(누구인지는 안 보임), 매주 월요일 오전 10시 7일 넘게 확인 안 한 시설 담당자에게 확인 메일(마이페이지 [빈자리]에서 끄기)
  - 개인정보처리방침 2026-12-05 개정(빈자리 알림 항목·목적·보유 기간)

- 시설 모으기 (2026-12-05, 코드 배포 — **`15-facility-contacts.sql` 실행 필요**)
  - 관리자 `/admin` [시설 모으기]: 시설 찾아서 이메일·전화·담당자 이름 저장(사이트에는 안 보임), 엑셀에서 "시설 이름, 이메일, 전화, 담당자" 붙여넣기
  - 초대 메일 = 광고성 메일(정보통신망법 제50조) → **수신 동의 받은 곳에만** 보냄. 제목 "(광고)", 보낸 곳·연락처(GMAIL_USER), 수신 거부 링크 자동 포함
  - 수신 거부: 메일 링크 → `/unsubscribe` 버튼 / 메일 회신("수신 거부")은 관리자가 직접 그 연락처를 지우거나 수신 동의를 끄면 됨
  - 개인정보처리방침에 시설 연락처 항목·목적·보유 기간(수신 거부·담당자 등록 1년 뒤 자동 삭제) 추가

### 다음 할 일 (우선순위 순)
1. 실제 휴대폰 화면 점검, 상세조회 API 오류 점검
2. (간병 다음 단계 후보) 간병인 정지 사유 신고, 간병 요청 마감일 자동 처리, 카카오 알림톡

### 정해 둔 방침
- **확인하지 못한 공식 정보(실버타운 나머지 20곳 가격 등)는 지금 찾아서 넣지 않는다.**
  나중에 시설(업체)에서 직접 받아서 입력한다. 그전까지는 "시설 확인 필요"로 둔다.
  (2026-12-04 조사: 20곳 중 상당수는 공식 가격표가 없고 기사·블로그에만 있음.
  스프링카운티자이·더 헤리티지·정원속궁전 등은 분양형이라 고정 가격표가 없음)
- 기사·블로그 등 비공식 가격은 넣지 않는다.
- 담당자 신청 서류 보관 기간은 반려·해제 후 1년 유지 (2026-12-04 사용자 결정, 7일 안도 검토함). 저장 공간 부족 등 문제가 생기면 그때 다시 검토
