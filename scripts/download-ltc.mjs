// 공공데이터포털에서 국민건강보험공단 파일 2개를 내려받아 scripts/out/ltc-raw/ 에 저장합니다.
// (인증키 필요 없음. GitHub Actions 의 .github/workflows/update-data.yml 이 매달 실행)
//   15124763 「장기요양기관 시설별 현황」 → ltc-facilities.xlsx (반기마다 갱신)
//   15104801 「장기요양기관 평가 결과」   → ltc-grades.csv      (평가 후 갱신)
// 실행: node scripts/download-ltc.mjs   다음에   node scripts/build-ltc-data.mjs

import { writeFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, "out", "ltc-raw");
const SITE = "https://www.data.go.kr";
const SETS = [
  { id: "15124763", file: "ltc-facilities.xlsx", ext: /\.xlsx$/i },
  { id: "15104801", file: "ltc-grades.csv", ext: /\.csv$/i },
];
const UA = { "User-Agent": "Mozilla/5.0 (data refresh)" };
// data.go.kr 접속이 가끔 시간 초과로 실패해요 → 30초·60초·90초 쉬고 최대 4번까지 다시 시도
async function fetch(url, opts) {
  for (let i = 1; ; i++) {
    try { return await globalThis.fetch(url, opts); } catch (e) {
      if (i >= 4) throw e;
      console.log(`접속 실패 (${e.cause?.code || e.message}) → ${i * 30}초 뒤 다시 시도 (${i}/3)`);
      await new Promise((r) => setTimeout(r, i * 30_000));
    }
  }
}

await mkdir(outDir, { recursive: true });
for (const s of SETS) {
  // 1) 자료 페이지에서 최신 파일 번호(uddi) 찾기
  const page = await (await fetch(`${SITE}/data/${s.id}/fileData.do`, { headers: UA })).text();
  const detail = page.match(new RegExp(`fn_fileDataDown\\('${s.id}',\\s*'(uddi:[^']+)'`))?.[1];
  if (!detail) throw new Error(`${s.id}: 자료 페이지에서 파일 번호를 찾지 못했어요 (사이트 구조가 바뀐 듯)`);

  // 2) 다운로드용 파일 ID 받기
  const res = await fetch(`${SITE}/tcs/dss/selectFileDataDownload.do`, {
    method: "POST",
    headers: { ...UA, "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" },
    body: new URLSearchParams({ publicDataPk: s.id, publicDataDetailPk: detail, fileDetailSn: "1" }),
  });
  const info = JSON.parse(await res.text());
  if (!info.atchFileId) throw new Error(`${s.id}: 다운로드 정보를 받지 못했어요`);

  // 3) 파일 받기
  const file = await fetch(`${SITE}/cmm/cmm/fileDownload.do?atchFileId=${encodeURIComponent(info.atchFileId)}&fileDetailSn=${encodeURIComponent(info.fileDetailSn || 1)}`, { headers: UA });
  // 한글 파일 이름이 깨지지 않게 (헤더는 latin1 로 읽혀요)
  const cd = Buffer.from(file.headers.get("content-disposition") || "", "latin1").toString("utf8");
  const name = decodeURIComponent((cd.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i)?.[1] || "").replace(/\+/g, " "));
  const buf = Buffer.from(await file.arrayBuffer());
  if (!file.ok || !s.ext.test(name) || buf.length < 100_000) {
    throw new Error(`${s.id}: 받은 파일이 이상해요 (HTTP ${file.status}, 이름 "${name}", ${buf.length} bytes)`);
  }
  await writeFile(join(outDir, s.file), buf);
  console.log(`${s.file} ← ${name} (${(buf.length / 1024 / 1024).toFixed(1)}MB)`);
}
