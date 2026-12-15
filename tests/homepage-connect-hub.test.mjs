import assert from "node:assert/strict";
import test from "node:test";
import { attribute, read } from "./helpers/site-files.mjs";

const html = read("index.html");
const section = html.match(/<section\b[^>]*id="class-feedback"[^>]*>([\s\S]*?)<\/section>/)[1];
const contact = section.match(/<nav id="connect"[^>]*>([\s\S]*?)<\/nav>/)[1];

test("the final survey slide includes the QR, contact links and only footer", () => {
  assert.doesNotMatch(html, /id="method"|THE BLAKE METHOD|選擇、轉譯、驗證、落地/);
  assert.doesNotMatch(html, /<section[^>]*id="(?:proof|connect)"/);
  assert.match(section, /掃碼填 60 秒問卷，可以匿名。[\s\S]*填寫問卷 ↗[\s\S]*id="connect"/);
  assert.match(section, /class-feedback-qr\.png[\s\S]*>blake\.mba\/survey\/<\/a>/);
  assert.match(section, /<footer class="site-footer">[\s\S]*黃大成 William Blake Huang[\s\S]*class="footer-nav"[\s\S]*href="#top"[\s\S]*<\/footer>\s*$/);
  assert.equal(html.match(/<footer\b/g).length, 1);
  assert.match(html, /<\/footer>\s*<\/section>\s*<\/main>/);
});

test("the four approved destinations use plain text in order", () => {
  assert.doesNotMatch(contact, /connect-card|<svg|<img/);
  assert.deepEqual([...contact.matchAll(/<a\b([^>]+)>([^<]+)<\/a>/g)].map(([, tag, label]) => [label, attribute(tag, "href")]), [
    ["LINE @512snprg", "https://line.me/R/ti/p/@512snprg"],
    ["聯絡表單", "/contact/"],
    ["Facebook", "https://www.facebook.com/williamblakehuang/"],
    ["Instagram", "/social/"],
  ]);
});

test("contact links use safe external targets and four equal desktop columns", () => {
  for (const [tag] of contact.matchAll(/<a\b[^>]*>/g)) {
    if (!attribute(tag, "href").startsWith("https://")) continue;
    assert.equal(attribute(tag, "target"), "_blank");
    assert.equal(attribute(tag, "rel"), "noreferrer");
  }
  assert.equal(contact.match(/target="_blank"/g).length, 2);
  const css = read("assets/home-slides.css");
  assert.match(css, /\.contact-links\s*\{[^}]*repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(css, /@media \(min-width: 620px\)[^]*?\.contact-links\s*\{[^}]*repeat\(4, minmax\(0, 1fr\)\)/);
  assert.match(css, /@media \(min-width: 901px\) and \(min-height: 480px\)[^]*?\.contact-links\s*\{[^}]*font-size: calc\(24 \* var\(--u\)\)/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
});
