import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { buildFeed } from "../scripts/build-feed.mjs";
import { htmlFiles } from "./helpers/site-files.mjs";

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

test("ChatGPT page ships readable content without JavaScript", () => {
  const html = read("chatgpt/index.html");
  const root = html.slice(html.indexOf('<div id="root">'), html.lastIndexOf("</div><noscript>"));
  assert.match(root, /<h1[^>]*>GPT‑6 Astra<\/h1>/);
  assert.ok((root.match(/<article/g) ?? []).length >= 27, "timeline milestones are prerendered");
  assert.doesNotMatch(root, /<iframe/);
  assert.doesNotMatch(html, /<title>ChatGPT<\/title>/);
});

test("every sitemap URL has a lastmod date", () => {
  const entries = read("sitemap.xml").match(/<url>[\s\S]*?<\/url>/g) ?? [];
  assert.ok(entries.length > 0);
  for (const entry of entries) {
    assert.match(entry, /<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/, entry);
  }
});

test("RSS feed is current with published articles and discoverable", () => {
  const articles = JSON.parse(read("content/articles.json"));
  assert.equal(read("feed.xml"), buildFeed(articles), "run npm run build:feed");
  for (const page of ["index.html", "insights/index.html"]) {
    assert.match(read(page), /<link rel="alternate" type="application\/rss\+xml"[^>]*href="https:\/\/blake\.mba\/feed\.xml">/, page);
  }
});

test("social footers end in a single, same-tab RSS link", () => {
  for (const page of htmlFiles()) {
    const html = read(page);
    for (const [, nav] of html.matchAll(/<nav\b[^>]*class="footer-social"[^>]*>([\s\S]*?)<\/nav>/g)) {
      assert.equal((nav.match(/href="\/feed\.xml"/g) ?? []).length, 1, page);
      assert.match(nav, /<a href="\/feed\.xml">RSS<\/a>\s*$/, page);
    }
  }
});
