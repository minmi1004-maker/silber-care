// Vercel 서버 함수: /api/notify — 문의·답변·담당자 신청·간병·빈자리 알림, 시설 초대 메일 보내기
// Supabase 데이터베이스(supabase/06-inquiry-contact-notify.sql)가 문의·답변이 저장될 때 이 주소로 요청해요.
// 필요한 Vercel 환경변수 (코드에 넣지 않아요):
//   NOTIFY_SECRET      — 06 SQL 실행 결과로 나온 알림 비밀번호 (데이터베이스가 보낸 요청인지 확인)
//   GMAIL_USER         — 보내는 Gmail 주소
//   GMAIL_APP_PASSWORD — Gmail 앱 비밀번호 (Supabase 메일 설정에 쓴 것과 같은 것)
//   RESEND_API_KEY     — (선택) Resend API 키. 있으면 도메인 메일(MAIL_FROM)로 보내서 스팸함에 덜 가요
//   MAIL_FROM          — (선택) 보내는 도메인 주소, 예: noreply@mosuim.co.kr (Resend에서 인증한 도메인)
//   → Resend로 못 보내면(하루 한도 등) Gmail로 다시 보내요. 답장은 GMAIL_USER로 와요.
const crypto = require("crypto");
const nodemailer = require("nodemailer");

const SITE = "https://mosuim.co.kr";
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const oneLine = (s, n = 60) => String(s || "").replace(/[\r\n]+/g, " ").trim().slice(0, n);
const same = (a, b) => {
  const x = Buffer.from(String(a || "")), y = Buffer.from(String(b || ""));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

function message(b) {
  const fac = oneLine(b.facility_name, 80);
  const body = String(b.body || "").slice(0, 1000);
  // ---------- 빈자리 알림 (supabase/14-vacancy-alerts.sql) ----------
  if (b.kind === "vacancy_open") {
    const TYPE = { silver: "실버타운", homecare: "방문요양", daycare: "주야간보호", nursing: "요양원" }[b.facility_type] || "시설";
    const verb = b.facility_type === "silver" ? "입주" : b.facility_type === "nursing" ? "입소" : "이용";
    const link = `${SITE}/facility.html?id=${encodeURIComponent(oneLine(b.facility_id, 40))}&r=${encodeURIComponent(oneLine(b.region, 10))}`;
    return { subject: `[모쉼] ${fac}에 빈자리가 생겼어요`,
      text: `안녕하세요, 모쉼이에요.\n\n알림을 신청하신 ${oneLine(b.region, 10)} ${TYPE} 「${fac}」이(가) 지금 ${verb} 가능하다고 알려 왔어요.\n` +
        `${b.body ? `시설 안내: ${oneLine(b.body, 80)}\n` : ""}\n빈자리는 금방 찰 수 있어요. 자세히 보고 문의하기:\n${link}\n\n` +
        `알림 그만 받기: ${SITE}/mypage#alerts (6개월이 지나면 알림 신청은 자동으로 지워져요)\n이 메일은 회신을 확인하지 않아요.` };
  }
  if (b.kind === "vacancy_remind") {
    return { subject: "[모쉼] 빈자리 정보, 그대로인가요?",
      text: `안녕하세요, 모쉼 시설 담당자님.\n\n담당하시는 시설의 빈자리 정보를 7일 넘게 확인하지 않았어요.\n시설: ${oneLine(b.facility_name, 300)}\n\n` +
        `바뀐 게 없으면 [변동 없음]만 눌러 주세요. 최근에 확인한 시설이 검색 결과에서 더 잘 보이고, 자리를 기다리는 가족에게 알림이 가요.\n\n` +
        `확인하기: ${SITE}/mypage#vacancy\n\n이 메일은 마이페이지 > 빈자리에서 끌 수 있어요. 회신은 확인하지 않아요.` };
  }
  // ---------- 시설 모으기 초대 (supabase/15-facility-contacts.sql) — 광고성 메일: 제목 (광고), 보낸 곳·연락처, 수신 거부 방법 ----------
  if (b.kind === "facility_invite") {
    const TYPE = { silver: "실버타운", homecare: "방문요양", daycare: "주야간보호", nursing: "요양원" }[b.facility_type] || "시설";
    const link = `${SITE}/facility.html?id=${encodeURIComponent(oneLine(b.facility_id, 40))}${b.region ? `&r=${encodeURIComponent(oneLine(b.region, 10))}` : ""}`;
    const token = /^[0-9a-f-]{36}$/i.test(String(b.token || "")) ? b.token : "";
    const name = oneLine(b.author, 20);
    return { subject: `(광고) [모쉼] ${fac} 시설 정보를 무료로 소개해 보세요`,
      text: `${name ? `${name}님, ` : ""}안녕하세요. 어르신 돌봄 시설을 찾고 비교하는 사이트 「모쉼」이에요.\n\n` +
        `${fac}(${TYPE})은 이미 모쉼에서 보호자들이 찾아보고 있어요.\n지금 보이는 모습: ${link}\n\n` +
        `시설 담당자로 등록하시면 (모두 무료)\n` +
        `· 시설 소개 글·사진(최대 10장)·가격을 직접 올릴 수 있어요\n` +
        `· 빈자리(입소 가능·대기·마감)를 알리면, 자리를 기다리는 보호자에게 알림이 가요\n` +
        `· 보호자 문의·견학 신청을 메일로 받고 답변할 수 있어요\n\n` +
        `등록 방법: 카카오 또는 구글로 로그인 → 마이페이지 > 시설 담당자 신청 (사업자등록증 확인 후 승인)\n${SITE}/mypage#partner\n\n` +
        `──────────\n보낸 곳: 브레인메디(모쉼) · 연락처: ${String(process.env.GMAIL_USER || "").trim()}\n` +
        `이 메일은 수신에 동의해 주신 연락처로 보내 드렸어요.\n` +
        (token ? `더 이상 받지 않으려면(수신 거부): ${SITE}/unsubscribe.html?t=${token}\n` : "") +
        `수신 거부는 이 메일에 "수신 거부"라고 회신하셔도 돼요.` };
  }
  // ---------- 간병 (supabase/11-caregiving.sql) ----------
  const who = oneLine(b.author, 20);
  if (b.kind === "cg_apply") {
    return { subject: `[모쉼] 간병인 등록 신청 — ${who}`,
      text: `${who}님이 간병인 등록을 신청했어요.\n\n자격증·서류를 확인하고 승인·반려해 주세요.\n심사하기: ${SITE}/admin (간병 탭)` };
  }
  if (b.kind === "cg_approved") {
    return { subject: "[모쉼] 간병인 등록이 승인됐어요",
      text: `${who}님, 안녕하세요.\n\n간병인 등록이 승인됐어요. 이제 간병 일감을 보고 지원할 수 있어요.\n\n간병 일감: ${SITE}/care-jobs\n\n` +
        `간병 서비스 이용약관(${SITE}/care-terms)을 꼭 지켜 주세요. 이 메일은 회신을 확인하지 않아요.` };
  }
  if (b.kind === "cg_rejected" || b.kind === "cg_suspended") {
    const what = b.kind === "cg_rejected" ? "간병인 등록이 승인되지 않았어요" : "간병인 활동이 정지됐어요";
    return { subject: `[모쉼] ${what}`,
      text: `${who}님, 안녕하세요.\n\n${what}.\n\n사유: ${String(b.body || "").slice(0, 500)}\n\n` +
        `문의: ${SITE}/care-jobs (내용을 보완해 다시 신청할 수 있어요)\n\n이 메일은 회신을 확인하지 않아요.` };
  }
  if (b.kind === "care_request") {
    return { subject: `[모쉼] 새 간병 요청 — ${fac}`,
      text: `새 간병 요청이 올라왔어요.\n\n지역: ${fac}\n보호자: ${who}\n${oneLine(b.body, 100)}\n\n확인: ${SITE}/admin (간병 탭)` };
  }
  if (b.kind === "care_new_job") {
    return { subject: `[모쉼] 새 간병 일감 — ${fac}`,
      text: `안녕하세요, 모쉼 간병인님.\n\n일하실 수 있는 지역에 새 간병 요청이 올라왔어요.\n\n지역: ${fac}\n${oneLine(b.body, 100)}\n\n` +
        `자세히 보고 지원하기: ${SITE}/care-jobs\n\n이 알림은 간병 일감 > 내 정보에서 끌 수 있어요.\n이 메일은 회신을 확인하지 않아요.` };
  }
  if (b.kind === "care_proposal") {
    const rate = Number(b.body) ? `${Number(b.body).toLocaleString("ko-KR")}원` : "";
    return { subject: "[모쉼] 간병 요청에 간병인이 지원했어요",
      text: `${who}님, 안녕하세요.\n\n${fac} 간병 요청에 간병인이 지원했어요.${rate ? ` (제시 금액 ${rate})` : ""}\n\n` +
        `간병인의 경력·자격을 확인하고 선택해 주세요. 선택하면 서로의 연락처가 보여요.\n\n지원 확인: ${SITE}/mypage#care\n\n이 메일은 회신을 확인하지 않아요.` };
  }
  if (b.kind === "care_matched") {
    return { subject: "[모쉼] 간병 지원이 선택됐어요",
      text: `${who}님, 안녕하세요.\n\n지원하신 ${fac} 간병(${oneLine(b.body, 20)} 시작)에 보호자가 선택했어요.\n` +
        `보호자 연락처와 장소를 확인하고 먼저 연락해 주세요.\n\n확인: ${SITE}/care-jobs#mine\n\n이 메일은 회신을 확인하지 않아요.` };
  }
  if (b.kind === "application") {
    return {
      subject: `[모쉼] 시설 담당자 신청 — ${fac}`,
      text: `${fac} 시설 담당자 신청이 들어왔어요.\n\n신청자: ${oneLine(b.author, 30)} (${oneLine(b.position, 30)})\n\n` +
        `사업자등록증을 확인하고 승인·반려해 주세요.\n심사하기: ${SITE}/admin (담당자 신청 탭)`,
    };
  }
  if (b.kind === "approved") {
    return {
      subject: `[모쉼] ${fac} 시설 담당자 신청이 승인됐어요`,
      text: `${oneLine(b.author, 30)}님, 안녕하세요.\n\n${fac} 시설 담당자 신청이 승인됐어요.\n` +
        `이제 마이페이지에서 고객 문의에 답변하고 시설 소개·사진·가격 정보를 고칠 수 있어요.\n\n마이페이지: ${SITE}/mypage#partner\n\n` +
        `시설 담당자 약관(${SITE}/partner-terms)을 꼭 지켜 주세요. 이 메일은 회신을 확인하지 않아요.`,
    };
  }
  if (b.kind === "rejected") {
    return {
      subject: `[모쉼] ${fac} 시설 담당자 신청 결과 안내`,
      text: `${oneLine(b.author, 30)}님, 안녕하세요.\n\n${fac} 시설 담당자 신청이 승인되지 않았어요.\n\n` +
        `사유: ${String(b.body || "").slice(0, 500)}\n\n내용을 보완해 다시 신청할 수 있어요: ${SITE}/mypage#partner\n\n이 메일은 회신을 확인하지 않아요.`,
    };
  }
  // 견학 예약 (supabase/16-visits.sql): 대화 글 첫머리 [견학 ...] 로 제목을 바꿔요
  const visit = (String(b.body || "").match(/^\[견학 (신청|확정|어려움|취소)\]/) || [])[1];
  if (b.kind === "answer") {
    const who = b.from_role === "facility" ? "시설 담당자" : "모쉼";
    return {
      subject: visit === "확정" ? `[모쉼] ${fac} 견학이 확정됐어요` : visit === "어려움" ? `[모쉼] ${fac} 견학 일정 안내`
        : `[모쉼] ${fac} 문의에 답변이 왔어요`,
      text: `${oneLine(b.author, 20)}님, 안녕하세요.\n\n${fac}에 남기신 문의에 ${who}가 답변했어요.\n\n` +
        `── 답변 ──\n${body}\n──────────\n\n답변 확인·추가 질문: ${SITE}/mypage#inquiries\n\n` +
        `이 메일은 모쉼에서 문의하실 때 적어 주신 이메일로 보내 드렸어요. 회신 메일은 확인하지 않아요.`,
    };
  }
  const title = visit === "신청" ? "견학 신청이 왔어요" : visit === "취소" ? "견학 신청이 취소됐어요"
    : b.kind === "new" ? "새 문의가 왔어요" : "고객이 추가로 질문했어요";
  const contact = [b.contact_phone && `연락처: ${oneLine(b.contact_phone, 30)}`, b.contact_email && `이메일: ${oneLine(b.contact_email, 200)}`].filter(Boolean).join("\n");
  return {
    subject: `[모쉼] ${fac} — ${title}`,
    text: `${fac}에 ${title}.\n\n작성자: ${oneLine(b.author, 20)}\n${contact ? `${contact}\n` : ""}\n── 문의 내용 ──\n${body}\n──────────\n\n` +
      `답변하기\n· 시설 담당자: ${SITE}/mypage#partner\n· 관리자: ${SITE}/admin\n\n` +
      `고객 연락처는 이 문의에 답변하는 목적으로만 사용해 주세요.`,
  };
}

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  if (!process.env.NOTIFY_SECRET || !same(req.headers["x-notify-secret"], process.env.NOTIFY_SECRET)) {
    return res.status(401).json({ error: "unauthorized" });
  }
  // 앞뒤 공백·앱 비밀번호 사이 띄어쓰기는 지워요 (Google은 "abcd efgh ..." 처럼 보여줘요)
  const user = (process.env.GMAIL_USER || "").trim(), pass = (process.env.GMAIL_APP_PASSWORD || "").replace(/\s+/g, "");
  if (!user || !pass) return res.status(500).json({ error: "mail not configured" });

  const b = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  const to = [...new Set((Array.isArray(b.to) ? b.to : []).map((x) => String(x).trim()).filter((x) => EMAIL.test(x) && x.length <= 200))].slice(0, b.kind === "care_new_job" ? 30 : 20);
  if (!to.length) return res.status(400).json({ error: "no recipients" });

  const { subject, text } = message(b);
  const timeouts = { connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 8000 };
  const gmail = { transport: nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user, pass }, ...timeouts }), from: user };
  const rKey = (process.env.RESEND_API_KEY || "").trim(), rFrom = (process.env.MAIL_FROM || "").trim();
  const domain = rKey && EMAIL.test(rFrom)
    ? { transport: nodemailer.createTransport({ host: "smtp.resend.com", port: 465, secure: true, auth: { user: "resend", pass: rKey }, ...timeouts }), from: rFrom }
    : null;
  // 담당자·관리자 여러 명에게 보낼 때는 서로의 주소가 보이지 않도록 숨은 참조로 보내요
  const mail = (from) => ({
    from: `"모쉼" <${from}>`,
    ...(from !== user ? { replyTo: user } : {}),
    ...(["answer", "approved", "rejected", "vacancy_remind", "facility_invite", "cg_approved", "cg_rejected", "cg_suspended", "care_proposal", "care_matched"].includes(b.kind) ? { to } : { to: user, bcc: to }),
    subject, text,
    // 광고 메일: 메일 앱의 "구독 취소" 버튼이 보이게 수신 거부 주소를 머리글에도 넣어요 (스팸함으로 덜 가요)
    ...(b.kind === "facility_invite" ? { headers: { "List-Unsubscribe": [
      /^[0-9a-f-]{36}$/i.test(String(b.token || "")) ? `<${SITE}/unsubscribe.html?t=${b.token}>` : null,
      `<mailto:${user}?subject=${encodeURIComponent("수신 거부")}>`,
    ].filter(Boolean).join(", ") } } : {}),
  });
  try {
    let via = "gmail";
    if (domain) {
      try { await domain.transport.sendMail(mail(domain.from)); via = "domain"; }
      catch (e) { console.error("domain mail failed, retry gmail", e.code, e.responseCode, e.message); await gmail.transport.sendMail(mail(user)); }
    } else {
      await gmail.transport.sendMail(mail(user));
    }
    return res.status(200).json({ ok: true, sent: to.length, via });
  } catch (e) {
    console.error("notify mail failed", e.code, e.responseCode, e.message);
    // 원인 확인용: 오류 종류만 돌려줘요 (비밀번호 등은 담기지 않아요)
    // EAUTH/535 = Gmail 주소·앱 비밀번호가 맞지 않음, ETIMEDOUT/ESOCKET/ECONNECTION = 연결 실패
    return res.status(502).json({ error: "mail failed", code: e.code || null, smtp: e.responseCode || null });
  }
};
