import assert from "node:assert/strict";
import test from "node:test";
import { attribute, read } from "./helpers/site-files.mjs";

const html = read("index.html");
const survey = html.match(/<section\b[^>]*id="class-feedback"[^>]*>([\s\S]*?)<\/section>/)[1];
const contact = html.match(/<section\b[^>]*id="connect"[^>]*>([\s\S]*?)<\/section>/)[1];
const [grid, footer] = contact.split('<footer class="site-footer">');

test("the survey restores six subjects, the questions, privacy note and QR", () => {
  assert.doesNotMatch(html, /id="method"|THE BLAKE METHOD|選擇、轉譯、驗證、落地/);
  assert.doesNotMatch(survey, /connect-card|<footer/);
  assert.match(survey, /你今天最想學什麼課程？<br>目前最想解決哪一個問題？/);
  assert.deepEqual([...survey.matchAll(/<span>(.+?)<\/span>/g)].map(m => m[1]),
    ["AI 工作效率", "職涯探索", "軟體產品與創業", "商業開發", "團隊管理", "個人品牌"]);
  assert.match(survey, /填寫 60 秒需求調查 ↗[\s\S]*可匿名填寫・Email 選填/);
  assert.match(survey, /class-feedback-qr\.png[\s\S]*>blake\.mba\/survey\/<\/a>/);
});

test("the last slide has the four approved icons, destinations and contact details", () => {
  const links = [...grid.matchAll(/<a\b([^>]+)>([\s\S]*?)<\/a>/g)];
  assert.deepEqual(links.map(([, tag, card]) => {
    assert.match(card, /<svg class="connect-card-icon" aria-hidden="true"/);
    const [, label, description] = card.match(/<strong>(.+?)<\/strong>\s*<span>(.+?)<\/span>/);
    return [label, description, attribute(tag, "href")];
  }), [
    ["Email", "hi@blake.mba<br>問課程、聊合作", "mailto:hi@blake.mba"],
    ["聯絡表單", "授課、顧問與合作需求", "/contact/"],
    ["Facebook", "看最新分享", "https://www.facebook.com/williamblakehuang/"],
    ["Instagram", "看上課現場", "https://www.instagram.com/williamblakehuang/"],
  ]);
  for (const [, tag] of links) {
    if (!attribute(tag, "href").startsWith("https://")) continue;
    assert.equal(attribute(tag, "target"), "_blank");
    assert.equal(attribute(tag, "rel"), "noreferrer");
  }
  assert.equal(attribute(links[0][1], "class"), "connect-card connect-card-email");
  assert.equal(attribute(links[0][1], "target"), null);
  assert.match(links[0][2], /viewBox="0 0 64 64"[\s\S]*fill="none" stroke="currentColor" stroke-width="5"/);
  assert.equal(grid.match(/target="_blank"/g).length, 2);
  assert.doesNotMatch(html, /href="\/social\//);
  const css = read("assets/home-slides.css");
  assert.match(css, /\.connect-card-email\s*\{[^}]*--accent: var\(--mint\)/);
  assert.match(css, /\.connect-card\s*\{[^}]*white-space: nowrap/);
  assert.match(css, /@media \(min-width: 901px\) and \(min-height: 480px\)[^]*?\.connect-grid\s*\{[^}]*repeat\(4, minmax\(0, 1fr\)\)/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
});

test("only the contact slide owns the footer and back-to-top action", () => {
  assert.match(footer, /黃大成 William Blake Huang[\s\S]*class="footer-nav"[\s\S]*href="#top"[\s\S]*<\/footer>\s*$/);
  assert.equal(html.match(/<footer\b/g).length, 1);
  assert.match(html, /<\/footer>\s*<\/section>\s*<\/main>/);
  assert.doesNotMatch(html, /data-subscribe-slot|<form\b/);
});
