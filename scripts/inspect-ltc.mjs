// 장기요양기관 원본 파일의 시트·컬럼·예시 행을 출력합니다 (구조 확인용).
import ExcelJS from "exceljs";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const raw = join(dirname(fileURLToPath(import.meta.url)), "out", "ltc-raw");

const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(join(raw, "ltc-facilities.xlsx"));
for (const ws of wb.worksheets) {
  console.log(`\n[시트] ${ws.name} — ${ws.rowCount}행`);
  for (let r = 1; r <= Math.min(4, ws.rowCount); r++) {
    console.log(JSON.stringify(ws.getRow(r).values.slice(1)));
  }
}

const buf = await readFile(join(raw, "ltc-grades.csv"));
const text = new TextDecoder("euc-kr").decode(buf);
const lines = text.split(/\r?\n/);
console.log(`\n[평가결과 CSV] ${lines.length}줄`);
console.log(lines.slice(0, 4).join("\n"));
