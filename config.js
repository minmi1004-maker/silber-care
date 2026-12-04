// Supabase 접속 정보
// - URL과 "anon / publishable" 키는 브라우저에 공개되어도 되는 값입니다.
//   (데이터 보호는 supabase/schema.sql 의 RLS 정책이 담당합니다)
// - service_role / secret 키는 절대 여기에 넣지 마세요.
// 비워 두면 후기가 이 브라우저(localStorage)에만 저장됩니다.
window.SUPABASE_CONFIG = {
  url: "https://bekmkpgohtbjcnrpnuyf.supabase.co",
  anonKey: "sb_publishable_SSB6H294FVDsTbs3-P75uQ_gLGkPsEk",
  // 카카오 로그인: Supabase 대시보드에서 Kakao 로그인을 켠 뒤 true 로 바꾸세요 (그전에는 버튼이 숨겨져요)
  kakaoLogin: true,
  // 구글 로그인: Supabase 대시보드에서 Google 로그인을 켠 뒤 true 로 바꾸세요
  googleLogin: false,
  // 이메일 인증번호 로그인: false 로 바꾸면 화면에서 숨겨요 (구글 로그인을 켠 뒤 숨길 예정)
  emailLogin: true,
};
