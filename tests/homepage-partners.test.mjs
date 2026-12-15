import assert from "node:assert/strict";
import test from "node:test";
import { attribute, read } from "./helpers/site-files.mjs";

const html = read("index.html");
const section = html.match(/<section\b[^>]*id="companies"[^>]*>([\s\S]*?)<\/section>/)[1];
const links = [...section.matchAll(/<a\b([^>]+)>(.*?)<\/a>/g)];
const plain = source => source.replace(/<[^>]+>/g, "").trim();

test("the partnership slide replaces the old company and media cards with four text groups", () => {
  assert.doesNotMatch(section, /<article|company-grid|company-card|media-layout|seedream|tmarsbase|logo\.png/);
  assert.equal(section.match(/<img\b/g).length, 1);
  assert.doesNotMatch(section, /・/);
  assert.deepEqual([...section.matchAll(/<dt>(.+?)<\/dt>\s*<dd\b[^>]*>(.+?)<\/dd>/g)].map(([, term, names]) => [term, plain(names)]), [
    ["企業", "UV100 詠欣 南投縣汽車商業同業公會"],
    ["大學", "政治大學 輔仁大學 臺北商業大學 林口社區大學"],
    ["公部門與協會", "全國創新創業總會 基隆、羅東、金門就業中心 南光扶輪社"],
    ["顧問", "臺北數位企業發展中心 百大顧問團"],
  ]);
});

test("only the four featured partners are emphasized", () => {
  assert.deepEqual([...section.matchAll(/<strong>(.+?)<\/strong>/g)].map(m => m[1]),
    ["UV100", "政治大學", "輔仁大學", "全國創新創業總會"]);
  const css = read("assets/home-slides.css");
  assert.match(css, /\.partners dd\s*\{[^}]*font-size: calc\(28 \* var\(--u\)\)/);
  assert.match(css, /\.partners strong\s*\{[^}]*font-size: calc\(34 \* var\(--u\)\)/);
});

test("press links and advisor listing retain the approved destinations", () => {
  assert.deepEqual(links.map(([, tag, label]) => [plain(label), attribute(tag, "href")]), [
    ["TVBS 報導 ↗", "https://news.tvbs.com.tw/life/2618880"],
    ["經濟日報 ↗", "https://web.archive.org/web/20260104164516/https://money.udn.com/money/story/5635/9177379"],
    ["LITEON+ 人物專訪 ↗", "https://www.liteonplus.com/zh-tw/news-stories/connecting-the-dreams-of-all-things"],
    ["臺北數位企業發展中心 百大顧問團", "https://dbc.gov.taipei/Consultant?categoryId=0&amp;page=5"],
  ]);
});

test("TVBS plays in place and stops when leaving the combined slide", () => {
  assert.match(section, /id="tvbs"[\s\S]*class="interview-player"[\s\S]*<button[^>]*aria-label="播放 TVBS 採訪"/);
  const controller = read("assets/home-slides.js");
  assert.match(controller, /play\.addEventListener\("click"[\s\S]*player\.append\(video\)/);
  assert.match(controller, /if \(pages\[index\]\.id !== "companies"\) stopInterview\(\)/);
});
