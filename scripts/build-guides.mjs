// 서비스 안내 페이지 6개(guide-*.html)를 만드는 스크립트
//   node scripts/build-guides.mjs
// 금액은 매년 1월 바뀌어요. 아래 RATES 숫자와 CHECKED(확인일)·SOURCE(고시 번호)를 고친 뒤 다시 실행하세요.
// 추측 금지: 국가법령정보센터 고시 원문(표 그림)에서 확인한 값만 넣어요.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CHECKED = "2026-12-18";
const CHECKED_KO = "2026년 12월 18일";
const YEAR = 2026;
const SOURCE = "보건복지부 「장기요양급여 제공기준 및 급여비용 산정방법 등에 관한 고시」 [보건복지부고시 제2026-189호, 2026. 10. 1. 시행]";
const LAW_URL = "https://www.law.go.kr/행정규칙/장기요양급여제공기준및급여비용산정방법등에관한고시";

// ── 고시 금액 (원) ──
const RATES = {
  // 제13조 재가급여 월 한도액
  limit: { 1: 2512900, 2: 2331200, 3: 1528200, 4: 1409700, 5: 1208900, cog: 676320 },
  // 제18조 방문요양 1회
  visit: [["30분 이상", 17450], ["60분 이상", 25320], ["90분 이상", 34120], ["120분 이상", 43430], ["150분 이상", 50640], ["180분 이상", 57020], ["210분 이상 (1·2등급만)", 63530], ["240분 이상 (1·2등급만)", 70080]],
  // 제36조의3 종일 방문요양 1회(12시간) 기본
  allDay: 98860,
  // 제25조 방문목욕 1회
  bath: [["목욕차량 안에서 목욕", 88990], ["목욕차량 장비로 집 안에서 목욕", 80230], ["차량 없이 목욕 (이동식 욕조·집 욕조 등)", 50100]],
  // 제28조 방문간호 1회
  nurse: [["15분 이상 ~ 30분 미만", 42880], ["30분 이상 ~ 60분 미만", 53770], ["60분 이상", 64690]],
  // 제78조 방문간호지시서 발급비용 1회
  order: [["병원·의원 (보건의료원 포함)", 23180, 71280], ["보건소·보건지소", 6260, 13500]],
  // 제31조 주야간보호 1일 [1등급, 2, 3, 4, 5, 인지지원]
  day: [
    ["3시간 이상 ~ 6시간 미만", [41820, 38720, 35740, 34120, 32490, 32490]],
    ["6시간 이상 ~ 8시간 미만", [56060, 51930, 47940, 46300, 44650, 44650]],
    ["8시간 이상 ~ 10시간 미만", [69730, 64590, 59640, 58010, 56360, 56360]],
    ["10시간 이상 ~ 13시간 이하", [76820, 71160, 65750, 64090, 62460, 56360]],
    ["13시간 초과", [82370, 76310, 70500, 68860, 67240, 56360]],
  ],
  // 제37조 단기보호 1일 [1~5등급]
  short: [74060, 68580, 63350, 61680, 60000],
  // 제44조 요양원 1일 [1등급, 2등급, 3~5등급]
  nursingA: [93070, 86340, 81540], // 요양보호사 입소자 2.1명당 1명 이상
  nursingB: [88520, 82120, 77540], // 2.1명당 1명 미만
  group: [74590, 69210, 63800], // 노인요양공동생활가정
  // 제74조① 주야간보호 내 치매전담실 1일 [2등급, 3, 4, 5, 인지지원]
  demDay: [
    ["3시간 이상 ~ 6시간 미만", [48700, 44960, 42910, 40850, 40850]],
    ["6시간 이상 ~ 8시간 미만", [65320, 60290, 58260, 56170, 56170]],
    ["8시간 이상 ~ 10시간 미만", [81270, 75010, 72980, 70890, 70890]],
    ["10시간 이상 ~ 13시간 이하", [89530, 82700, 80600, 78550, 70890]],
    ["13시간 초과", [95980, 88700, 86620, 84570, 70890]],
  ],
  // 제74조② 1일 [2등급, 3~5등급]
  demRoomA: [96950, 89400], // 노인요양시설 내 치매전담실 가형
  demRoomB: [90160, 83140], // 나형
  demGroup: [85790, 79100], // 치매전담형 노인요양공동생활가정
};
const HOME_RATE = 0.15; // 재가급여 일반 본인부담 (노인장기요양보험법 제40조)
const FAC_RATE = 0.2; // 시설급여 일반 본인부담

const won = (n) => n.toLocaleString("ko-KR");
const part = (n, r) => Math.floor((n * r) / 10) * 10; // 10원 아래 버림 (참고용)
// 요약 칸: 가장 적은 비용 기준 "○원부터" + 본인부담 "약 ○원부터"
const costChips = (label, amount, rate = HOME_RATE) => [["비용", `${label} ${won(amount)}원부터`], [`본인부담 (${Math.round(rate * 100)}%)`, `약 ${won(part(amount, rate))}원부터`]];
const GRADES = ["1등급", "2등급", "3등급", "4등급", "5등급", "인지지원등급"];

const ORG = { "@type": "Organization", "@id": "https://mosuim.co.kr/#org", name: "모쉼", alternateName: ["모;쉼", "mosuim"], url: "https://mosuim.co.kr/", logo: "https://mosuim.co.kr/img/logo-180.png", description: "전국 요양원·방문요양·주야간보호센터·실버타운 찾기와 비교, 장기요양등급·비용 안내, 간병인 연결 서비스", telephone: "+82-1544-0437", email: "brainmedi1@gmail.com", address: {"@type": "PostalAddress", "streetAddress": "신수로 767, A동 1504, 1505호", "addressLocality": "용인시 수지구", "addressRegion": "경기도", "addressCountry": "KR"}, parentOrganization: {"@type": "Organization", "name": "브레인메디", "legalName": "주식회사 브레인메디", "taxID": "369-81-02342", "foundingDate": "2021-05-13", "telephone": "+82-1544-0437", "email": "brainmedi1@gmail.com", "address": {"@type": "PostalAddress", "streetAddress": "신수로 767, A동 1504, 1505호", "addressLocality": "용인시 수지구", "addressRegion": "경기도", "addressCountry": "KR"}} };
const SITE = { "@type": "WebSite", "@id": "https://mosuim.co.kr/#site", name: "모쉼", url: "https://mosuim.co.kr/", inLanguage: "ko-KR", publisher: { "@id": "https://mosuim.co.kr/#org" } };

// 모든 안내 페이지 (아래 "다른 서비스 안내" 줄)
const NAV = [
  ["guide-homecare", "방문요양"], ["guide-bath", "방문목욕"], ["guide-nurse", "방문간호"], ["guide-daycare", "주야간보호"],
  ["guide-short", "단기보호"], ["guide-nursing", "요양원"], ["guide-dementia", "치매전담 보호"], ["welfare", "복지용구"],
];
// 시안 A 아이콘 (선 그림, 24×24)
const ICON = {
  "guide-homecare": "<path d=\"M3 11l9-7 9 7\"/><path d=\"M5 10v10h14V10\"/>",
  "guide-bath": "<path d=\"M3 12h18v3a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5z\"/><path d=\"M6 12V6a2 2 0 0 1 4 0\"/>",
  "guide-nurse": "<rect x=\"4\" y=\"4\" width=\"16\" height=\"16\" rx=\"4\"/><path d=\"M12 8v8M8 12h8\"/>",
  "guide-daycare": "<rect x=\"3\" y=\"6\" width=\"18\" height=\"10\" rx=\"2\"/><circle cx=\"7.5\" cy=\"18\" r=\"1.8\"/><circle cx=\"16.5\" cy=\"18\" r=\"1.8\"/>",
  "guide-short": "<path d=\"M3 18V8\"/><path d=\"M3 14h18v4\"/><path d=\"M21 14v-2a3 3 0 0 0-3-3h-7v5\"/><circle cx=\"7\" cy=\"11\" r=\"2\"/>",
  "guide-nursing": "<path d=\"M4 21V9l8-5 8 5v12\"/><path d=\"M9 21v-5h6v5\"/>",
  "guide-dementia": "<path d=\"M12 4a6 6 0 0 0-6 6c0 2 1 3.5 2 4.5V18h8v-3.5c1-1 2-2.5 2-4.5a6 6 0 0 0-6-6z\"/><path d=\"M10 21h4\"/>",
  "welfare": "<circle cx=\"9\" cy=\"17\" r=\"4\"/><path d=\"M9 4v9h6l3 6\"/><circle cx=\"9\" cy=\"4\" r=\"1\"/>"
  };
const svg = (slug, cls = "") => `<svg${cls ? ` class="${cls}"` : ""} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[slug]}</svg>`;

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const strip = (s) => s.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();

function limitTable() {
  const k = ["1", "2", "3", "4", "5", "cog"];
  return `<div class="table-wrap">
        <table class="benefit-table guide-table">
          <thead><tr><th>등급</th><th>한 달 한도액</th><th>한도를 다 쓰면 본인부담 (15%)</th></tr></thead>
          <tbody>
${k.map((g, i) => `            <tr><th>${GRADES[i]}</th><td>${won(RATES.limit[g])}원</td><td>약 ${won(part(RATES.limit[g], HOME_RATE))}원</td></tr>`).join("\n")}
          </tbody>
        </table>
      </div>
      <p class="muted small">방문요양·방문목욕·방문간호·주야간보호·단기보호를 <b>모두 합쳐</b> 이 한도 안에서 써요. 한도를 넘는 금액은 전액 본인이 내요. 감경 대상은 본인부담 9%·6%, 기초생활수급자는 0%예요.</p>`;
}

function onceTable(rows, unit = "1회") {
  return `<div class="table-wrap">
        <table class="benefit-table guide-table">
          <thead><tr><th>구분</th><th>${unit} 비용</th><th>본인부담 (15%)</th></tr></thead>
          <tbody>
${rows.map(([n, v]) => `            <tr><th>${n}</th><td>${won(v)}원</td><td>약 ${won(part(v, HOME_RATE))}원</td></tr>`).join("\n")}
          </tbody>
        </table>
      </div>`;
}

function navRow(slug) {
  return `<section class="blk" id="others">
        <h2 class="section-title">다른 서비스 안내</h2>
        <ul class="svc-nav">
${NAV.map(([s, n]) => `          <li><a href="${s}.html"${s === slug ? ` aria-current="page"` : ""}>${svg(s)}${n}</a></li>`).join("\n")}
        </ul>
      </section>`;
}

function sourceBox(arts) {
  return `<div class="source-box">
        <strong>출처 · 정보 확인일 ${CHECKED}</strong>
        <ul>
          <li>제공 기준·금액: ${SOURCE} ${arts} — <a href="${LAW_URL}" target="_blank" rel="noopener">국가법령정보센터</a></li>
          <li>본인부담 비율: 「노인장기요양보험법」 제40조, 같은 법 시행령 제15조의8</li>
          <li>금액은 ${YEAR}년 기준이고 매년 1월 바뀌어요. 본인부담은 10원 아래를 버린 참고 금액이에요.</li>
          <li>내 등급·남은 한도 확인: <a href="https://www.longtermcare.or.kr" target="_blank" rel="noopener">노인장기요양보험 누리집</a> · 국민건강보험공단 <a href="tel:1577-1000">1577-1000</a></li>
        </ul>
      </div>`;
}

function page(p) {
  const url = `https://mosuim.co.kr/${p.slug}`;
  // 큰 제목(h2)마다 id 를 붙이고 왼쪽 목차를 만들어요
  const toc = [];
  let n = 0;
  const body = p.body.replace(/<h2 class="section-title"( id="([^"]+)")?>([\s\S]*?)<\/h2>/g, (m, _a, id, t) => {
    id = id || `s${++n}`;
    toc.push([id, strip(t).replace(/\s*\(.*?\)$/, "").replace(/\?$/, "?")]);
    return `<h2 class="section-title" id="${id}">${t}</h2>`;
  }).replace(/<ol class="plain-list">[\s\S]*?<\/ol>/g, (ol) => ol.replace(/<\/b> — /g, "</b>"));
  const ld = {
    "@context": "https://schema.org",
    "@graph": [ORG, SITE,
      { "@type": "WebPage", reviewedBy: {"@type": "Person", "name": "이영섭", "jobTitle": "대표", "worksFor": {"@id": "https://mosuim.co.kr/#org"}}, "@id": `${url}#webpage`, url, name: p.title, description: p.desc, inLanguage: "ko-KR", isPartOf: { "@id": "https://mosuim.co.kr/#site" }, publisher: { "@id": "https://mosuim.co.kr/#org" }, dateModified: CHECKED, mainEntity: { "@id": `${url}#faq` } },
      { "@type": "FAQPage", "@id": `${url}#faq`, mainEntity: p.faqs.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: strip(a) } })) },
    ],
  };
  return `<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(p.title)}</title>
  <meta name="description" content="${esc(p.desc)}" />
  <link rel="canonical" href="${url}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="모쉼" />
  <meta property="og:title" content="${esc(p.title)}" />
  <meta property="og:description" content="${esc(p.desc)}" />
  <meta property="og:url" content="${url}" />
  <meta property="og:image" content="https://mosuim.co.kr/img/og.jpg" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:locale" content="ko_KR" />
  <meta name="twitter:card" content="summary_large_image" />
  <link rel="icon" href="img/logo.svg?v=20261220" type="image/svg+xml" />
  <link rel="icon" href="img/favicon-32.png?v=20261220" type="image/png" sizes="32x32" />
  <link rel="apple-touch-icon" href="img/logo-180.png?v=20261220" />
  <link rel="stylesheet" href="styles.css" />
  <script type="application/ld+json">
  ${JSON.stringify(ld)}
  </script>
</head>
<!-- 이 파일은 scripts/build-guides.mjs 가 만들어요. 직접 고치지 말고 스크립트를 고친 뒤 다시 실행하세요. -->
<body>
  <header id="site-header"></header>

  <main>
    <section class="page-head guide-head">
      <div class="container">
        <p class="crumb"><a href="index.html">홈</a> › <a href="care.html#learn">모<span class="semi">;</span>쉼 서비스</a> › ${p.name}</p>
        <p class="kick">모;쉼 서비스 · ${p.kick}</p>
        <div class="gtitle"><span class="gi">${svg(p.slug)}</span><h1>${p.name}</h1></div>
        <p class="page-intro">${p.intro}</p>
        <dl class="guide-chips">
${p.chips.map(([k, v]) => `          <div><dt>${k}</dt><dd>${v}</dd></div>`).join("\n")}
        </dl>
        <div class="cta-row">
          <a class="btn btn-primary btn-lg" href="${p.find}">${p.findLabel} →</a>
          <a class="btn btn-outline btn-lg" href="#cost">비용 보기</a>
        </div>
      </div>
    </section>

    <div class="container guide-layout">
      <nav class="ptoc" aria-label="이 페이지 목차"><b>이 페이지에서</b>
${toc.map(([id, t]) => `        <a href="#${id}">${t}</a>`).join("\n")}
        <a href="#faq">자주 묻는 질문</a>
      </nav>
      <div class="pmain">
${body}

      <div class="cta-band">
        <p>${p.ctaText || `가까운 ${p.name} 기관을 찾아보세요`}</p>
        <div class="btn-row"><a class="btn btn-light" href="${p.find}">${p.findLabel} →</a><a class="btn btn-ghost" href="${p.costLink || "cost.html?kind=home"}">한 달 비용 계산하기</a></div>
      </div>

      ${navRow(p.slug)}

      <section class="blk faq-blk" id="faq">
        <h2 class="section-title">자주 묻는 질문</h2>
        <div class="faq-list">
${p.faqs.map(([q, a]) => `          <details class="faq-item">
            <summary><span class="q" aria-hidden="true">Q</span><h3 class="faq-q">${q}</h3></summary>
            <p>${a}</p>
          </details>`).join("\n")}
        </div>
        <p class="faq-updated muted">내용 확인: <time datetime="${CHECKED}">${CHECKED_KO}</time> · 검토: 이영섭(주식회사 브레인메디 대표)</p>
      </section>

      ${sourceBox(p.arts)}
      </div>
    </div>
  </main>

  <footer id="site-footer"></footer>
  <script src="config.js"></script>
  <script src="js/common.js"></script>
  <script>SH.renderChrome();</script>
</body>
</html>
`;
}

const STEPS_HOME = (svc) => `<h2 class="section-title">이용 순서</h2>
      <ol class="plain-list">
        <li><b>장기요양등급 받기</b> — 국민건강보험공단에 신청해요. <a href="apply.html">신청 안내 →</a></li>
        <li><b>이용계획서 확인</b> — 등급과 함께 오는 「개인별장기요양이용계획서」에 추천 서비스와 한 달 이용 계획이 적혀 있어요.</li>
        <li><b>${svc} 기관 찾기·상담</b> — 가까운 곳 몇 군데에 문의해 이용 시간·요일, 담당 인력을 확인해요.</li>
        <li><b>계약하고 이용</b> — 기관이 급여제공계획을 세워 설명해 주고, 이용한 만큼 매달 본인부담금을 내요.</li>
      </ol>`;

const EXTRA_TIME = `<h3 class="section-title">시간·요일에 따라 더 붙는 비용 (가산)</h3>
      <ul class="plain-list">
        <li>밤 10시 ~ 아침 6시에 이용: <b>30%</b> 더</li>
        <li>일요일에 이용: <b>30%</b> 더</li>
        <li>공휴일(유급휴일)·근로자의 날에 이용: <b>50%</b> 더 (일요일과 겹치면 50%만)</li>
      </ul>`;

// ── 1. 방문요양 ──
const homecare = {
  slug: "guide-homecare", kick: "집에서 받는 돌봄", name: "방문요양", icon: "🏠",
  title: "방문요양이란? 서비스 내용·비용·이용 방법 - 모쉼",
  desc: `요양보호사가 집으로 와서 씻기·식사·이동·집안일을 돕는 방문요양. ${YEAR}년 1회 비용(30분 ${won(RATES.visit[0][1])}원~), 등급별 한 달 한도액, 인지활동형·종일 방문요양까지 공식 고시 기준으로 정리했어요.`,
  intro: "요양보호사가 집으로 와서 씻기·식사·옷 입기·이동 같은 일상생활과 집안일을 도와요. 이용한 시간만큼, 한 달 한도액 안에서 <b>비용의 15%</b>를 내요.",
  chips: [["누가", "장기요양 1~4등급 (5등급은 인지활동형 위주)"], ["누가 와요", "요양보호사"], ...costChips("1회 30분", RATES.visit[0][1])],
  find: "homecare.html", findLabel: "방문요양센터 찾기",
  arts: "제2조, 제3조, 제13조, 제15조, 제17조~제20조, 제36조의2·제36조의3",
  body: `      <h2 class="section-title">어떤 도움을 받나요?</h2>
      <div class="two-col">
        <div class="info-box">
          <strong>🧼 몸을 돌보는 일</strong>
          <p>세수·목욕 돕기, 식사 돕기, 옷 갈아입기, 자세 바꾸기, 화장실 가기, 집 안 이동 돕기</p>
        </div>
        <div class="info-box">
          <strong>🏡 집안일과 바깥일</strong>
          <p>어르신 본인을 위한 밥 짓기·청소·빨래, 병원 동행, 장보기, 관공서 방문</p>
        </div>
        <div class="info-box">
          <strong>🧠 인지·정서 돌봄</strong>
          <p>기억력·인지 활동 함께하기, 말벗·정서 지원 (정서 지원은 1회 60분까지)</p>
        </div>
        <div class="info-box warn">
          <strong>🚫 해 드릴 수 없는 일</strong>
          <p>가족만을 위한 집안일, 가게·농사 같은 생업 돕기, 여행·나들이·취미활동 동행</p>
        </div>
      </div>

      <h3 class="section-title">치매가 있다면: 인지활동형 방문요양</h3>
      <p>의사소견서에 치매가 있거나 최근 2년 안에 치매 진료를 받은 1~5등급 어르신은, 치매 교육을 받은 요양보호사에게 <b>인지활동형 방문요양</b>을 받을 수 있어요. 하루 1번, 2~3시간 동안 이용하고 그중 1시간은 꼭 인지 자극 활동을 해요.</p>
      <p class="muted small">5등급은 인지활동형 방문요양(또는 종일 방문요양)만 이용할 수 있어요. 다만 주야간보호를 하루 8시간 이상 다니는 날에는 센터 가기 전후로 옷 입기·식사 돕기 같은 방문요양을 하루 2번, 1번에 2시간까지 받을 수 있어요.</p>

      <h2 class="section-title" id="cost">비용 (${YEAR}년)</h2>
      <p>한 번 방문할 때 머문 시간에 따라 비용이 정해져요. 표의 금액은 이동 교통비를 포함한 값이에요.</p>
      ${onceTable(RATES.visit)}
      <ul class="plain-list muted small">
        <li>하루 3번까지 나눠 이용할 수 있어요 (방문 사이 간격 2시간 이상, 2시간보다 짧으면 1번으로 합쳐 계산).</li>
        <li>210분·240분 이상은 1·2등급만 하루 1번 이용할 수 있어요.</li>
      </ul>
      ${EXTRA_TIME}

      <h3 class="section-title">등급별 한 달 한도액</h3>
      ${limitTable()}

      <h3 class="section-title">가족이 쉬어야 할 때: 종일 방문요양</h3>
      <p>1·2등급이거나 치매가 있는 어르신을 집에서 돌보는 가족이 쉴 수 있도록, <b>1년에 12일 안에서</b> 요양보호사가 한 번에 <b>12시간</b> 머무는 종일 방문요양을 이용할 수 있어요(단기보호와 합쳐 12일). 1회 기본 비용은 ${won(RATES.allDay)}원이고, <b>한 달 한도액과 따로</b> 계산해요. 방문간호·주야간보호·단기보호 중 하나 이상을 함께 하는 방문요양 기관에서 제공해요.</p>

      ${STEPS_HOME("방문요양")}

      <div class="info-box">
        <strong>센터 고를 때 물어보세요</strong>
        <ul>
          <li>원하는 요일·시간에 올 수 있는 요양보호사가 있는지</li>
          <li>요양보호사가 바뀌는 경우 어떻게 하는지</li>
          <li>치매가 있다면 인지활동형 방문요양을 하는지</li>
          <li>공단 평가등급 (모쉼 검색 결과에서 볼 수 있어요)</li>
        </ul>
      </div>`,
  faqs: [
    ["방문요양은 하루에 몇 시간 받을 수 있나요?", `1번 방문은 30분부터이고 하루 3번까지 나눠 받을 수 있어요(방문 간격 2시간 이상). 1·2등급은 하루 1번 210분·240분 이상도 가능해요. 다만 한 달에 쓸 수 있는 금액(월 한도액) 안에서 이용해야 하고, 넘는 금액은 전액 본인이 내요.`],
    ["방문요양 비용은 얼마인가요?", `${YEAR}년 1회 비용은 30분 이상 ${won(RATES.visit[0][1])}원, 60분 이상 ${won(RATES.visit[1][1])}원, 120분 이상 ${won(RATES.visit[3][1])}원, 180분 이상 ${won(RATES.visit[5][1])}원이고, 일반 본인부담은 15%예요. 밤 10시~아침 6시와 일요일은 30%, 공휴일은 50%가 더 붙어요.`],
    ["요양보호사에게 가족 식사 준비나 집 전체 청소를 부탁해도 되나요?", "안 돼요. 집안일은 어르신 본인을 위한 것만 도와드릴 수 있어요. 가족만을 위한 일, 가게·농사 같은 생업 돕기, 여행·취미활동 동행은 장기요양 서비스가 아니에요."],
    ["5등급도 방문요양을 받을 수 있나요?", "5등급은 치매가 있는 어르신을 위한 인지활동형 방문요양(하루 1번 2~3시간)과 가족휴가제 종일 방문요양을 이용할 수 있어요. 주야간보호를 하루 8시간 이상 다니는 날에는 그 전후로 일반 방문요양을 하루 2번까지 받을 수 있어요."],
    ["종일 방문요양은 무엇인가요?", `1·2등급이거나 치매가 있는 어르신을 돌보는 가족이 쉴 수 있게, 요양보호사가 한 번에 12시간 머무는 서비스예요. 단기보호와 합쳐 1년에 12일까지, 월 한도액과 따로 이용할 수 있어요. ${YEAR}년 1회 기본 비용은 ${won(RATES.allDay)}원이에요.`],
  ],
};

// ── 2. 방문목욕 ──
const bath = {
  slug: "guide-bath", kick: "집에서 받는 목욕", name: "방문목욕", icon: "🛁",
  title: "방문목욕이란? 목욕 방법·1회 비용·이용 방법 - 모쉼",
  desc: `요양보호사 2명이 집으로 와서 목욕을 도와드리는 방문목욕. 목욕차량·집 안 목욕 방법별 ${YEAR}년 1회 비용(${won(RATES.bath[2][1])}원~${won(RATES.bath[0][1])}원), 본인부담 15%, 이용 횟수를 공식 고시 기준으로 정리했어요.`,
  intro: "요양보호사 <b>2명 이상</b>이 집으로 와서 욕조 목욕 등으로 몸을 씻겨 드려요. 집에서 혼자 목욕하기 어렵거나 가족이 씻겨 드리기 힘들 때 이용해요.",
  chips: [["누가", "장기요양 1~5등급"], ["누가 와요", "요양보호사 2명 이상"], ...costChips("1회 (차량 없이)", RATES.bath[2][1])],
  find: "service.html?svc=bath", findLabel: "방문목욕 하는 곳 찾기",
  arts: "제2조, 제13조, 제24조~제26조, 제32조",
  body: `      <h2 class="section-title">어떻게 목욕하나요?</h2>
      <p>어르신 몸 상태와 집 형편에 맞춰 세 가지 방법 중 하나로 해요.</p>
      <div class="two-col">
        <div class="info-box">
          <strong>🚐 목욕차량 안에서</strong>
          <p>욕조·온수 장비를 갖춘 목욕차량 안에서 목욕해요. 특수 욕조가 필요하거나 집에 욕조·온수가 없을 때.</p>
        </div>
        <div class="info-box">
          <strong>🏠 차량 장비로 집 안에서</strong>
          <p>목욕차량의 욕조·펌프·온수를 집 안으로 가져와 목욕해요.</p>
        </div>
        <div class="info-box">
          <strong>🛁 차량 없이</strong>
          <p>이동식 욕조나 집 욕조를 쓰거나, 목욕실이 있는 기관·대중목욕탕에서 목욕해요.</p>
        </div>
      </div>
      <p>목욕 준비부터 이동 돕기, 몸 씻기, 머리 감기, 옷 갈아입기, 목욕 후 정리까지 해 드려요. 안전을 위해 이동과 몸 씻기는 <b>2명 이상</b>이 함께 하고, 기관은 되도록 같은 성별의 요양보호사를 보내도록 노력해야 해요.</p>

      <h2 class="section-title" id="cost">비용 (${YEAR}년)</h2>
      ${onceTable(RATES.bath)}
      <ul class="plain-list muted small">
        <li>물·비누·수건·욕조·목욕의자·로션 같은 용품 값이 포함돼 있어서 <b>따로 내지 않아요</b>.</li>
        <li>60분 이상 해야 표의 금액이고, 40~60분이면 80%만 계산해요.</li>
        <li>요양보호사 1명이 혼자 다 했다면 비용을 청구할 수 없어요.</li>
      </ul>

      <h3 class="section-title">몇 번 받을 수 있나요?</h3>
      <p>원칙적으로 <b>주 1회</b>까지예요. 변실금·요실금 등으로 피부 관리가 꼭 필요하면 더 받을 수 있어요. 같은 기관에서 같은 날 주야간보호와 방문목욕을 함께 받으면 한 가지 비용만 계산해요.</p>

      <h3 class="section-title">등급별 한 달 한도액</h3>
      ${limitTable()}

      ${STEPS_HOME("방문목욕")}

      <div class="info-box">
        <strong>기관 고를 때 물어보세요</strong>
        <ul>
          <li>목욕차량이 있는지, 우리 집에 맞는 방법이 무엇인지</li>
          <li>같은 성별 요양보호사가 올 수 있는지</li>
          <li>원하는 요일에 올 수 있는지</li>
        </ul>
      </div>`,
  faqs: [
    ["방문목욕은 누가 이용할 수 있나요?", "장기요양 1~5등급 어르신이 이용할 수 있어요. 인지지원등급은 방문목욕을 이용할 수 없어요."],
    ["방문목욕 비용은 얼마인가요?", `${YEAR}년 1회 비용은 목욕차량 안에서 ${won(RATES.bath[0][1])}원, 차량 장비로 집 안에서 ${won(RATES.bath[1][1])}원, 차량 없이 ${won(RATES.bath[2][1])}원이고, 일반 본인부담은 15%예요. 한 달 한도액 안에서 다른 재가 서비스와 합쳐 써요.`],
    ["목욕 용품을 따로 사야 하나요?", "아니요. 물·비누·수건·욕조·목욕의자·로션 같은 용품 값은 목욕 비용에 포함돼 있어서 기관이 따로 요구할 수 없어요."],
    ["방문목욕은 일주일에 몇 번 받을 수 있나요?", "원칙적으로 주 1회까지예요. 변실금·요실금 등으로 피부 건강 관리가 꼭 필요하면 기관이 사유를 기록하고 더 제공할 수 있어요."],
    ["요양보호사가 몇 명 오나요?", "2명 이상이 와요. 안전을 위해 이동을 돕거나 몸을 씻기는 과정은 2명 이상이 함께 해야 하고, 1명이 혼자 했다면 비용을 청구할 수 없어요."],
  ],
};

// ── 3. 방문간호 ──
const nurse = {
  slug: "guide-nurse", kick: "집에서 받는 간호", name: "방문간호", icon: "🩺",
  title: "방문간호란? 방문간호지시서·1회 비용·무료 이용 - 모쉼",
  desc: `간호사 등이 집으로 와서 간호·처치·건강관리를 해 드리는 방문간호. 방문간호지시서(유효 180일)와 발급비용, ${YEAR}년 1회 비용(${won(RATES.nurse[0][1])}원~), 한도 밖·무료로 이용하는 경우까지 공식 고시 기준으로 정리했어요.`,
  intro: "간호사·간호조무사·치과위생사가 의사의 <b>방문간호지시서</b>에 따라 집으로 와서 간호와 처치, 건강관리, 구강 관리를 해 드려요.",
  chips: [["누가", "장기요양 1~5등급"], ["필요한 서류", "방문간호지시서 (180일 유효)"], ...costChips("1회 15~30분", RATES.nurse[0][1])],
  find: "service.html?svc=nurse", findLabel: "방문간호 하는 곳 찾기",
  arts: "제2조, 제13조, 제20조, 제27조~제29조, 제78조",
  body: `      <h2 class="section-title">어떤 도움을 받나요?</h2>
      <div class="two-col">
        <div class="info-box">
          <strong>💉 지시서에 따른 간호</strong>
          <p>의사·한의사·치과의사의 방문간호지시서에 적힌 간호, 처치 등 진료 보조, 구강 위생 관리</p>
        </div>
        <div class="info-box">
          <strong>🩺 건강 확인</strong>
          <p>건강 상태 확인, 혈압 등 활력징후·혈당 측정, 지남력(시간·장소 인지) 확인</p>
        </div>
        <div class="info-box">
          <strong>📋 교육·상담</strong>
          <p>통증·식사·감염·구강·약 먹는 법 관리, 보호자 교육</p>
        </div>
        <div class="info-box">
          <strong>🦵 몸 기능 지키기</strong>
          <p>관절 굳음 예방, 근력 강화, 낙상 예방 운동, 필요하면 병원·다른 기관 연결</p>
        </div>
      </div>
      <p class="muted small">처치에 쓴 소변줄(유치도뇨관)·거즈 같은 재료비와 집에서 하는 검사 비용은 방문간호 비용에 포함돼 있어서 따로 내지 않아요.</p>

      <h2 class="section-title">이용 순서</h2>
      <ol class="plain-list">
        <li><b>장기요양등급 받기</b> — <a href="apply.html">신청 안내 →</a></li>
        <li><b>방문간호 기관 찾기·상담</b> — 어떤 간호가 필요한지 먼저 이야기해요.</li>
        <li><b>방문간호지시서 받기</b> — 의사·한의사·치과의사가 <b>직접 진찰</b>한 뒤 발급해요. 발급일부터 <b>180일</b> 동안 쓸 수 있고, 상태가 바뀌면 그 안에 다시 받을 수 있어요.</li>
        <li><b>계약하고 이용</b> — 지시서 내용에 따라 간호사 등이 방문해요.</li>
      </ol>

      <h3 class="section-title">방문간호지시서 발급비용 (1회)</h3>
      <div class="table-wrap">
        <table class="benefit-table guide-table">
          <thead><tr><th>발급하는 곳</th><th>어르신이 찾아갈 때</th><th>의사가 집으로 올 때</th></tr></thead>
          <tbody>
${RATES.order.map(([n, a, b]) => `            <tr><th>${n}</th><td>${won(a)}원</td><td>${won(b)}원</td></tr>`).join("\n")}
          </tbody>
        </table>
      </div>
      <p class="muted small">진찰료·왕진 교통비는 따로 받지 않아요. 지시서 발급비용은 한 달 한도액과 별도로 계산해요. 본인이 내는 금액은 발급 기관에 확인하세요.</p>

      <h2 class="section-title" id="cost">비용 (${YEAR}년)</h2>
      ${onceTable(RATES.nurse)}
      ${EXTRA_TIME}

      <h3 class="section-title">한도와 따로, 또는 무료로 이용할 수 있는 경우</h3>
      <ul class="plain-list">
        <li><b>방문요양·방문목욕을 이용하는 1·2등급</b>(그리고 간호·처치가 필요하다고 조사된 3~5등급)은 한 달에 1번, <b>월 한도액과 상관없이</b> 예방관리 방문간호를 받을 수 있어요. 이때 본인부담은 내요.</li>
        <li><b>처음 등급을 받은 치매 어르신</b>(1~5등급)은 등급을 받은 날부터 60일 안에 <b>총 4번</b>(한 달 2번까지) 방문간호를 한도와 상관없이 받고, <b>본인부담이 없어요</b>. 치매 교육을 받은 간호사 등이 치매 돌봄 정보·상담을 해 드려요.</li>
        <li><b>1·2등급이 방문간호를 처음 이용하면</b> 3번까지는 본인부담 없이 이용할 수 있어요.</li>
      </ul>

      <h3 class="section-title">등급별 한 달 한도액</h3>
      ${limitTable()}

      <div class="info-box warn">
        <strong>알아 두세요</strong>
        <ul>
          <li>방문간호는 지시서 범위 안에서 해요. 상태가 바뀌어 다른 처치가 필요하면 간호사가 지시서를 발급한 의사와 상의해요.</li>
          <li>인지지원등급은 방문간호를 이용할 수 없어요.</li>
        </ul>
      </div>`,
  faqs: [
    ["방문간호지시서는 어디서 받나요?", "병원·의원이나 보건소에서 의사·한의사·치과의사가 직접 진찰한 뒤 발급해요. 발급일부터 180일 동안 유효하고, 상태가 바뀌면 그 안에 다시 받을 수 있어요."],
    ["방문간호지시서 발급비용은 얼마인가요?", `${YEAR}년 기준으로 병원·의원에 찾아가면 ${won(RATES.order[0][1])}원, 의사가 집으로 오면 ${won(RATES.order[0][2])}원이에요. 보건소·보건지소는 찾아가면 ${won(RATES.order[1][1])}원, 집으로 오면 ${won(RATES.order[1][2])}원이에요. 진찰료·교통비는 따로 받지 않고, 한 달 한도액과 별도예요.`],
    ["방문간호 1회 비용은 얼마인가요?", `${YEAR}년 기준 15~30분 ${won(RATES.nurse[0][1])}원, 30~60분 ${won(RATES.nurse[1][1])}원, 60분 이상 ${won(RATES.nurse[2][1])}원이고 일반 본인부담은 15%예요. 처치 재료비와 집에서 하는 검사비가 포함돼 있어요.`],
    ["방문간호를 무료로 받을 수 있나요?", "처음 등급을 받은 치매 어르신은 60일 안에 총 4번(한 달 2번까지) 본인부담 없이 받을 수 있어요. 1·2등급이 방문간호를 처음 이용하면 3번까지 본인부담 없이 이용할 수 있어요."],
    ["방문간호는 누가 오나요?", "간호사, 간호조무사, 치과위생사가 와요. 기관에 소속된 인력이 지시서 내용에 따라 방문해요."],
  ],
};

// ── 4. 주야간보호 ──
const dayRows = RATES.day.map(([n, vals]) => `            <tr><th>${n}</th>${vals.map((v) => `<td>${won(v)}</td>`).join("")}</tr>`).join("\n");
const daycare = {
  slug: "guide-daycare", kick: "낮 동안 센터에서", name: "주야간보호", icon: "🚐",
  title: "주야간보호란? 하루 비용·이용 시간·한도 추가 - 모쉼",
  desc: `낮 동안 센터에서 식사·돌봄·인지 프로그램을 받고 저녁에 집으로 돌아오는 주야간보호. ${YEAR}년 등급·시간별 하루 비용, 월 15일 이상 이용 시 한도 추가, 치매전담실까지 공식 고시 기준으로 정리했어요.`,
  intro: "어르신이 낮(또는 밤) 동안 센터에 머물며 식사·돌봄·운동·인지 프로그램을 받고 집으로 돌아와요. 가족이 낮에 일하거나 하루 종일 돌보기 어려울 때 많이 이용해요.",
  chips: [["누가", "장기요양 1~5등급·인지지원등급"], ["이용 시간", "보통 오전 8시 ~ 밤 10시 사이"], ...costChips("하루 3~6시간 (5등급·인지지원)", RATES.day[0][1][4])],
  find: "daycare.html", findLabel: "주야간보호센터 찾기",
  arts: "제2조, 제13조, 제30조~제34조, 제74조",
  body: `      <h2 class="section-title">어떤 도움을 받나요?</h2>
      <div class="two-col">
        <div class="info-box">
          <strong>🍚 식사와 생활</strong>
          <p>식사, 화장실·이동 돕기, 건강·위생 관리</p>
        </div>
        <div class="info-box">
          <strong>🧩 프로그램</strong>
          <p>몸 상태에 맞는 운동, 인지 활동, 사회 적응 훈련. 5등급·인지지원등급은 갈 때마다 인지활동 프로그램을 받아요.</p>
        </div>
        <div class="info-box">
          <strong>👨‍👩‍👧 가족 지원</strong>
          <p>가족 교육·상담, 가족이 함께하는 프로그램</p>
        </div>
        <div class="info-box">
          <strong>🚐 오가는 차량</strong>
          <p>많은 센터가 집까지 차량(송영)으로 모셔 오고 모셔다 드려요. 이동 서비스 비용은 한 달 한도액과 따로 계산해요.</p>
        </div>
      </div>
      <p class="muted small">센터는 보통 오전 8시~밤 10시 사이에 운영하고, 밤 12시 이후나 24시간 넘게 보호할 수는 없어요(천재지변 등 부득이한 경우 제외).</p>

      <h2 class="section-title" id="cost">하루 비용 (${YEAR}년, 원)</h2>
      <div class="table-wrap">
        <table class="benefit-table guide-table guide-table-wide">
          <thead><tr><th>머문 시간</th><th>1등급</th><th>2등급</th><th>3등급</th><th>4등급</th><th>5등급</th><th>인지지원</th></tr></thead>
          <tbody>
${dayRows}
          </tbody>
        </table>
      </div>
      <p class="muted small">일반 본인부담은 15%예요. 예) 3등급이 하루 8~10시간씩 한 달 20일 다니면 ${won(RATES.day[2][1][2])}원 × 20일 = ${won(RATES.day[2][1][2] * 20)}원, 본인부담은 약 ${won(part(RATES.day[2][1][2] * 20, HOME_RATE))}원이에요. <b>식사재료비 등 비급여</b>는 따로 내요.</p>

      <h3 class="section-title">등급별 한 달 한도액</h3>
      ${limitTable()}

      <h3 class="section-title">자주 다니면 한도가 늘어나요</h3>
      <ul class="plain-list">
        <li>한 달에 <b>15일 이상(하루 8시간 이상)</b> 다니면 한도액이 1·2등급은 <b>10%</b>, 3~5등급은 <b>20%</b>까지 늘어나요. (가족인 요양보호사에게 방문요양을 받은 달은 제외)</li>
        <li><b>치매전담실</b>에 한 달 15일 이상(하루 8시간 이상) 다니면 한도액이 <b>50%</b>까지 늘어나요.</li>
        <li>인지지원등급이 치매전담실에 한 달 9일 이상(하루 8시간 이상) 다니면 <b>30%</b>까지 늘어나요.</li>
      </ul>

      ${STEPS_HOME("주야간보호")}

      <div class="info-box">
        <strong>센터 고를 때 물어보세요</strong>
        <ul>
          <li>우리 집이 차량 운행 지역인지, 몇 시에 오고 가는지</li>
          <li>하루 일과표와 식사, 한 달 식비 등 비급여 금액</li>
          <li>치매가 있다면 치매전담실이 있는지</li>
          <li>공단 평가등급과 빈자리 (모쉼 검색 결과에서 볼 수 있어요)</li>
        </ul>
      </div>`,
  faqs: [
    ["주야간보호는 누가 이용할 수 있나요?", "장기요양 1~5등급과 인지지원등급 어르신이 이용할 수 있어요. 5등급과 인지지원등급은 갈 때마다 인지활동 프로그램을 받아요."],
    ["주야간보호 하루 비용은 얼마인가요?", `등급과 머문 시간에 따라 달라요. ${YEAR}년 8~10시간 기준 1등급 ${won(RATES.day[2][1][0])}원, 3등급 ${won(RATES.day[2][1][2])}원, 5등급 ${won(RATES.day[2][1][4])}원이고 일반 본인부담은 15%예요. 식사재료비 등 비급여는 따로 내요.`],
    ["주야간보호를 자주 다니면 한도가 늘어나나요?", "네. 한 달 15일 이상(하루 8시간 이상) 다니면 1·2등급은 한도액의 10%, 3~5등급은 20%까지 더 쓸 수 있어요. 치매전담실은 50%, 인지지원등급이 치매전담실을 월 9일 이상 다니면 30%까지 늘어나요."],
    ["밤에도 맡길 수 있나요?", "보통 오전 8시~밤 10시 사이에 운영하고, 밤 12시 이후나 24시간 넘게 보호할 수는 없어요. 며칠 동안 맡겨야 한다면 단기보호를 알아보세요."],
    ["센터까지 오가는 차량 비용은 따로 내나요?", "이동 서비스 비용은 한 달 한도액과 따로 계산돼요. 운행 지역과 시간은 센터마다 다르니 상담할 때 확인하세요."],
  ],
};

// ── 5. 단기보호 ──
const shortP = {
  slug: "guide-short", kick: "며칠 동안 맡기기", name: "단기보호", icon: "🛌",
  title: "단기보호란? 이용 기간·하루 비용·가족휴가제 - 모쉼",
  desc: `가족이 여행·병원·경조사로 돌보기 어려울 때 며칠 동안 기관에 머무는 단기보호. 월 9일·연장 규칙, 가족휴가제(연 12일), ${YEAR}년 하루 비용(${won(RATES.short[4])}원~)을 공식 고시 기준으로 정리했어요.`,
  intro: "가족이 여행·병원 치료·경조사 등으로 잠시 돌보기 어려울 때, 어르신이 <b>며칠 동안 기관에 머물며</b> 식사와 돌봄을 받아요.",
  chips: [["누가", "장기요양 1~5등급 (인지지원등급은 가족휴가제로)"], ["기간", "한 달 9일 이내"], ...costChips("하루 (5등급)", RATES.short[4])],
  find: "service.html?svc=short", findLabel: "단기보호 하는 곳 찾기",
  arts: "제2조, 제13조, 제36조~제38조",
  body: `      <h2 class="section-title">어떤 도움을 받나요?</h2>
      <p>기관에 머무는 동안 <b>하루 3번 이상 식사</b>, 건강·위생 관리, 몸 상태에 맞는 운동, 심신 기능을 지키는 프로그램을 받아요.</p>

      <h2 class="section-title">얼마나 머물 수 있나요?</h2>
      <ul class="plain-list">
        <li>기본은 <b>한 달 9일 이내</b>예요.</li>
        <li>가족의 외출·병원 치료·경조사, 이사·공사 같은 갑작스러운 사정이 있으면 <b>월 한도액과 상관없이</b> 1번에 9일 이내로, <b>1년에 4번까지</b> 더 이용할 수 있어요.</li>
      </ul>

      <h3 class="section-title">가족휴가제: 1년에 12일, 한도와 따로</h3>
      <p>1·2등급이거나 치매가 있는 어르신을 집에서 돌보는 가족이 쉴 수 있도록, <b>1년에 12일 안에서 월 한도액과 상관없이</b> 단기보호(또는 종일 방문요양)를 이용할 수 있어요. 인지지원등급 어르신도 이 제도로 단기보호를 이용할 수 있어요.</p>

      <h2 class="section-title" id="cost">하루 비용 (${YEAR}년)</h2>
      ${onceTable(RATES.short.map((v, i) => [GRADES[i], v]), "하루")}
      <ul class="plain-list muted small">
        <li>하루는 0시~24시 기준이에요. 들어가는 날·나오는 날 머문 시간이 12시간보다 짧으면 그날은 50%만 계산해요.</li>
        <li>식사재료비 등 비급여 금액은 기관에 확인하세요.</li>
      </ul>

      <h3 class="section-title">등급별 한 달 한도액</h3>
      ${limitTable()}

      ${STEPS_HOME("단기보호")}

      <div class="info-box">
        <strong>기관 고를 때 물어보세요</strong>
        <ul>
          <li>원하는 날짜에 자리가 있는지 (미리 예약)</li>
          <li>먹는 약·식사 주의사항을 어떻게 챙기는지</li>
          <li>식사재료비 등 하루 비급여 금액</li>
        </ul>
      </div>`,
  faqs: [
    ["단기보호는 며칠 동안 이용할 수 있나요?", "한 달 9일 이내가 기본이에요. 가족의 외출·병원 치료·경조사나 이사·공사 같은 갑작스러운 사정이 있으면 월 한도액과 상관없이 1번에 9일 이내로 1년에 4번까지 더 이용할 수 있어요."],
    ["단기보호 하루 비용은 얼마인가요?", `${YEAR}년 하루 비용은 1등급 ${won(RATES.short[0])}원, 2등급 ${won(RATES.short[1])}원, 3등급 ${won(RATES.short[2])}원, 4등급 ${won(RATES.short[3])}원, 5등급 ${won(RATES.short[4])}원이고 일반 본인부담은 15%예요. 식사재료비 등 비급여는 기관에 확인하세요.`],
    ["가족휴가제는 무엇인가요?", "1·2등급이거나 치매가 있는 어르신을 돌보는 가족이 쉴 수 있게, 1년에 12일 안에서 월 한도액과 상관없이 단기보호나 종일 방문요양(12시간)을 이용하는 제도예요."],
    ["인지지원등급도 단기보호를 이용할 수 있나요?", "네. 인지지원등급은 가족휴가제로 단기보호를 이용할 수 있어요."],
  ],
};

// ── 6. 요양원 ──
const facRows = (arr) => arr.map((v, i) => `            <tr><th>${["1등급", "2등급", "3~5등급 (입소 인정받은 경우)"][i]}</th><td>${won(v)}원</td><td>약 ${won(part(v, FAC_RATE))}원</td><td>약 ${won(part(v * 30, FAC_RATE))}원</td></tr>`).join("\n");
const nursing = {
  slug: "guide-nursing", kick: "입소해서 생활", name: "요양원", icon: "🛏️",
  title: "요양원이란? 입소 조건·하루 비용·한 달 본인부담 - 모쉼",
  desc: `요양원(노인요양시설)에 입소하면 무엇을 받는지, 누가 입소할 수 있는지, ${YEAR}년 등급별 하루 비용(${won(RATES.nursingA[0])}원 등)과 한 달 본인부담(20%), 비급여까지 공식 고시 기준으로 정리했어요.`,
  intro: "어르신이 시설에 <b>입소해 생활하며</b> 24시간 식사·위생·이동 돌봄과 건강관리, 프로그램을 받아요. 집에서 돌보기 어려울 때 알아봐요.",
  chips: [["누가", "장기요양 1·2등급 (3~5등급은 인정받은 경우)"], ["생활", "시설에 입소해 24시간"], ...costChips("하루 (3~5등급)", RATES.nursingA[2], FAC_RATE)],
  find: "nursinghome.html", findLabel: "요양원 찾기",
  costLink: "cost.html",
  arts: "제2조, 제43조, 제44조",
  body: `      <h2 class="section-title">누가 입소할 수 있나요?</h2>
      <p>원칙적으로 <b>장기요양 1·2등급</b>이 입소해요. 3~5등급은 다음 중 하나에 해당해 등급판정위원회에서 시설 돌봄이 필요하다고 인정받으면 입소할 수 있어요.</p>
      <ul class="plain-list">
        <li>주로 돌보는 가족이 돌보기 어려운 경우</li>
        <li>사는 곳 환경이 나빠 시설 입소가 불가피한 경우</li>
        <li>치매 등으로 인한 문제 행동 때문에 집에서 서비스를 받기 어려운 경우</li>
      </ul>
      <p class="muted small">인지지원등급은 요양원에 입소할 수 없어요.</p>

      <h2 class="section-title">어떤 돌봄을 받나요?</h2>
      <div class="two-col">
        <div class="info-box">
          <strong>🍚 매일 생활</strong>
          <p>하루 3번 이상 식사, 주 1번 이상 목욕, 매일 화장실·입안 청결 관리, 이동·자세 바꾸기</p>
        </div>
        <div class="info-box">
          <strong>🩺 건강관리</strong>
          <p>계약의사가 한 달에 2번 이상 진찰, 약 관리, 낙상·욕창 예방</p>
        </div>
        <div class="info-box">
          <strong>🧩 프로그램</strong>
          <p>기능 회복 훈련, 인지·여가 프로그램, 정기 상담, 가족이 함께하는 프로그램</p>
        </div>
        <div class="info-box warn">
          <strong>🚫 묶거나 가두면 안 돼요</strong>
          <p>생명·신체에 위험이 아주 큰 경우가 아니면 어르신을 격리하거나 억제대로 묶을 수 없어요.</p>
        </div>
      </div>

      <h2 class="section-title" id="cost">비용 (${YEAR}년)</h2>
      <p>하루 비용이 정해져 있고, 일반 본인부담은 <b>20%</b>예요. 표는 요양보호사를 입소자 2.1명당 1명 이상 둔 요양원 기준이에요.</p>
      <div class="table-wrap">
        <table class="benefit-table guide-table">
          <thead><tr><th>등급</th><th>하루 비용</th><th>하루 본인부담 (20%)</th><th>30일 본인부담</th></tr></thead>
          <tbody>
${facRows(RATES.nursingA)}
          </tbody>
        </table>
      </div>
      <ul class="plain-list muted small">
        <li>요양보호사를 2.1명당 1명보다 적게 둔 요양원은 하루 ${won(RATES.nursingB[0])}원(1등급)·${won(RATES.nursingB[1])}원(2등급)·${won(RATES.nursingB[2])}원(3~5등급)이에요.</li>
        <li>9명 이하가 사는 노인요양공동생활가정은 하루 ${won(RATES.group[0])}원(1등급)·${won(RATES.group[1])}원(2등급)·${won(RATES.group[2])}원(3~5등급)이에요.</li>
        <li>감경 대상은 본인부담 12%·8%, 기초생활수급자는 0%예요.</li>
      </ul>
      <div class="info-box warn">
        <strong>따로 내는 비용 (비급여)</strong>
        <p>식사재료비, 1·2인실을 쓸 때의 상급침실료, 이·미용비 등은 장기요양보험이 내 주지 않아서 <b>전액 본인</b>이 내요. 시설마다 달라서 상담할 때 꼭 한 달 총액을 물어보세요.</p>
      </div>

      <h2 class="section-title">입소 순서</h2>
      <ol class="plain-list">
        <li><b>장기요양등급 받기</b> — <a href="apply.html">신청 안내 →</a></li>
        <li><b>요양원 찾기·비교</b> — 평가등급, 빈자리, 거리, 비급여 금액을 비교해요.</li>
        <li><b>견학하고 상담</b> — 직접 가서 방·식사·분위기를 보세요. 모쉼에서 견학 신청을 할 수 있어요.</li>
        <li><b>계약하고 입소</b> — 장기요양인정서, 건강 관련 서류 등을 시설 안내에 따라 준비해요.</li>
      </ol>

      <div class="info-box">
        <strong>요양원 고를 때 확인하세요</strong>
        <ul>
          <li>공단 평가등급과 빈자리·대기 인원</li>
          <li>방 구성(몇 인실)과 상급침실료, 한 달 식재료비</li>
          <li>간호사가 있는지, 협약 병원은 어디인지</li>
          <li>가족이 찾아가기 쉬운 거리인지</li>
        </ul>
      </div>`,
  faqs: [
    ["요양원은 누가 입소할 수 있나요?", "원칙적으로 장기요양 1·2등급이 입소해요. 3~5등급은 가족이 돌보기 어렵거나, 사는 곳 환경이 나쁘거나, 치매로 인한 문제 행동이 있어 등급판정위원회에서 시설 돌봄이 필요하다고 인정받은 경우에만 입소할 수 있어요."],
    ["요양원 한 달 비용은 얼마인가요?", `${YEAR}년 하루 비용은 1등급 ${won(RATES.nursingA[0])}원, 2등급 ${won(RATES.nursingA[1])}원, 3~5등급 ${won(RATES.nursingA[2])}원이고 일반 본인부담은 20%예요. 30일이면 1등급 약 ${won(part(RATES.nursingA[0] * 30, FAC_RATE))}원이고, 식재료비·상급침실료·이미용비 같은 비급여는 따로 내요.`],
    ["요양원에서는 의사 진료를 받을 수 있나요?", "요양원은 계약의사를 두거나 협약 의료기관과 협력해야 하고, 계약의사가 한 달에 2번 이상 어르신을 진찰해요. 진찰 비용 일부는 본인이 내요."],
    ["요양원과 요양병원은 무엇이 다른가요?", "요양원은 장기요양보험으로 돌봄을 받는 생활 시설이고 장기요양등급이 있어야 입소해요. 요양병원은 건강보험으로 치료를 받는 병원이라 등급이 없어도 입원할 수 있어요."],
  ],
};

// ── 7. 치매전담 보호 ──
const demDayRows = RATES.demDay.map(([n, vals]) => `            <tr><th>${n}</th>${vals.map((v) => `<td>${won(v)}</td>`).join("")}</tr>`).join("\n");
const demFacRow = (name, arr) => `            <tr><th>${name}</th>${arr.map((v) => `<td>${won(v)}원<br><span class="muted small">본인 약 ${won(part(v, FAC_RATE))}원</span></td>`).join("")}</tr>`;
const dementia = {
  slug: "guide-dementia", kick: "치매 어르신 전담 공간", name: "치매전담 보호", icon: "🧠",
  title: "치매전담 보호란? 치매전담실·이용 대상·하루 비용 - 모쉼",
  desc: `치매 어르신만 따로 모시는 치매전담 주야간보호·치매전담실(요양원)·치매전담형 공동생활가정. 누가 이용할 수 있는지, 전문 프로그램, ${YEAR}년 하루 비용과 한도 50% 추가까지 공식 고시 기준으로 정리했어요.`,
  intro: "치매가 있는 어르신만 따로 모시는 <b>전담 공간</b>이에요. 치매 전문교육을 받은 요양보호사가 일반실과 나뉜 공간에서 인지·운동 프로그램을 매일 제공해요. 낮에만 다니는 <b>치매전담 주야간보호</b>와, 입소해 생활하는 <b>요양원 치매전담실·치매전담형 공동생활가정</b>이 있어요.",
  chips: [["누가", "치매가 있는 2~5등급·인지지원등급"], ["종류", "주야간보호 치매전담실 / 요양원 치매전담실"], ...costChips("주야간 하루 3~6시간 (5등급·인지지원)", RATES.demDay[0][1][3])],
  find: "service.html?svc=dementia", findLabel: "치매전담 주야간보호 찾기",
  arts: "제13조, 제70조~제75조",
  body: `      <h2 class="section-title">일반 시설과 무엇이 다른가요?</h2>
      <div class="two-col">
        <div class="info-box">
          <strong>🚪 따로 나뉜 공간</strong>
          <p>치매 어르신만 생활하는 전담실이에요. 프로그램도 일반실 어르신과 함께하지 않아요.</p>
        </div>
        <div class="info-box">
          <strong>🎓 치매 전문 인력</strong>
          <p>치매전문교육을 받은 시설장·프로그램관리자·치매전문요양보호사가 있어요. 전담실 요양보호사는 일반실과 함께 쓰지 않아요(밤 10시~아침 6시, 차량 운행 때 제외).</p>
        </div>
        <div class="info-box">
          <strong>🧩 정해진 프로그램</strong>
          <p>날짜·장소를 익히는 현실인식훈련과 운동, 인지자극·음악 같은 함께하는 활동을 어르신 상태에 맞춰 계획해서 해요.</p>
        </div>
        <div class="info-box">
          <strong>👨‍👩‍👧 가족 교육·참여</strong>
          <p>가족 교육·상담과 가족이 함께하는 프로그램도 꼭 해야 해요.</p>
        </div>
      </div>

      <h2 class="section-title">누가 이용할 수 있나요?</h2>
      <ul class="plain-list">
        <li><b>2~4등급</b> 중 의사소견서에 치매가 적혀 있거나 <b>최근 2년 안에 치매 진료</b>를 받은 분 (2등급은 일부 제외)</li>
        <li><b>5등급</b> (치매 특별등급)</li>
        <li><b>인지지원등급</b> — 주야간보호 치매전담실만 이용할 수 있어요.</li>
      </ul>
      <p class="muted small">1등급은 이용 대상이 아니에요. 요양원 치매전담실·공동생활가정에서 지내다 1·2등급(이용 대상이 아닌 경우)으로 바뀌면 바뀐 날부터 90일까지는 계속 지낼 수 있어요.</p>

      <h2 class="section-title" id="cost">치매전담 주야간보호 하루 비용 (${YEAR}년, 원)</h2>
      <div class="table-wrap">
        <table class="benefit-table guide-table guide-table-wide">
          <thead><tr><th>머문 시간</th><th>2등급</th><th>3등급</th><th>4등급</th><th>5등급</th><th>인지지원</th></tr></thead>
          <tbody>
${demDayRows}
          </tbody>
        </table>
      </div>
      <p class="muted small">일반 본인부담은 15%예요. 예) 5등급이 하루 8~10시간씩 한 달 20일 다니면 ${won(RATES.demDay[2][1][3])}원 × 20일 = ${won(RATES.demDay[2][1][3] * 20)}원, 본인부담은 약 ${won(part(RATES.demDay[2][1][3] * 20, HOME_RATE))}원이에요. 식사재료비 등 비급여는 따로 내요.</p>

      <h3 class="section-title">자주 다니면 한도가 많이 늘어나요</h3>
      <ul class="plain-list">
        <li>치매전담실에 한 달 <b>15일 이상(하루 8시간 이상)</b> 다니면 한 달 한도액이 <b>50%</b>까지 늘어나요. (일반 주야간보호는 10~20%)</li>
        <li>인지지원등급은 한 달 <b>9일 이상(하루 8시간 이상)</b> 다니면 <b>30%</b>까지 늘어나요.</li>
      </ul>
      ${limitTable()}

      <h2 class="section-title">요양원 치매전담실·공동생활가정 하루 비용 (${YEAR}년)</h2>
      <p>입소해서 생활하는 곳이에요. 일반 본인부담은 <b>20%</b>예요. 치매전담실은 방 크기·인원 기준에 따라 가형·나형으로 나뉘어요.</p>
      <div class="table-wrap">
        <table class="benefit-table guide-table">
          <thead><tr><th>구분</th><th>2등급</th><th>3~5등급</th></tr></thead>
          <tbody>
${demFacRow("요양원 치매전담실 가형", RATES.demRoomA)}
${demFacRow("요양원 치매전담실 나형", RATES.demRoomB)}
${demFacRow("치매전담형 노인요양공동생활가정", RATES.demGroup)}
          </tbody>
        </table>
      </div>
      <p class="muted small">30일이면 3~5등급 가형 본인부담은 약 ${won(part(RATES.demRoomA[1] * 30, FAC_RATE))}원이에요. 식재료비·상급침실료·이미용비 같은 비급여는 전액 본인이 내요. 감경 대상은 본인부담 12%·8%, 기초생활수급자는 0%예요.</p>

      <h2 class="section-title">이용 순서</h2>
      <ol class="plain-list">
        <li><b>장기요양등급 받기</b> — 치매 진단이 있다면 의사소견서에 꼭 적어 달라고 하세요. <a href="apply.html">신청 안내 →</a></li>
        <li><b>치매전담실이 있는 곳 찾기</b> — 주야간보호는 모쉼 "서비스로 찾기"에서 치매전담 주야간보호를 고르면 나와요. 요양원은 상담할 때 치매전담실이 있는지 물어보세요.</li>
        <li><b>상담·견학</b> — 하루 일과, 프로그램, 비급여 금액을 확인해요.</li>
        <li><b>계약하고 이용 시작</b></li>
      </ol>

      <div class="info-box">
        <strong>고를 때 물어보세요</strong>
        <ul>
          <li>치매전담실 정원과 지금 빈자리</li>
          <li>치매전문요양보호사가 몇 명인지, 프로그램 일과표</li>
          <li>배회·낙상을 어떻게 막는지, 가족 교육은 언제 하는지</li>
          <li>식사재료비 등 한 달 비급여 금액</li>
        </ul>
      </div>`,
  faqs: [
    ["치매전담 보호는 누가 이용할 수 있나요?", "치매 진단(의사소견서 치매 기재 또는 최근 2년 안 치매 진료)이 있는 2~4등급, 5등급, 그리고 인지지원등급이 이용할 수 있어요. 인지지원등급은 주야간보호 치매전담실만 이용할 수 있고, 1등급은 이용 대상이 아니에요."],
    ["치매전담 주야간보호 하루 비용은 얼마인가요?", `${YEAR}년 하루 8~10시간 기준 2등급 ${won(RATES.demDay[2][1][0])}원, 3등급 ${won(RATES.demDay[2][1][1])}원, 5등급 ${won(RATES.demDay[2][1][3])}원이고 일반 본인부담은 15%예요. 식사재료비 등 비급여는 따로 내요.`],
    ["치매전담실을 다니면 한도가 얼마나 늘어나나요?", "한 달 15일 이상(하루 8시간 이상) 다니면 등급별 한 달 한도액이 50%까지 늘어나요. 인지지원등급은 한 달 9일 이상 다니면 30%까지 늘어나요."],
    ["요양원 치매전담실 비용은 얼마인가요?", `${YEAR}년 하루 비용은 가형 2등급 ${won(RATES.demRoomA[0])}원·3~5등급 ${won(RATES.demRoomA[1])}원, 나형 2등급 ${won(RATES.demRoomB[0])}원·3~5등급 ${won(RATES.demRoomB[1])}원이고 일반 본인부담은 20%예요. 비급여는 따로 내요.`],
    ["일반 주야간보호와 무엇이 다른가요?", "치매 어르신만 따로 생활하는 공간에서, 치매전문교육을 받은 인력이 현실인식훈련·인지자극·음악 활동과 가족 교육 같은 정해진 프로그램을 제공해요. 비용은 조금 더 높지만 한도가 50%까지 늘어나요."],
  ],
};

const PAGES = [homecare, bath, nurse, daycare, shortP, nursing, dementia];
for (const p of PAGES) {
  writeFileSync(join(ROOT, `${p.slug}.html`), page(p));
  console.log("✔", `${p.slug}.html`);
}
