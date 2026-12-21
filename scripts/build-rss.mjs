// RSS 피드(rss.xml) 만들기 — 네이버 서치어드바이저 "RSS 제출"용
// sitemap.xml 에 있는 공개 페이지마다 제목·설명·수정일(JSON-LD dateModified 또는 sitemap lastmod)을 모아요.
// 페이지를 새로 만들거나 제목·설명을 바꾸면: node scripts/build-rss.mjs
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SITE = "https://mosuim.co.kr";
const sitemap = readFileSync(join(ROOT, "sitemap.xml"), "utf8");
const urls = [...sitemap.matchAll(/<url><loc>([^<]+)<\/loc>(?:<lastmod>([^<]+)<\/lastmod>)?/g)].map((m) => ({ loc: m[1], lastmod: m[2] }));

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const unesc = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const rfc822 = (d) => new Date(`${d}T09:00:00+09:00`).toUTCString().replace("GMT", "+0000");

const items = [];
for (const { loc, lastmod } of urls) {
  const path = loc.replace(SITE, "").replace(/^\//, "") || "index";
  const file = join(ROOT, `${path}.html`);
  if (!existsSync(file)) continue;
  const html = readFileSync(file, "utf8");
  if (/<meta name="robots" content="[^"]*noindex/.test(html)) continue;
  const title = unesc((html.match(/<title>([^<]*)<\/title>/) || [])[1] || "").trim();
  const desc = unesc((html.match(/<meta name="description" content="([^"]*)"/) || [])[1] || "").trim();
  const date = (html.match(/"dateModified": ?"(\d{4}-\d{2}-\d{2})"/) || [])[1] || lastmod || "2026-12-20";
  if (!title) continue;
  items.push({ loc, title, desc, date });
}
items.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
const newest = items[0]?.date || "2026-12-20";

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>모쉼 - 요양원·방문요양·주야간보호 찾기, 간병·실버타운까지</title>
  <link>${SITE}/</link>
  <description>부모님 돌봄을 알아보는 가족을 위한 모쉼. 장기요양등급·비용 안내, 서비스 안내, 요양 시설 찾기와 비교, 간병·동행서비스.</description>
  <language>ko</language>
  <lastBuildDate>${rfc822(newest)}</lastBuildDate>
  <atom:link href="${SITE}/rss.xml" rel="self" type="application/rss+xml" />
${items.map((i) => `  <item>
    <title>${esc(i.title)}</title>
    <link>${i.loc}</link>
    <guid isPermaLink="true">${i.loc}</guid>
    <description>${esc(i.desc)}</description>
    <pubDate>${rfc822(i.date)}</pubDate>
  </item>`).join("\n")}
</channel>
</rss>
`;
writeFileSync(join(ROOT, "rss.xml"), xml);
console.log(`rss.xml: ${items.length}개 페이지`);
