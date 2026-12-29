import assert from "node:assert/strict";
import test from "node:test";
import { attribute, htmlFiles, read } from "./helpers/site-files.mjs";

const html = read("ai-checklist/index.html");
const markup = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");

function checkboxes(source) {
  return (source.match(/<input\b[^>]*>/gi) ?? [])
    .filter(tag => attribute(tag, "type") === "checkbox");
}

test("checklist ships six static parts with four labeled questions each", () => {
  const parts = [...markup.matchAll(/<section class="ck-part"[^>]*>([\s\S]*?)<\/section>/g)];
  assert.equal(parts.length, 6);
  assert.equal(checkboxes(markup).length, 24);
  for (const [index, [, part]] of parts.entries()) {
    const ids = Array.from({ length: 4 }, (_, question) => `q${index + 1}-${question + 1}`);
    assert.deepEqual(checkboxes(part).map(tag => attribute(tag, "id")), ids);
    const labels = [...part.matchAll(/<label\b[^>]*\bfor="([^"]+)"[^>]*>([\s\S]*?)<\/label>/g)];
    assert.deepEqual(labels.map(([, id]) => id), ids);
    for (const [, id, label] of labels) {
      assert.match(label, /<span class="ck-q">[^<\s][^<]*<\/span>/, id);
      assert.equal(attribute(checkboxes(label)[0] ?? "", "id"), id);
    }
  }
});

test("checklist contains no forms or Claude preview code", () => {
  assert.doesNotMatch(html, /<form\b|self\.claude|claude:search/i);
});

test("home, enterprise course paragraphs and the subsidy guide link to the checklist with the correct source", () => {
  const hero = read("index.html").match(/<section id="top"[^>]*>([\s\S]*?)<\/section>/)?.[1] ?? "";
  assert.match(hero, /href="\/ai-checklist\/\?from=home">企業導入 AI 檢核表：買工具、辦課程之前先確認的 24 件事 →<\/a>/);
  for (const page of htmlFiles().filter(path => path.startsWith("articles/"))) {
    const source = read(page);
    const slug = page.split("/")[1];
    const course = 'href="/courses/enterprise-ai-change/?from=article-';
    const paragraphs = (source.match(/<p\b[^>]*>[\s\S]*?<\/p>/g) ?? []).filter(p => p.includes(course));
    assert.equal(paragraphs.length, source.split(course).length - 1, page);
    const subsidyGuide = slug === "ai-enterprise-class-subsidy-how-to-apply";
    const checklistLinks = source.match(/href="\/ai-checklist\/\?from=article-/g) ?? [];
    assert.equal(checklistLinks.length, paragraphs.length + (subsidyGuide ? 1 : 0), page);
    if (subsidyGuide) {
      assert.ok(source.includes(`想找人一起評估資格、組班與課程安排？看<a href="/ai-enterprise/?from=article-${slug}">企業 AI 培訓補助整理頁</a>；` +
        `還不確定公司該先練哪一件工作，先用<a href="/ai-checklist/?from=article-${slug}">企業導入 AI 檢核表</a>花 10 分鐘對一遍。</p>`), page);
    }
    for (const paragraph of paragraphs) {
      assert.ok(paragraph.includes(course + slug + '"'), page);
      assert.ok(paragraph.endsWith('還不確定從哪裡開始？先用<a href="/ai-checklist/?from=article-' +
        slug + '">企業導入 AI 檢核表</a>花 10 分鐘對一遍。</p>'), page);
    }
  }
});

test("all three checklist next steps use site-relative URLs", () => {
  const next = markup.match(/<section class="ck-next">([\s\S]*?)<\/section>/)?.[1] ?? "";
  const links = (next.match(/<a\b[^>]*>/g) ?? []).map(tag => attribute(tag, "href"));
  assert.deepEqual(links, [
    "/ai-transform/?from=ai-checklist",
    "/courses/enterprise-ai-change/?from=ai-checklist",
    "/ai-enterprise/?from=ai-checklist",
  ]);
});
