// 국민건강보험공단 「장기요양기관 시설별 상세조회 서비스」 응답 확인용
// 실행: node scripts/probe-ltc-detail.mjs 14128000639
// 인증키: scripts/.env 의 DATA_GO_KR_KEY (출력에 키가 나오지 않게 처리)
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const env = await readFile(join(here, ".env"), "utf8");
const KEY = (env.match(/^DATA_GO_KR_KEY=(.*)$/m)?.[1] || "").trim();
const BASE = "https://apis.data.go.kr/B550928/getLtcInsttDetailInfoService02";
const OPS = [
  "getGeneralSttusDetailInfoItem02", "getStaffSttusDetailInfoItem02", "getInsttSttusDetailInfoItem02",
  "getNonBenefitSttusDetailInfoList02", "getInsttEtcDetailInfoItem02", "getAceptncNmprDetailInfoItem02",
  "getProgramSttusDetailInfoList02",
];
const code = process.argv[2] || "14128000639";
const pttn = process.argv[3] || "";
const only = process.argv[4];
for (const op of OPS.filter((o) => !only || o.includes(only))) {
  const qs = new URLSearchParams({ serviceKey: KEY, longTermAdminSym: code, pageNo: "1", numOfRows: "20", ...(pttn ? { adminPttnCd: pttn } : {}) });
  const res = await fetch(`${BASE}/${op}?${qs}`);
  const text = (await res.text()).split(KEY).join("***");
  console.log(`\n### ${op} (HTTP ${res.status})\n${text.slice(0, 2500)}`);
}
