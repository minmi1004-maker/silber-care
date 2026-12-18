// 공공데이터 자동 갱신 점검 (GitHub Actions 에서 실행)
// - 새 데이터가 너무 줄었으면(받기 실패·형식 변경 의심) 실패로 끝내서 사이트에 반영하지 않아요
// - 날짜만 바뀌고 내용이 같으면 원래 파일로 되돌려요 (쓸데없는 배포 방지)
// - 바뀐 내용 요약을 scripts/out/commit-message.txt 에 써요
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync, appendFileSync, mkdirSync } from "node:fs";

const sh = (cmd) => execSync(cmd, { encoding: "utf8", maxBuffer: 1 << 28 });
const old = (path) => { try { return sh(`git show HEAD:${path}`); } catch { return ""; } };
const ltcTotal = (idx) => Object.values(JSON.parse(idx || '{"regions":{}}').regions).reduce((s, r) => s + r.daycare + r.homecare + r.nursing + (r.welfare || 0) + (r.bath || 0) + (r.nurse || 0) + (r.short || 0), 0);
const silverIds = (js) => [...js.matchAll(/"id": "([^"]+)"/g)].map((m) => m[1]);
const DATE_LINE = /^[+-].*("updated":|수집일:|SILVER_DATA_UPDATED)/;

const report = [];
let fail = false;

// 장기요양기관
const ltcOld = ltcTotal(old("data/ltc/index.json"));
const ltcNew = ltcTotal(readFileSync("data/ltc/index.json", "utf8"));
report.push(`장기요양기관: ${ltcOld.toLocaleString()} → ${ltcNew.toLocaleString()}곳`);
if (ltcNew < ltcOld * 0.9) { fail = true; report.push("❌ 장기요양기관이 10% 넘게 줄었어요. 자료가 잘못 받아졌을 수 있어 반영하지 않아요."); }

// 실버타운
const sOld = silverIds(old("data-silver.js"));
const sNew = silverIds(readFileSync("data-silver.js", "utf8"));
const added = sNew.filter((x) => !sOld.includes(x)), removed = sOld.filter((x) => !sNew.includes(x));
report.push(`실버타운: ${sOld.length} → ${sNew.length}곳${added.length ? ` (새로 생김 ${added.join(", ")})` : ""}${removed.length ? ` (목록에서 빠짐 ${removed.join(", ")})` : ""}`);
if (sNew.length < sOld.length * 0.8) { fail = true; report.push("❌ 실버타운이 20% 넘게 줄었어요. 반영하지 않아요."); }

// 날짜만 바뀐 파일은 되돌리기
const changed = sh("git status --porcelain -- data/ltc data-silver.js").split("\n").filter(Boolean).map((l) => l.slice(3));
const real = [];
for (const f of changed) {
  const diff = sh(`git diff -U0 -- "${f}"`).split("\n").filter((l) => /^[+-]/.test(l) && !/^(\+\+\+|---)/.test(l));
  if (f !== "data/ltc/index.json" && diff.length && diff.every((l) => DATE_LINE.test(l))) sh(`git checkout -- "${f}"`);
  else real.push(f);
}
// 지역 파일이 바뀌지 않았으면 index.json 의 날짜도 되돌리기
if (!real.some((f) => f.startsWith("data/ltc/") && !f.endsWith("index.json")) && real.includes("data/ltc/index.json")) {
  const d = sh('git diff -U0 -- data/ltc/index.json').split("\n").filter((l) => /^[+-]/.test(l) && !/^(\+\+\+|---)/.test(l));
  if (d.every((l) => DATE_LINE.test(l))) { sh("git checkout -- data/ltc/index.json"); real.splice(real.indexOf("data/ltc/index.json"), 1); }
}
report.push(real.length ? `바뀐 파일 ${real.length}개` : "바뀐 내용 없음");

const text = report.join("\n");
console.log(text);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## 공공데이터 갱신\n\n${report.map((r) => `- ${r}`).join("\n")}\n`);
mkdirSync("scripts/out", { recursive: true });
writeFileSync("scripts/out/commit-message.txt", `공공데이터 자동 갱신 (장기요양기관 ${ltcNew.toLocaleString()}곳, 실버타운 ${sNew.length}곳)\n\n${text}\n`);
if (fail) process.exit(1);
