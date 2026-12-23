// 장기요양기관 좌표 넣기 ("내 주변에서 찾기" 거리순용)
// - data/ltc/*.json 의 시설마다 주소를 좌표로 바꿔 xy:[위도, 경도] 를 넣어요
// - 한 번 찾은 좌표는 scripts/geo-cache.json 에 모아 두고 다음 달에는 다시 묻지 않아요(새 시설만 찾음)
// - 카카오 REST API 키(KAKAO_REST_KEY, GitHub 저장소 Secret)가 없으면 모아 둔 좌표만 넣어요
// - 시·도마다 좌표 범위(bbox)를 index.json 에 적어서, 화면이 내 위치 근처 시·도 파일만 받게 해요
// 실행: node scripts/add-geo.mjs   (키가 있으면 새 주소를 카카오에 물어봄, 최대 MAX_MIN 분)
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const ltcDir = join(here, "..", "data", "ltc");
const cachePath = join(here, "geo-cache.json");
const KEY = process.env.KAKAO_REST_KEY || "";
const MAX_MIN = Number(process.env.GEO_MAX_MIN || 50); // 한 번에 쓰는 최대 시간(분). 남은 건 다음 실행 때 이어서
const started = Date.now();

const cache = JSON.parse(await readFile(cachePath, "utf8").catch(() => "{}"));
const index = JSON.parse(await readFile(join(ltcDir, "index.json"), "utf8"));
const round = (v) => Math.round(v * 1e5) / 1e5; // 약 1m

// 화면(js/common.js geocode)과 같은 방법: 괄호 뒤 상세 주소를 빼고 → 도로명+번지만 → 시설 이름 검색(동·도로명이 맞을 때만)
const candidates = (addr) => {
  const base = addr.replace(/\s*\(.*$/, "").trim();
  const road = base.match(/^(.*?(?:로|길)\s*\d+(?:-\d+)?)/)?.[1];
  return [...new Set([base, road].filter(Boolean))];
};
const tokens = (addr) => (addr.match(/[가-힣0-9]+(?:동|읍|면|리|로|길)(?=[\s,)]|$)/g) || []).filter((t) => t.length >= 2);

let calls = 0, stopped = "";
async function kakao(path, query) {
  for (let i = 0; i < 4; i++) {
    calls++;
    const res = await fetch(`https://dapi.kakao.com${path}?query=${encodeURIComponent(query)}&size=5`, {
      headers: { Authorization: `KakaoAK ${KEY}` }, signal: AbortSignal.timeout(15000),
    }).catch(() => null);
    if (res?.ok) return (await res.json()).documents || [];
    if (res && (res.status === 401 || res.status === 403)) {
      const t = await res.text();
      throw new Error(`카카오 키 문제 (${res.status}): ${t.slice(0, 200)}`);
    }
    if (res?.status === 429) { stopped = "카카오 하루 사용량을 넘었어요. 내일 다시 이어서 해요."; return null; }
    await new Promise((r) => setTimeout(r, 1000 * (i + 1)));
  }
  return null;
}
async function find(addr, name) {
  for (const q of candidates(addr)) {
    const d = await kakao("/v2/local/search/address.json", q);
    if (d === null) return undefined;
    if (d[0]) return [round(Number(d[0].y)), round(Number(d[0].x))];
  }
  if (name) {
    const tk = tokens(addr);
    const d = await kakao("/v2/local/search/keyword.json", name);
    if (d === null) return undefined;
    const ok = d.find((p) => tk.some((t) => `${p.address_name} ${p.road_address_name}`.includes(t)));
    if (ok) return [round(Number(ok.y)), round(Number(ok.x))];
  }
  return 0; // 못 찾음 (다음 달에도 다시 묻지 않음 — 주소가 바뀌면 새로 물어봄)
}

const files = Object.entries(index.regions);
const data = new Map();
for (const [region, meta] of files) data.set(region, JSON.parse(await readFile(join(ltcDir, meta.file), "utf8")));

// 1) 키가 있으면 모아 둔 좌표에 없는 주소를 카카오에 물어봐요 (동시에 8개)
if (KEY) {
  const todo = [];
  const seen = new Set();
  for (const items of data.values()) for (const x of items) {
    if (x.a && !(x.a in cache) && !seen.has(x.a)) { seen.add(x.a); todo.push(x); }
  }
  console.log(`새로 찾을 주소 ${todo.length.toLocaleString()}곳`);
  let done = 0;
  const worker = async () => {
    while (todo.length && !stopped) {
      if (Date.now() - started > MAX_MIN * 60000) { stopped = `${MAX_MIN}분이 지나 멈춰요. 다시 실행하면 이어서 해요.`; break; }
      const x = todo.shift();
      const r = await find(x.a, x.n);
      if (r !== undefined) cache[x.a] = r;
      if (++done % 1000 === 0) {
        console.log(`  ${done.toLocaleString()}곳 완료`);
        await writeFile(cachePath, JSON.stringify(cache));
      }
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  await writeFile(cachePath, JSON.stringify(cache));
  console.log(`카카오에 ${calls.toLocaleString()}번 물어봤어요.${stopped ? ` ${stopped}` : ""}${todo.length ? ` 남은 주소 ${todo.length.toLocaleString()}곳` : ""}`);
} else {
  console.log("KAKAO_REST_KEY 가 없어 모아 둔 좌표만 넣어요");
}

// 2) 지역 파일에 좌표 넣기 + 시·도 범위
let withXy = 0, total = 0;
for (const [region, meta] of files) {
  const items = data.get(region);
  let s = 90, w = 180, n = -90, e = -180;
  for (const x of items) {
    total++;
    const c = x.a && cache[x.a];
    if (Array.isArray(c)) {
      x.xy = c; withXy++;
      s = Math.min(s, c[0]); n = Math.max(n, c[0]); w = Math.min(w, c[1]); e = Math.max(e, c[1]);
    } else delete x.xy;
  }
  await writeFile(join(ltcDir, meta.file), JSON.stringify(items));
  if (n >= s) meta.bbox = [s, w, n, e]; else delete meta.bbox;
}
await writeFile(join(ltcDir, "index.json"), JSON.stringify(index, null, 2));
console.log(`좌표가 있는 시설 ${withXy.toLocaleString()} / ${total.toLocaleString()}곳`);
