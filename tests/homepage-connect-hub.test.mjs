import assert from "node:assert/strict";
import test from "node:test";
import { attribute, read } from "./helpers/site-files.mjs";

const html = read("index.html");
const section = html.match(/<section\b[^>]*id="connect"[^>]*>([\s\S]*?)<\/section>/)?.[1] ?? "";

test("the survey leads into the final contact slide, which includes the footer", () => {
  assert.doesNotMatch(html, /id="method"|THE BLAKE METHOD|選擇、轉譯、驗證、落地/);
  assert.doesNotMatch(html, /<section[^>]*id="proof"/);
  assert.match(html, /id="class-feedback"[\s\S]*?<\/section>\s*<section[^>]*id="connect"/);
  assert.match(section, /<footer class="site-footer">[\s\S]*href="#top"[\s\S]*<\/footer>\s*$/);
  assert.equal(html.match(/<footer\b/g).length, 1);
  assert.match(html, /<\/footer>\s*<\/section>\s*<\/main>/);
});

test("the final connection hub exposes the four approved destinations in order", () => {
  const cards = section.split("<footer")[0];
  const links = [...cards.matchAll(/<a\b[^>]*>/g)].map(([tag]) => attribute(tag, "href"));
  assert.deepEqual(links, [
    "https://line.me/R/ti/p/@512snprg",
    "/contact/",
    "https://www.facebook.com/williamblakehuang/",
    "/social/",
  ]);
  assert.equal(cards.match(/class="connect-card connect-card-/g).length, 4);
  assert.equal(cards.match(/<svg class="connect-card-icon" aria-hidden="true"/g).length, 4);
  assert.match(cards, /LINE 官方帳號[\s\S]*@512snprg<br>問課程、聊合作/);
  assert.match(cards, /聯絡表單[\s\S]*授課、顧問與合作需求/);
  assert.match(cards, /Facebook[\s\S]*看最新分享/);
  assert.match(cards, /Instagram[\s\S]*看上課現場/);
});

test("connection cards preserve accessible external links and scale from one to four columns", () => {
  const css = read("assets/home-slides.css");
  const links = section.match(/<a\b[^>]*>/g);
  for (const tag of links) {
    if (!attribute(tag, "href").startsWith("https://")) continue;
    assert.equal(attribute(tag, "target"), "_blank");
    assert.equal(attribute(tag, "rel"), "noreferrer");
  }
  assert.equal(section.match(/target="_blank"/g).length, 2);
  assert.match(css, /\.connect-grid\)\s*\{[^}]*grid-template-columns: minmax\(0, 1fr\)/);
  assert.match(css, /@media \(min-width: 620px\)[^]*?\.connect-grid\)\s*\{[^}]*repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(css, /@media \(min-width: 901px\) and \(min-height: 480px\)[^]*?\.connect-grid\)\s*\{[^}]*repeat\(4, minmax\(0, 1fr\)\)/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
});
