import assert from "node:assert/strict";
import test from "node:test";
import { attribute, read } from "./helpers/site-files.mjs";

const html = read("index.html");
const section = id => html.split('<section id="' + id + '"')[1].split("</section>")[0];
const companies = section("companies");
const stage = section("stage");
const roles = section("roles");
const plain = text => text.replace(/<[^>]+>/g, "").trim();

test("three company cards keep the original brands and show distinct roles and results", () => {
  const cards = [...companies.matchAll(/<article class="company-card([^"]*)">([\s\S]*?)<\/article>/g)];
  assert.equal(cards.length, 3);
  assert.match(cards[0][2], /href="https:\/\/seedream.work\/"[\s\S]*class="seedream-official-brand"/);
  assert.match(cards[1][1], /company-card-orange/);
  assert.match(cards[1][2], /href="https:\/\/metabiz.tw\/"[\s\S]*metabiz-logo.png/);
  assert.match(cards[2][2], /tmarsbase-logo.png/);
  assert.deepEqual(cards.map(([, , card]) => plain(card.slice(card.indexOf("<h3>"))).split(/\n\s*/)), [
    ["希均股份有限公司 See Dream", "創辦人", "網站設計・跨境電商・會員經營", "16 年", "網站與數位專案經驗"],
    ["metabiz 用益網路科技", "共同創辦人", "AI 資料平台・會員系統・系統整合", "逾千萬元",
      "2026 年 3 月完成種子輪募資", "入選 NVIDIA Inception、LITEON+、Garage+"],
    ["tmarsbase 創火星基地", "創辦人", "企業 AI 顧問・人才培育・教練陪跑", "講師與顧問", "全國創新創業總會合作"],
  ]);
  assert.ok(cards[1][2].includes("入選 NVIDIA Inception、<br>LITEON+、Garage+"));
  const css = read("assets/home-slides.css");
  assert.doesNotMatch(css, /#companies \.slide-content\s*\{[^}]*width:/);
  assert.match(css, /\.company-grid\s*\{ grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/);
  assert.match(css, /\.company-result small\s*\{[^}]*700 calc\(24 \* var\(--u\)\)[^}]*color: var\(--ink\)/);
});

test("Meet Taipei places the complete panel photo first on phones and links to its archived report", () => {
  const photo = stage.match(/<img\b[^>]*>/)[0];
  assert.equal(attribute(photo, "src"), "/assets/who-is-blake/meet-taipei-2025-panel.jpg");
  assert.deepEqual(["width", "height"].map(key => attribute(photo, key)), ["1280", "914"]);
  const forum = stage.match(/<p class="forum-name">(.*?)<\/p>/)[1];
  assert.equal(plain(forum.replace('<span class="desktop-dot">．</span>', "")), "2025 Meet Taipei・AI 無界創新無限論壇");
  const lines = forum.replace('<span class="compact-dot">・</span>', "").split("</span><span>");
  assert.deepEqual(lines.map(plain), ["2025 Meet Taipei", "AI 無界．創新無限論壇"]);
  assert.equal(attribute(photo, "alt"), "2025 Meet Taipei・AI 無界創新無限論壇與談現場，Blake 坐在最右側");
  assert.doesNotMatch(stage, /主舞台/);
  assert.ok(stage.indexOf(photo) < stage.indexOf("stage-copy"));
  assert.match(plain(stage), /資誠 PwC 主持，我是與談人（照片右一）。/);
  assert.equal(attribute(stage, "href"), "https://web.archive.org/web/20260104164516/https://money.udn.com/money/story/5635/9177379");
  const css = read("assets/home-slides.css");
  assert.match(css, /\.stage-photo\s*\{[^}]*object-fit: contain/);
  assert.match(css, /\.stage-photo\s*\{ grid-area: 1 \/ 2/);
});

test("the interviews, funding announcement and advisor profile have separate destinations", () => {
  assert.deepEqual([...roles.matchAll(/<a\b([^>]+)>(.*?)<\/a>/g)].map(([, tag, label]) => [label, attribute(tag, "href")]), [
    ["TVBS 報導 ↗", "https://news.tvbs.com.tw/life/2618880"],
    ["閱讀專訪 ↗", "https://www.liteonplus.com/zh-tw/news-stories/connecting-the-dreams-of-all-things"],
    ["閱讀報導 ↗", "https://money.udn.com/money/story/5635/9369958"],
    ["查看顧問資料 ↗", "https://dbc.gov.taipei/Consultant?categoryId=0&amp;page=5"],
  ]);
  assert.match(roles, /我談遠距協作和數據管理。/);
  assert.deepEqual([...roles.matchAll(/<h3>(.+?)<\/h3>\s*<p>(.+?)<\/p>/g)]
    .map(([, heading, note]) => [heading, plain(note)]), [
    ["LITEON+ 人物專訪", "和連人玉談創業歷程與團隊管理。"],
    ["經濟日報", "metabiz 完成逾千萬元種子輪募資。"],
    ["百大顧問團顧問", "臺北數位企業發展中心，專長行銷推廣。"],
  ]);
});

test("TVBS plays in place and stops when leaving the media slide", () => {
  assert.match(roles, /id="tvbs"[\s\S]*class="interview-player"[\s\S]*<button[^>]*aria-label="播放 TVBS 採訪"/);
  const controller = read("assets/home-slides.js");
  assert.match(controller, /play\.addEventListener\("click"[\s\S]*player\.append\(video\)/);
  assert.match(controller, /if \(pages\[index\]\.id !== "roles"\) stopInterview\(\)/);
});
