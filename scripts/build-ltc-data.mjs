// 국민건강보험공단 공공데이터 → 지역별 주야간보호·방문요양·요양원·복지용구·방문목욕·방문간호 데이터 (data/ltc/*.json)
//
// 원본(scripts/out/ltc-raw/, GitHub에 올라가지 않음):
//   ltc-facilities.xlsx  「장기요양기관 시설별 현황」 (일반현황·입소인원 시트)
//   ltc-grades.csv       「장기요양기관 평가 결과」
// 실행: node scripts/build-ltc-data.mjs

import ExcelJS from "exceljs";
import { readFile, writeFile, mkdir, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const raw = join(here, "out", "ltc-raw");
const outDir = join(here, "..", "data", "ltc");

const SIDO = {
  서울특별시: ["서울", "seoul"], 부산광역시: ["부산", "busan"], 대구광역시: ["대구", "daegu"],
  인천광역시: ["인천", "incheon"], 광주광역시: ["광주", "gwangju"], 대전광역시: ["대전", "daejeon"],
  울산광역시: ["울산", "ulsan"], 세종특별자치시: ["세종", "sejong"], 경기도: ["경기", "gyeonggi"],
  강원특별자치도: ["강원", "gangwon"], 강원도: ["강원", "gangwon"], 충청북도: ["충북", "chungbuk"],
  충청남도: ["충남", "chungnam"], 전북특별자치도: ["전북", "jeonbuk"], 전라북도: ["전북", "jeonbuk"],
  전라남도: ["전남", "jeonnam"], 경상북도: ["경북", "gyeongbuk"], 경상남도: ["경남", "gyeongnam"],
  제주특별자치도: ["제주", "jeju"],
};

// 기관유형코드 → 우리 사이트 유형 / 함께 제공하는 서비스 태그
const MAIN_TYPE = {
  B03: "daycare", C03: "daycare", B01: "homecare", C01: "homecare",
  A01: "nursing", A02: "nursing", A03: "nursing", A04: "nursing", S41: "nursing",
  C06: "welfare", // 복지용구 사업소 (2026-12-18 추가: 복지용구 대여·구입 업체 찾기)
  // 방문목욕·방문간호 (2026-12-18 추가): 방문요양·주야간보호를 하지 않는 "전문 기관"만 따로 넣어요.
  // 방문요양센터가 함께 하는 방문목욕·방문간호는 지금처럼 태그(s)로만 있어요 → 서비스로 찾기(js/service.js)가 기관 번호로 합쳐서 보여 줘요
  B02: "bath", C02: "bath", B05: "nurse", C05: "nurse",
  B04: "short", C04: "short", // 단기보호 (2026-12-18 추가, 위와 같은 방식)
};
const SOLO_ONLY = new Set(["bath", "nurse", "short"]); // 방문요양·주야간보호가 있는 기관에서는 만들지 않는 유형
const ID_SUFFIX = { daycare: "d", homecare: "h", nursing: "n", welfare: "w", bath: "b", nurse: "v", short: "s" };
const MAIN_SERVICE = { daycare: "주야간보호", homecare: "방문요양", nursing: null, welfare: "복지용구", bath: "방문목욕", nurse: "방문간호", short: "단기보호" };
const SERVICE_TAG = {
  B01: "방문요양", C01: "방문요양", B02: "방문목욕", C02: "방문목욕", B03: "주야간보호", C03: "주야간보호",
  B04: "단기보호", C04: "단기보호", B05: "방문간호", C05: "방문간호", C06: "복지용구",
};
const GRADE_KIND = {
  daycare: ["07.주야간보호"],
  homecare: ["04.방문요양"],
  nursing: ["01.입소시설30인이상", "02.입소시설10이상30인미만", "03.입소시설10인미만"],
};
// 방문목욕·방문간호는 평가 자료의 급여종류 이름에 이 말이 들어 있으면 연결해요 (번호가 붙은 정확한 이름을 몰라서)
const GRADE_MATCH = { bath: "방문목욕", nurse: "방문간호", short: "단기보호", welfare: "복지용구" };
const TAG_TYPE = { 방문요양: "homecare", 주야간보호: "daycare", 방문목욕: "bath", 방문간호: "nurse", 단기보호: "short", 복지용구: "welfare" };
const latestGrade = (code, type) => {
  const kinds = GRADE_MATCH[type] ? [...gradeKinds].filter((k) => k.includes(GRADE_MATCH[type])) : GRADE_KIND[type];
  return kinds.map((k) => grades.get(`${code}|${k}`)).filter(Boolean).sort((a, b) => b.date.localeCompare(a.date))[0];
};

// 따옴표를 지원하는 간단한 CSV 파서
function parseCsv(text) {
  const rows = []; let row = []; let cur = ""; let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") { row.push(cur); cur = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cur); rows.push(row); row = []; cur = "";
    } else cur += ch;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows;
}

// 1) 평가등급: 기관기호(1-11560-00018) → 11156000018, 급여종류별 가장 최근 등급
const gradeRows = parseCsv(new TextDecoder("euc-kr").decode(await readFile(join(raw, "ltc-grades.csv"))));
const head = gradeRows[0];
const col = (name) => head.indexOf(name);
const [cSym, cKind, cDate, cGrade] = [col("장기요양기관기호"), col("급여종류"), col("평가일자"), col("평가등급")];
const grades = new Map(); // key: code|kind
const gradeKinds = new Set(); // 평가 자료에 나오는 급여종류 이름
for (const r of gradeRows.slice(1)) {
  const grade = r[cGrade]?.trim();
  if (!/^[A-E]$/.test(grade || "")) continue;
  const code = (r[cSym] || "").replace(/-/g, "");
  const key = `${code}|${r[cKind]}`;
  gradeKinds.add(r[cKind]);
  const date = r[cDate] || "";
  const prev = grades.get(key);
  if (!prev || date > prev.date) grades.set(key, { grade, date });
}
console.log(`평가등급 ${grades.size}건, 급여종류: ${[...gradeKinds].join(" / ")}`);

// 2) 시설 일반현황 + 유형/정원
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(join(raw, "ltc-facilities.xlsx"));

const types = new Map(); // code → [{type, cap}]
wb.getWorksheet("입소인원").eachRow((r, i) => {
  if (i === 1) return;
  const [code, typeCd, , cap] = r.values.slice(1);
  if (!types.has(String(code))) types.set(String(code), []);
  types.get(String(code)).push({ typeCd, cap: Number(cap) || 0 });
});

const byRegion = {};
let total = 0;
wb.getWorksheet("일반현황").eachRow((r, i) => {
  if (i === 1) return;
  const [code, name, zip, , , , dongName, designated, , addr] = r.values.slice(1).map((v) => (v == null ? "" : String(v)));
  const list = types.get(code) || [];
  const tokens = dongName.split(" ");
  const sido = SIDO[tokens[0]];
  if (!sido) return;
  const [region, fileKey] = sido;
  const district = region === "세종" ? "" : tokens[1] || "";
  const services = [...new Set(list.map((t) => SERVICE_TAG[t.typeCd]).filter(Boolean))];
  const dayDementia = list.some((t) => /^[HI]\d/.test(t.typeCd));
  const careDementia = list.some((t) => /^[GM]\d|^S41/.test(t.typeCd));
  const groupHome = list.some((t) => /^A04|^S41/.test(t.typeCd));

  const mainTypes = new Set(list.map((t) => MAIN_TYPE[t.typeCd]).filter(Boolean));
  const hasCenter = mainTypes.has("homecare") || mainTypes.has("daycare");
  for (const type of mainTypes) {
    if (SOLO_ONLY.has(type) && hasCenter) continue;
    const cap = list.filter((t) => MAIN_TYPE[t.typeCd] === type).reduce((s, t) => s + t.cap, 0);
    const g = latestGrade(code, type);
    const tags = type === "nursing" ? [] : services.filter((s) => s !== MAIN_SERVICE[type]);
    if (type === "daycare" && dayDementia) tags.unshift("치매전담실");
    if (type === "nursing") {
      if (groupHome) tags.push("공동생활가정(소규모)");
      if (careDementia) tags.push("치매전담실");
    }
    (byRegion[fileKey] ||= { region, items: [] }).items.push({
      id: `${code}${ID_SUFFIX[type]}`, // DB 후기 연결용 (12자)
      n: name.replace(/["'‘’“”`]/g, "").replace(/\s+/g, " ").trim(),
      t: type,
      d: district,
      a: addr.replace(/\s+/g, " ").trim() || null,
      y: designated ? Number(designated.slice(0, 4)) : null,
      c: cap || null,
      g: g?.grade || null,
      gy: g ? Number(g.date.slice(0, 4)) : null,
      s: tags,
      // 같이 하는 서비스의 평가 등급 (예: 방문요양센터의 방문목욕 A) — 있을 때만
      ...(() => {
        const sg = {};
        for (const t of tags) { const tg = TAG_TYPE[t] && latestGrade(code, TAG_TYPE[t]); if (tg) sg[t] = tg.grade; }
        return Object.keys(sg).length ? { sg } : {};
      })(),
      // 기관유형코드 (상세조회 API 호출에 필요): 해당 유형의 첫 코드
      p: list.find((t) => MAIN_TYPE[t.typeCd] === type)?.typeCd || null,
    });
    total++;
  }
});

// 3) 지역별 파일로 저장
await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });
const today = new Date().toISOString().slice(0, 10);
const index = { updated: today, regions: {} };
for (const [key, { region, items }] of Object.entries(byRegion)) {
  items.sort((a, b) => a.n.localeCompare(b.n, "ko"));
  await writeFile(join(outDir, `${key}.json`), JSON.stringify(items));
  index.regions[region] = {
    file: `${key}.json`,
    daycare: items.filter((x) => x.t === "daycare").length,
    homecare: items.filter((x) => x.t === "homecare").length,
    nursing: items.filter((x) => x.t === "nursing").length,
    welfare: items.filter((x) => x.t === "welfare").length,
    bath: items.filter((x) => x.t === "bath").length,
    nurse: items.filter((x) => x.t === "nurse").length,
    short: items.filter((x) => x.t === "short").length,
  };
}
await writeFile(join(outDir, "index.json"), JSON.stringify(index, null, 2));
const all = Object.values(byRegion).flatMap((x) => x.items);
console.log(`총 ${total}곳, ${Object.keys(byRegion).length}개 지역 → data/ltc/`);
console.log(`평가등급 연결: ${all.filter((x) => x.g).length}곳 (${Math.round((all.filter((x) => x.g).length / all.length) * 100)}%)`);
console.table(index.regions);
