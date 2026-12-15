import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { projectRoot, read } from "./helpers/site-files.mjs";

const html = read("index.html");
const section = html.match(/<section\b[^>]*id="companies"[^>]*>([\s\S]*?)<\/section>/)?.[1] ?? "";
const cards = [...section.matchAll(/<article class="company-card\b[^>]*>([\s\S]*?)<\/article>/g)].map(m => m[1]);

test("homepage company section presents the three companies BLAKE founded", () => {
  assert.match(section, /我參與創辦的三家公司/);
  assert.doesNotMatch(section, /TutorABC/);
  assert.equal(cards.length, 3);
  assert.deepEqual(cards.map(card => card.match(/<h3>(.+)<\/h3>/)[1]), [
    "希均股份有限公司 See Dream", "metabiz 用益網路科技", "tmarsbase 創火星基地",
  ]);
  assert.deepEqual(cards.map(card => card.match(/<strong>(.+)<\/strong>/)[1]), [
    "創辦人", "共同創辦人", "創辦人",
  ]);
});

test("each founded-company card includes its logo, work, and evidence", () => {
  assert.match(cards[0], /href="https:\/\/seedream\.work\/"/);
  assert.match(cards[0], /class="seedream-official-brand"/);
  assert.match(cards[1], /href="https:\/\/metabiz\.tw\/"/);
  for (const [index, name] of [[1, "metabiz"], [2, "tmarsbase"]]) {
    const asset = "assets/who-is-blake/" + name + "-logo.png";
    assert.ok(existsSync(projectRoot + "/" + asset), asset);
    assert.ok(cards[index].includes(asset));
  }
  assert.deepEqual(cards.map(card => card.match(/<p>(.+)<\/p>/)[1]), [
    "做網站、跨境電商和會員系統。",
    "做 AI 資料平台、系統整合和客製開發。",
    "做企業 AI 顧問、包班和教練陪跑。",
  ]);
  assert.deepEqual(cards.map(card => card.match(/<small>(.+)<\/small>/)[1]), [
    "16 年網站與數位專案經驗",
    "LITEON+｜NVIDIA Inception｜TCloud｜雲豹獎｜逾千萬元種子輪",
    "新創總會合作｜輔大｜政大｜林口社大",
  ]);
});

test("tmarsbase is presented once with its evidence integrated into the company card", () => {
  assert.equal(html.match(/tmarsbase-logo\.png/g).length, 1);
  assert.doesNotMatch(html, /class="tmarsbase-chapter"|company-tmarsbase-pillars/);
  assert.match(cards[2], /新創總會合作｜輔大｜政大｜林口社大/);
});

test("founded-company logos and highlights have responsive presentation rules", () => {
  const css = read("assets/home-slides.css");
  assert.match(css, /\.company-logo-frame img\s*\{[^}]*height: calc\(98 \* var\(--u\)\)/);
  assert.match(css, /\.company-card small\s*\{[^}]*margin-top: auto/);
  assert.match(css, /\.company-grid\s*\{[^}]*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/);
  assert.match(css, /\.company-card:last-child\s*\{ grid-column: auto/);
});
