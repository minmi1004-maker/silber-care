// 공공데이터포털 "한국사회보장정보원_사회복지시설정보서비스"에서
// 노인복지주택(실버타운) 목록과 기본정보를 받아 scripts/out/ 에 저장합니다.
//
// 실행:  node scripts/fetch-facilities.mjs
// 인증키: scripts/.env 의 DATA_GO_KR_KEY (GitHub에 올라가지 않음)

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const BASE = "https://apis.data.go.kr/B554287/sclWlfrFcltInfoInqirService2";
const KIND_KEYWORD = process.argv[2] || "노인복지주택";

const env = await readFile(join(here, ".env"), "utf8");
let KEY = (env.match(/^DATA_GO_KR_KEY=(.*)$/m)?.[1] || "").trim();
// Encoding 키(%2B 등 포함)를 넣었어도 동작하도록 원래 값으로 되돌림
if (/%[0-9A-F]{2}/i.test(KEY)) { try { KEY = decodeURIComponent(KEY); } catch {} }
if (!KEY) {
  console.error("scripts/.env 에 DATA_GO_KR_KEY 를 넣어 주세요.");
  process.exit(1);
}

// 아주 단순한 XML 파서: <item> 안의 <태그>값</태그> 를 객체로
const parseItems = (xml) =>
  [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, inner]) => {
    const o = {};
    for (const [, tag, val] of inner.matchAll(/<(\w+)>([\s\S]*?)<\/\1>/g)) {
      o[tag] = val.replace(/<!\[CDATA\[|\]\]>/g, "").trim();
    }
    return o;
  });
const tagValue = (xml, tag) => xml.match(new RegExp(`<${tag}>([^<]*)</${tag}>`))?.[1];

async function call(op, params = {}) {
  const qs = new URLSearchParams({ serviceKey: KEY, ...params });
  const res = await fetch(`${BASE}/${op}?${qs}`);
  const xml = await res.text();
  const code = tagValue(xml, "resultCode");
  if (!res.ok || (code && code !== "00" && code !== "0")) {
    // 키가 섞여 나오지 않도록 응답 앞부분만 출력
    throw new Error(`${op} 실패 (HTTP ${res.status}, resultCode ${code}): ${xml.slice(0, 300)}`);
  }
  return xml;
}

async function callAll(op, params) {
  const all = [];
  for (let page = 1; page < 200; page++) {
    const xml = await call(op, { ...params, numOfRows: "100", pageNo: String(page) });
    const items = parseItems(xml);
    all.push(...items);
    const total = Number(tagValue(xml, "totalCount") || 0);
    if (!items.length || all.length >= total) break;
  }
  return all;
}

const outDir = join(here, "out");
await mkdir(outDir, { recursive: true });

// 1) 시설종류 코드에서 "노인복지주택" 찾기
const kinds = await callAll("getFcltKindCodeInfoInqire2", {});
await writeFile(join(outDir, "kinds.json"), JSON.stringify(kinds, null, 2));
const kindMatches = kinds.filter((k) => Object.values(k).some((v) => v.includes(KIND_KEYWORD)));
console.log(`시설종류 ${kinds.length}개 중 '${KIND_KEYWORD}' 일치:`, kindMatches);

// 2) 해당 종류의 시설 목록
let list = [];
for (const k of kindMatches) {
  const code = k.fcltKindCd || k.cd || Object.values(k)[0];
  list.push(...(await callAll("getFcltListInfoInqire2", { fcltKindCd: code })));
}
if (!list.length) list = await callAll("getFcltListInfoInqire2", { fcltKindaNm: KIND_KEYWORD });
const uniq = [...new Map(list.map((f) => [f.fcltCd, f])).values()];
console.log(`시설 ${uniq.length}곳`);

// 3) 시설별 기본정보(주소·전화 등)
const detailed = [];
for (const f of uniq) {
  try {
    const xml = await call("getFcltByBassInfoInqire2", { fcltCd: f.fcltCd, numOfRows: "10", pageNo: "1" });
    detailed.push({ ...f, ...(parseItems(xml)[0] || {}) });
  } catch (e) {
    console.warn(`기본정보 실패: ${f.fcltNm}`, e.message);
    detailed.push(f);
  }
}
await writeFile(join(outDir, "facilities-raw.json"), JSON.stringify(detailed, null, 2));
console.log(`저장 완료: scripts/out/facilities-raw.json (${detailed.length}곳)`);
