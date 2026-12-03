// scripts/out/facilities-raw.json → data-silver.js (사이트에서 쓰는 실버타운 데이터)
// 실행: node scripts/build-silver-data.mjs
// 대표자 이름처럼 서비스에 필요 없는 항목은 넣지 않습니다.

import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const raw = JSON.parse(await readFile(join(here, "out", "facilities-raw.json"), "utf8"));

const SIDO = {
  서울특별시: "서울", 부산광역시: "부산", 대구광역시: "대구", 인천광역시: "인천", 광주광역시: "광주",
  대전광역시: "대전", 울산광역시: "울산", 세종특별자치시: "세종", 경기도: "경기",
  강원특별자치도: "강원", 강원도: "강원", 충청북도: "충북", 충청남도: "충남",
  전북특별자치도: "전북", 전라북도: "전북", 전라남도: "전남", 경상북도: "경북", 경상남도: "경남",
  제주특별자치도: "제주",
};

const formatPhone = (t = "") => {
  const d = t.replace(/\D/g, "");
  if (!d) return "";
  if (d.startsWith("02")) return d.replace(/^(02)(\d{3,4})(\d{4})$/, "$1-$2-$3");
  return d.replace(/^(\d{3})(\d{3,4})(\d{4})$/, "$1-$2-$3");
};

const facilities = raw.map((f) => {
  const [sidoFull = "", ...rest] = (f.jrsdSggNm || "").split(" ");
  const district = rest.filter((x) => x !== sidoFull).join(" ");
  const address = [f.fcltAddr, f.fcltDtl_1Addr].filter(Boolean).join(" ").trim();
  const year = f.estbDe ? Number(f.estbDe.slice(0, 4)) : null;
  return {
    // 일부 시설은 시설코드가 비어 있어 서비스기관 ID로 대신해요
    id: f.fcltCd || f.srvInstId,
    name: f.fcltNm.trim(),
    type: "silver",
    region: SIDO[sidoFull] || sidoFull,
    district,
    address: address || null,
    zipcode: f.fcltZipcd || null,
    phone: formatPhone(f.fcltTelNo) || null,
    operator: f.cprNm || null,
    established: year,
    priceMin: null, priceMax: null, priceUnit: null, deposit: null,
    grade: null, capacity: null,
    tags: ["노인복지주택"],
    desc: `${f.fcltNm.trim()}은(는) ${f.jrsdSggNm}에 있는 노인복지주택입니다.` +
      (f.cprNm ? ` 운영: ${f.cprNm}.` : "") +
      " 비용과 입주 조건은 시설에 직접 문의해 주세요.",
    source: "public",
  };
}).sort((a, b) => a.region.localeCompare(b.region, "ko") || a.name.localeCompare(b.name, "ko"));

const today = new Date().toISOString().slice(0, 10);
const out = `// 자동 생성 파일 — 직접 고치지 말고 scripts/build-silver-data.mjs 를 다시 실행하세요.
// 출처: 공공데이터포털 「한국사회보장정보원_사회복지시설정보서비스」 (노인주거복지시설 > 노인복지주택)
// 수집일: ${today}
const SILVER_DATA_UPDATED = "${today}";
const SILVER_FACILITIES = ${JSON.stringify(facilities, null, 2)};
`;
await writeFile(join(here, "..", "data-silver.js"), out);
console.log(`data-silver.js 생성: ${facilities.length}곳`);
