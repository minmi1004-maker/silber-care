// Vercel 서버 함수: /api/ltc-detail?code=14128000639&pttn=A03
// 국민건강보험공단 「장기요양기관 시설별 상세조회 서비스」를 서버에서 대신 불러와요.
// 인증키는 Vercel 환경변수 DATA_GO_KR_KEY 에만 두고 브라우저로 보내지 않습니다.
// 같은 시설 결과는 CDN에 하루 동안 저장해서 하루 호출 한도(개발계정 10,000건)를 아껴요.

const BASE = "https://apis.data.go.kr/B550928/getLtcInsttDetailInfoService02";

const parseItems = (xml) =>
  [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, inner]) => {
    const o = {};
    for (const [, tag, val] of inner.matchAll(/<(\w+)>([\s\S]*?)<\/\1>/g)) {
      o[tag] = val.replace(/<!\[CDATA\[|\]\]>/g, "")
        .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&")
        .trim();
    }
    return o;
  });

async function call(key, op, code, pttn) {
  const qs = new URLSearchParams({ serviceKey: key, longTermAdminSym: code, adminPttnCd: pttn, pageNo: "1", numOfRows: "50" });
  const res = await fetch(`${BASE}/${op}?${qs}`, { signal: AbortSignal.timeout(8000) });
  const xml = await res.text();
  const rc = xml.match(/<resultCode>([^<]*)<\/resultCode>/)?.[1];
  const auth = xml.match(/<returnAuthMsg>([^<]*)<\/returnAuthMsg>/)?.[1];
  if (!res.ok || auth || (rc && rc !== "00")) throw new Error(`HTTP ${res.status} ${auth || rc || ""}`.trim());
  return parseItems(xml);
}

const num = (v) => (v === undefined || v === "" ? null : Number(v));
const sum = (...vs) => (vs.every((v) => v == null) ? null : vs.reduce((s, v) => s + (v || 0), 0));

// 인력현황 항목 중 이름이 분명한 것만 보여줘요
const STAFF = [
  ["요양보호사", ["recuProt_1", "recuProt_2"]],
  ["사회복지사", ["socWel"]],
  ["간호사", ["nur"]],
  ["간호조무사", ["nurArticle"]],
  ["물리치료사", ["physicalMTret"]],
  ["작업치료사", ["wrkMTret"]],
  ["영양사", ["nut"]],
  ["조리원", ["cook"]],
];

module.exports = async (req, res) => {
  const { code = "", pttn = "" } = req.query || {};
  if (!/^\d{11}$/.test(code) || !/^[A-Z]\d{2}$/.test(pttn)) {
    res.status(400).json({ error: "잘못된 요청" });
    return;
  }
  let key = (process.env.DATA_GO_KR_KEY || "").trim();
  // Encoding 키(%2B 등 포함)를 넣었어도 동작하도록 원래 값으로 되돌림
  if (/%[0-9A-F]{2}/i.test(key)) { try { key = decodeURIComponent(key); } catch {} }
  if (!key) {
    res.status(503).json({ error: "상세조회 서비스가 아직 설정되지 않았어요" });
    return;
  }
  const ops = {
    general: "getGeneralSttusDetailInfoItem02",
    staff: "getStaffSttusDetailInfoItem02",
    rooms: "getInsttSttusDetailInfoItem02",
    etc: "getInsttEtcDetailInfoItem02",
    people: "getAceptncNmprDetailInfoItem02",
    nonpay: "getNonBenefitSttusDetailInfoList02",
    programs: "getProgramSttusDetailInfoList02",
  };
  const names = Object.keys(ops);
  const results = await Promise.allSettled(names.map((n) => call(key, ops[n], code, pttn)));
  const got = Object.fromEntries(names.map((n, i) => [n, results[i].status === "fulfilled" ? results[i].value : null]));
  if (results.every((r) => r.status === "rejected")) {
    // 원인 확인용 (키는 포함되지 않음)
    const reason = String(results[0].reason?.cause?.code || results[0].reason?.message || "").slice(0, 120);
    res.status(502).json({ error: "공단 서비스에 연결하지 못했어요", reason });
    return;
  }

  const g = got.general?.[0] || {};
  const s = got.staff?.[0];
  const r = got.rooms?.[0];
  const e = got.etc?.[0] || {};
  const p = got.people?.[0];
  const tel = [g.locTelNo_1, g.locTelNo_2, g.locTelNo_3].filter(Boolean).join("-");

  const body = {
    phone: /^\d{2,4}-\d{3,4}-\d{4}$/.test(tel) ? tel : null,
    address: (g.adminAddr || "").replace(/\s+/g, " ").trim() || null,
    homepage: /^https?:\/\/\S+$/i.test(e.hmpgAddr || "") ? e.hmpgAddr : null,
    parking: e.pkngEquip || null,
    transit: e.tfMth || null,
    people: p ? {
      capacity: num(p.totPer),
      now: sum(num(p.maNowPer), num(p.fmNowPer)),
      waiting: sum(num(p.maRsvPer), num(p.fmRsvPer)),
    } : null,
    rooms: r ? [1, 2, 3, 4].map((n) => ({ beds: n, count: num(r[`prsnRoomreal${n}`]) || 0 })).filter((x) => x.count > 0) : null,
    staff: s ? STAFF.map(([label, keys]) => ({ label, count: sum(...keys.map((k) => num(s[k]))) || 0 })).filter((x) => x.count > 0) : null,
    // 비급여: 종류 코드 설명이 공개 문서에 없어, 식사처럼 내용으로 분명한 것만 이름을 붙여요
    meal: (got.nonpay || []).find((x) => /\d식/.test(x.prodBase || ""))?.prodBase || null,
    nonpayUpdated: (got.nonpay || [])[0]?.uptDt || null,
    programs: got.programs ? [...new Set(got.programs.map((x) => (x.pgmNm || "").trim()).filter(Boolean))] : null,
  };
  res.setHeader("Cache-Control", "public, s-maxage=86400, stale-while-revalidate=86400");
  res.status(200).json(body);
};
