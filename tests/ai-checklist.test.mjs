import assert from "node:assert/strict";
import test from "node:test";
import { attribute, read } from "./helpers/site-files.mjs";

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

test("all three checklist next steps use site-relative URLs", () => {
  const next = markup.match(/<section class="ck-next">([\s\S]*?)<\/section>/)?.[1] ?? "";
  const links = (next.match(/<a\b[^>]*>/g) ?? []).map(tag => attribute(tag, "href"));
  assert.deepEqual(links, [
    "/ai-transform/?from=ai-checklist",
    "/courses/enterprise-ai-change/?from=ai-checklist",
    "/ai-enterprise/?from=ai-checklist",
  ]);
});
