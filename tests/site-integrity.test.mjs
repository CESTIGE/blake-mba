import test from "node:test";
import assert from "node:assert/strict";
import { statSync } from "node:fs";
import { join } from "node:path";
import { formatDate, publishedArticles } from "../assets/insights-archive.js";
import { attribute, htmlFiles, projectRoot, read, tagWithAttribute } from "./helpers/site-files.mjs";

const endpointPattern = /^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec$/;
const formPages = [
  "contact/index.html",
  "book/index.html",
  "courses/ai/index.html",
  "courses/career-transition/index.html",
  "courses/entrepreneurship/index.html",
  "courses/software-startup/index.html",
];

const indexedPages = new Map([
  ["https://blake.mba/", "index.html"],
  ["https://blake.mba/agi-levels/", "agi-levels/index.html"],
  ["https://blake.mba/ai-action-lab/", "ai-action-lab/index.html"],
  ["https://blake.mba/ai-checklist/", "ai-checklist/index.html"],
  ["https://blake.mba/ai-transform/", "ai-transform/index.html"],
  ["https://blake.mba/book/", "book/index.html"],
  ["https://blake.mba/contact/", "contact/index.html"],
  ["https://blake.mba/courses/", "courses/index.html"],
  ["https://blake.mba/courses/ai/", "courses/ai/index.html"],
  ["https://blake.mba/courses/ai-work-productivity/", "courses/ai-work-productivity/index.html"],
  ["https://blake.mba/courses/career-transition/", "courses/career-transition/index.html"],
  ["https://blake.mba/courses/choice-over-effort/", "courses/choice-over-effort/index.html"],
  ["https://blake.mba/courses/enterprise-ai-change/", "courses/enterprise-ai-change/index.html"],
  ["https://blake.mba/courses/entrepreneurship/", "courses/entrepreneurship/index.html"],
  ["https://blake.mba/courses/software-startup/", "courses/software-startup/index.html"],
  ["https://blake.mba/insights/", "insights/index.html"],
  ["https://blake.mba/metabiz/", "metabiz/index.html"],
  ["https://blake.mba/seedream/", "seedream/index.html"],
  ["https://blake.mba/articles/ai-career-positioning/", "articles/ai-career-positioning/index.html"],
  ["https://blake.mba/articles/books-grow-old-dreams-dont-rust/", "articles/books-grow-old-dreams-dont-rust/index.html"],
  ["https://blake.mba/articles/execution-driven-team-building/", "articles/execution-driven-team-building/index.html"],
  ["https://blake.mba/articles/first-principles-idiot-index/", "articles/first-principles-idiot-index/index.html"],
  ["https://blake.mba/articles/pattern-recognition-decision-making/", "articles/pattern-recognition-decision-making/index.html"],
  ["https://blake.mba/articles/taiwan-software-startup-ai-window/", "articles/taiwan-software-startup-ai-window/index.html"],
  ["https://blake.mba/articles/token-economy-ai-pricing/", "articles/token-economy-ai-pricing/index.html"],
  ["https://blake.mba/articles/claude-code-12-tips/", "articles/claude-code-12-tips/index.html"],
  ["https://blake.mba/articles/figure-ai-optimus-company-learning/", "articles/figure-ai-optimus-company-learning/index.html"],
  ["https://blake.mba/articles/enterprise-ai-first-step/", "articles/enterprise-ai-first-step/index.html"],
  ["https://blake.mba/articles/four-things-before-delegating-to-ai/", "articles/four-things-before-delegating-to-ai/index.html"],
  ["https://blake.mba/articles/sales-depends-on-few-people/", "articles/sales-depends-on-few-people/index.html"],
  ["https://blake.mba/articles/turn-top-sales-method-into-team-process/", "articles/turn-top-sales-method-into-team-process/index.html"],
  ["https://blake.mba/articles/new-year-small-experiment/", "articles/new-year-small-experiment/index.html"],
  ["https://blake.mba/articles/qa-which-ai-tool-to-buy/", "articles/qa-which-ai-tool-to-buy/index.html"],
  ["https://blake.mba/articles/weekly-01/", "articles/weekly-01/index.html"],
  ["https://blake.mba/articles/ai-enterprise-class-subsidy-how-to-apply/", "articles/ai-enterprise-class-subsidy-how-to-apply/index.html"],
  ["https://blake.mba/articles/how-to-plan-enterprise-ai-training/", "articles/how-to-plan-enterprise-ai-training/index.html"],
  ["https://blake.mba/chatgpt/", "chatgpt/index.html"],
  ["https://blake.mba/courses/ai-auto-sales/", "courses/ai-auto-sales/index.html"],
  ["https://blake.mba/courses/ai-content-production/", "courses/ai-content-production/index.html"],
  ["https://blake.mba/courses/ai-industry-career/", "courses/ai-industry-career/index.html"],
  ["https://blake.mba/courses/ai-job-search/", "courses/ai-job-search/index.html"],
  ["https://blake.mba/courses/chatgpt-marketing-content/", "courses/chatgpt-marketing-content/index.html"],
  ["https://blake.mba/courses/restaurant-experience/", "courses/restaurant-experience/index.html"],
  ["https://blake.mba/courses/smart-ordering-reservation/", "courses/smart-ordering-reservation/index.html"],
  ["https://blake.mba/courses/codex-enterprise/", "courses/codex-enterprise/index.html"],
  ["https://blake.mba/ai-enterprise/", "ai-enterprise/index.html"],
  ["https://blake.mba/speaking/", "speaking/index.html"],
  ["https://blake.mba/topics/", "topics/index.html"],
  ["https://blake.mba/topics/ai-application/", "topics/ai-application/index.html"],
  ["https://blake.mba/topics/digital-transformation/", "topics/digital-transformation/index.html"],
  ["https://blake.mba/topics/sales-team-management/", "topics/sales-team-management/index.html"],
  ["https://blake.mba/topics/startup-stories/", "topics/startup-stories/index.html"],
]);

function formBlock(html, page) {
  const form = tagWithAttribute(html, "form", "data-contact-form");
  assert.ok(form, `${page}: missing contact form`);

  const start = html.indexOf(form);
  assert.ok(start >= 0, `${page}: missing contact form start`);

  const end = html.indexOf("</form>", start);
  assert.ok(end >= 0, `${page}: missing contact form end`);

  return html.slice(start, end + "</form>".length);
}

test("all lead forms expose the complete Apps Script contract", () => {
  for (const page of formPages) {
    const html = read(page);
    const form = tagWithAttribute(html, "form", "data-contact-form");
    const block = formBlock(html, page);
    assert.equal(attribute(form, "method"), "post", page);
    assert.match(attribute(form, "data-apps-script-endpoint") ?? "", endpointPattern, page);
    assert.ok(attribute(form, "data-form-name"), page);
    assert.ok(attribute(form, "data-success-message"), page);
    assert.match(block, /data-request-id/, page);
    assert.match(block, /name="_gotcha"/, page);
    assert.match(block, /<iframe[^>]*data-contact-frame[^>]*hidden/, page);
    assert.match(block, /data-form-status/, page);
    assert.match(block, /data-submit-text/, page);
  }
});

test("course hero callouts use evergreen Linkou copy and dark text on the light panel", () => {
  function luminance(hex) {
    const [r, g, b] = hex.match(/../g).map(pair => {
      const channel = parseInt(pair, 16) / 255;
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  for (const page of ["courses/career-transition/index.html", "courses/software-startup/index.html"]) {
    const html = read(page);
    const callout = html.match(/<aside class="finder-callout"[^>]*>([\s\S]*?)<\/aside>/)?.[1] ?? "";
    assert.match(callout, /<span>16 週實體課程<\/span>/, page);
    assert.match(callout, /<strong>林口社大 AI 實作課：從 Gemini、NotebookLM 到工作流程<\/strong>/, page);
    assert.match(callout, /href="\/courses\/ai-work-productivity\/">看課程內容<\/a>/, page);
    assert.doesNotMatch(html, /2026\/09\/05/, page);

    // The course theme overrides --ink after styles.css.
    const sheets = [...html.matchAll(/<link rel="stylesheet" href="\/([^"?]+\.css)/g)];
    const styles = sheets.map(([, path]) => read(path)).join("\n");
    const colors = Object.fromEntries([...styles.matchAll(/--(soft|ink):\s*#([\da-f]{6})\b/gi)]
      .map(([, name, hex]) => [name, hex]));
    const ratio = (luminance(colors.soft) + 0.05) / (luminance(colors.ink) + 0.05);
    assert.ok(ratio >= 4.5, page + " contrast " + ratio);
  }
  const css = read("assets/styles.css");
  assert.match(css, /\.course-detail-hero \.finder-callout strong\s*\{[^}]*color:\s*var\(--ink\)/);
  assert.match(css, /\.finder-callout\s*\{[^}]*background:\s*var\(--soft\)/);
});

test("draft-only book copy is not public", () => {
  const html = read("book/index.html");
  assert.doesNotMatch(html, /電子報命名建議|目前為前端版本|正式名單系統可再串接/);
  assert.match(html, /僅用於本次書籍進度通知/);
});

test("sitemap, canonical and Open Graph URLs use final 200 URLs", () => {
  const sitemapUrls = [...read("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  assert.deepEqual(sitemapUrls, [...indexedPages.keys()]);
  for (const [url, page] of indexedPages) {
    const html = read(page);
    const canonical = html.match(/<link rel="canonical" href="([^"]+)">/)?.[1];
    const ogUrl = html.match(/<meta property="og:url" content="([^"]+)">/)?.[1];
    assert.equal(canonical, url, page);
    assert.equal(ogUrl, url, page);
  }
});

test("published article titles, dates and metadata match articles.json", () => {
  const published = publishedArticles(JSON.parse(read("content/articles.json")));
  const routes = [...indexedPages.keys()].map(url => new URL(url).pathname)
    .filter(path => /^\/articles\/[^/]+\/$/.test(path));
  assert.deepEqual(published.map(article => article.url).sort(), routes.sort());

  for (const article of published) {
    const url = "https://blake.mba" + article.url;
    const page = indexedPages.get(url);
    const html = read(page);
    assert.match(html, /<meta property="og:type" content="article">/, page);
    assert.equal(html.match(/<h1\b[^>]*>([^<]*)<\/h1>/)?.[1], article.title, page + " h1");
    assert.equal(html.match(/<title>([^<]*)<\/title>/)?.[1], article.title + "｜Blake 跟你說", page + " title");
    const json = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
      .map(match => JSON.parse(match[1])).find(item => item["@type"] === "Article");
    assert.ok(json, page + " missing Article JSON-LD");
    assert.equal(json.mainEntityOfPage, url, page);
    assert.equal(json.headline, article.title, page + " headline");
    assert.equal(json.datePublished, article.date, page + " datePublished");

    const meta = html.match(/<div class="article-meta">([\s\S]*?)<\/div>/)?.[1] ?? "";
    const labels = [...meta.matchAll(/<span>([^<]*)<\/span>/g)].map(match => match[1]);
    assert.deepEqual(labels, [article.category, article.readingTime + "閱讀"], page + " article-meta");
    const time = meta.match(/(<time\b[^>]*>)([^<]*)<\/time>/);
    assert.ok(time, page + " missing article date");
    assert.equal(attribute(time[1], "datetime"), article.date, page + " datetime");
    assert.equal(time[2], formatDate(article.date), page + " visible date");
  }
});

test("related cards match the linked published article in articles.json", () => {
  const published = publishedArticles(JSON.parse(read("content/articles.json")));
  const byUrl = new Map(published.map(article => [article.url, article]));
  for (const page of htmlFiles(join(projectRoot, "articles"))) {
    const cards = [...read(page).matchAll(/(<a\b[^>]*>)([\s\S]*?)<\/a>/g)]
      .filter(([, tag]) => attribute(tag, "class")?.split(/\s+/).includes("related-card"));
    if (byUrl.has("/" + page.replace(/index\.html$/, ""))) {
      assert.ok(cards.length, page + " missing related cards");
    }
    for (const [, tag, content] of cards) {
      const href = attribute(tag, "href");
      const target = byUrl.get(href);
      const context = page + " → " + href;
      assert.ok(target, context + " is not a published article");
      assert.equal(content.match(/<span>([^<]*)<\/span>/)?.[1],
        target.category + " · " + formatDate(target.date), context + " category and date");
      assert.equal(content.match(/<b>([^<]*)<\/b>/)?.[1], target.title, context + " title");
    }
  }
});

test("insights features only the latest published article and matches its static card and count", () => {
  const articles = JSON.parse(read("content/articles.json"));
  const published = publishedArticles(articles);
  const featured = articles.filter((article) => article.featured);
  assert.equal(featured.length, 1);
  const [latest] = featured;
  assert.equal(latest.status, "published");
  assert.equal(latest.date, published[0].date);

  const html = read("insights/index.html");
  const card = html.match(/<article\b[^>]*\bid="latest"[^>]*>([\s\S]*?)<\/article>/)?.[1];
  assert.ok(card, "missing #latest card");
  const image = tagWithAttribute(card, "img", "data-featured-image");
  const date = tagWithAttribute(card, "time", "data-featured-date");
  const link = tagWithAttribute(card, "a", "data-featured-link");
  assert.equal(attribute(image, "src"), latest.image);
  assert.equal(attribute(image, "alt"), latest.alt);
  assert.equal(attribute(link, "href"), latest.url);
  assert.equal(attribute(date, "datetime"), latest.date);
  assert.equal(card.match(/<time\b[^>]*data-featured-date[^>]*>([^<]*)<\/time>/)?.[1], formatDate(latest.date));
  assert.equal(card.match(/<h2\b[^>]*data-featured-title[^>]*>([^<]*)<\/h2>/)?.[1], latest.title);
  assert.equal(card.match(/<p\b[^>]*data-featured-excerpt[^>]*>([^<]*)<\/p>/)?.[1], latest.excerpt);

  const meta = html.match(/<dl class="hero-meta">([\s\S]*?)<\/dl>/)?.[1] ?? "";
  assert.equal(meta.match(/<dt data-article-count>(\d+)<\/dt>/)?.[1], String(published.length).padStart(2, "0"));
});

test("internal navigation does not point at soft redirect aliases", () => {
  for (const page of htmlFiles()) {
    if (["about/index.html", "cases/index.html", "results/index.html"].includes(page)) continue;
    assert.doesNotMatch(read(page), /href="\/(?:about|cases|results)(?:[\/#?\"])/, page);
  }
});

test("internal page links use trailing slashes", () => {
  const routePaths = [...indexedPages.keys()]
    .map((url) => new URL(url).pathname)
    .filter((pathname) => pathname !== "/")
    .map((pathname) => pathname.slice(0, -1));
  const sources = [...htmlFiles(), "assets/site.js", "content/articles.json"];
  for (const page of sources) {
    const source = read(page);
    for (const routePath of routePaths) {
      const escaped = routePath.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      assert.doesNotMatch(source, new RegExp(`${escaped}(?=[#?"'])`), `${page}: ${routePath}`);
    }
  }
});

test("every HTML file uses the shipped favicon", () => {
  for (const page of htmlFiles()) {
    const html = read(page);
    assert.match(html, /<link rel="icon" type="image\/png" href="\/assets\/favicon\.png">/, page);
    assert.doesNotMatch(html, /href="data:,"/, page);
  }
});

test("site content omits retired account links and preserves editorial references", () => {
  const retired = [
    ["line", "me"].join("."), ["lin", "ee"].join("."), "512" + "snprg",
    "line" + " 官方", "line" + "-oa-qr", "ai-" + "line-contact",
  ];
  for (const page of [...htmlFiles(), "llms.txt"]) {
    const source = read(page).toLowerCase();
    for (const token of retired) assert.ok(!source.includes(token), page + " contains " + token);
  }
  const learning = read("articles/figure-ai-optimus-company-learning/index.html");
  assert.match(learning, /LINE 群組/);
  assert.match(learning, /LINE 訊息/);
  assert.match(read("articles/taiwan-software-startup-ai-window/index.html"), /前 LINE 台灣總經理陶韻智/);
});

test("the insights subscription slot keeps the email request and the contact fallback", () => {
  const html = read("insights/index.html");
  const slot = html.match(/<section\b[^>]*data-subscribe-slot="insights"[^>]*>([\s\S]*?)<\/section>/)?.[1] ?? "";
  assert.match(slot, /href="mailto:hi@blake\.mba\?subject=詢問 BLAKE 實踐筆記訂閱"/);
  assert.match(slot, /href="\/contact\/"/);
  assert.match(slot, /點擊不代表完成訂閱/);
  assert.doesNotMatch(html, /<form\b/);
});

test("changed frontend assets use current cache keys", () => {
  const cardPages = new Set(["metabiz/index.html", "seedream/index.html"]);
  for (const page of indexedPages.values()) {
    if (cardPages.has(page)) continue;
    assert.match(
      read(page),
      /<script src="\/assets\/analytics\.js\?v=20261229contact1"><\/script>/,
      page,
    );
  }

  assert.match(read("insights/index.html"), /resources-articles\.js\?v=20261226c"/);
  assert.match(read("assets/resources-articles.js"), /insights-archive\.js\?v=20261226c'/);
  const contrastStyles = new Set([
    "agi-levels", "ai-action-proposal",
    "choice-over-effort", "contact-blake", "course-journey", "courses-editorial",
    "deck", "enterprise-ai-change", "styles", "survey", "technology-milestones",
  ]);
  const fontStyles = new Set(["article-editorial", "resources-editorial"]);
  const headingStyles = new Set(["business-card", "codex-enterprise", "social-wall"]);
  const updatedStyles = new Set([...contrastStyles, ...fontStyles, ...headingStyles, "ai-future-of-work", "ai-transform", "paged-sections"]);
  const referencedStyles = new Set();
  for (const page of htmlFiles()) {
    const html = read(page);
    assert.doesNotMatch(html, /analytics-consent|analytics-settings|analytics\.css|僅使用必要功能/, page);
    for (const match of html.matchAll(/\/assets\/analytics\.js([^"']*)/g)) {
      assert.equal(match[1], "?v=20261229contact1", page);
    }
    for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
      const href = attribute(tag, "href");
      if (!href) continue;
      const url = new URL(href, `https://blake.mba/${page}`);
      const name = url.pathname.match(/^\/assets\/([\w-]+)\.css$/)?.[1];
      if (url.origin !== "https://blake.mba" || !updatedStyles.has(name)) continue;
      const version = fontStyles.has(name) ? "20261226h"
        : name === "ai-future-of-work" ? "20261226g"
        : contrastStyles.has(name) ? "20261226e"
        : name === "ai-transform" ? "20261226d" : headingStyles.has(name) ? "20261226c" : "20261226a";
      assert.equal(url.search, "?v=" + version, `${page} — ${href}`);
      referencedStyles.add(name);
    }
    for (const match of html.matchAll(/\/assets\/who-is-blake\.css([^"']*)/g)) {
      assert.equal(match[1], "?v=20261215slides8", page);
    }
    for (const match of html.matchAll(/\/assets\/(?:home-slides|course-ai-visuals)\.css([^"']*)/g)) {
      assert.equal(match[1], "?v=20261229contact1", page);
    }
    for (const match of html.matchAll(/\/assets\/(?:home-slides\.js|teaching-explorer\.(?:css|js))([^"']*)/g)) {
      assert.equal(match[1], "?v=20261215slides8", page);
    }
  }
  assert.deepEqual(referencedStyles, updatedStyles);
  assert.match(read("assets/teaching-explorer.js"), /fetch\('\/assets\/teaching-explorer-data\.json\?v=20261215home1'\)/);
  assert.match(
    read("ai-transform/index.html"),
    /\/assets\/ai-transform\.css\?v=20261226d/,
  );
  assert.match(
    read("courses/choice-over-effort/index.html"),
    /\/assets\/choice-over-effort\.css\?v=20261226e/,
  );
});

test("article hero images from assets/covers use a token-cover figure with a caption", () => {
  let checked = 0;
  for (const page of htmlFiles(join(projectRoot, "articles"))) {
    const html = read(page);
    const hero = html.match(/<header\b[^>]*class="article-hero"[^>]*>([\s\S]*?)<\/header>/)?.[1] ?? "";
    for (const image of hero.matchAll(/<img\b[^>]*>/gi)) {
      const src = attribute(image[0], "src");
      if (!src || !new URL(src, "https://blake.mba/" + page).pathname.startsWith("/assets/covers/")) continue;
      const figure = hero.slice(0, image.index).match(/<figure\b[^>]*>\s*$/)?.[0];
      const classes = attribute(figure ?? "", "class")?.split(/\s+/) ?? [];
      assert.ok(classes.includes("media-card") && classes.includes("token-cover"), page);
      assert.match(hero.slice(image.index + image[0].length), /^\s*<figcaption>[^<]+<\/figcaption>\s*<\/figure>/, page);
      assert.match(html, /\.media-card\.token-cover img\s*\{[^}]*object-fit:\s*contain;/, page);
      checked++;
    }
  }
  assert.ok(checked >= 4, "expected at least four article hero images from assets/covers");
});

test("the career course listing uses the cover and the course opens with the repaired slide", () => {
  const row = read("courses/index.html").match(/<a\b[^>]*id="courses-career"[^>]*>[\s\S]*?<\/a>/)?.[0];
  const cover = row?.match(/<img\b[^>]*>/)?.[0];
  assert.ok(cover);
  assert.equal(attribute(cover, "src"), "/assets/choice-over-effort/course-cover.webp");
  assert.equal(attribute(cover, "alt"), "選擇重於努力：用 AI 拿到理想工作");
  assert.equal(attribute(cover, "width"), "1200");
  assert.equal(attribute(cover, "height"), "631");
  const hero = read("courses/choice-over-effort/index.html").match(/<figure class="hero-course-card">\s*(<img\b[^>]*>)/)?.[1];
  assert.ok(hero);
  assert.equal(attribute(hero, "src"), "/assets/choice-over-effort/course-slide-01-fixed.webp");
});

test("the hero is the only eager and high-priority image on the home page", () => {
  const html = read("index.html");
  assert.equal((html.match(/loading="eager"/g) ?? []).length, 1);
  assert.equal((html.match(/fetchpriority="high"/g) ?? []).length, 1);
});

test("every home page class feedback action opens the independent survey", () => {
  const html = read("index.html");
  const surveyLinks = [...html.matchAll(/href="([^"]+)"/g)]
    .map((match) => match[1])
    .filter((href) => href.includes("forms.gle") || href.includes("/survey/"));

  assert.deepEqual(surveyLinks, [
    "https://blake.mba/survey/",
    "https://blake.mba/survey/",
    "https://blake.mba/survey/",
  ]);
});

test("local images referenced by HTML and the teaching explorer exist", () => {
  const missing = [];
  function check(page, source) {
    // Teaching explorer links are resolved in the homepage, not in assets/.
    const url = new URL(source, "https://blake.mba/" + (page.endsWith(".json") ? "" : page));
    const domain = url.hostname.replace(/^www\./, "");
    if (domain !== "blake.mba") return;
    const path = join(projectRoot, decodeURIComponent(url.pathname));
    if (!statSync(path, { throwIfNoEntry: false })?.isFile()) missing.push(page + " → " + source);
  }

  for (const page of htmlFiles()) {
    const html = read(page);
    // Includes src, image links, Open Graph, inline JSON and CSS url().
    for (const [, source] of html.matchAll(/(?:["']|url\()([^"'<>\s]+?\.(?:avif|gif|ico|jpe?g|png|svg|webp)(?:[?#][^"'<>\s]*)?)["')]/gi)) {
      check(page, source);
    }
    for (const [, list] of html.matchAll(/\bsrcset=["']([^"']+)["']/gi)) {
      for (const item of list.split(",")) check(page, item.trim().split(/\s+/)[0]);
    }
  }
  const data = "assets/teaching-explorer-data.json";
  for (const { image } of JSON.parse(read(data))) check(data, image);
  assert.deepEqual(missing, []);
});

test("the AI productivity hero and its preload request the same WebP", () => {
  const page = "courses/ai-work-productivity/index.html";
  const html = read(page);
  const hero = html.match(/<img\b[^>]*class="hero__cover-image"[^>]*>/)?.[0];
  const preload = html.match(/<link\b[^>]*rel="preload"[^>]*as="image"[^>]*>/)?.[0];
  assert.ok(hero && preload);
  const source = attribute(hero, "src");
  assert.match(source, /\.webp$/);
  assert.equal(new URL(attribute(preload, "href"), "https://blake.mba/" + page).pathname, source);
  assert.notEqual(attribute(hero, "loading"), "lazy");
});

test("local raster content images declare intrinsic dimensions", () => {
  for (const page of htmlFiles()) {
    for (const match of read(page).matchAll(/<img\b[^>]*>/gi)) {
      const tag = match[0];
      const source = attribute(tag, "src") ?? "";
      if (!/^(?:https:\/\/blake\.mba)?\/(?:courses\/ai-work-productivity\/)?assets\/.+\.(?:png|jpe?g|webp)$/i.test(source)) continue;
      assert.ok(attribute(tag, "width"), `${page}: ${source}`);
      assert.ok(attribute(tag, "height"), `${page}: ${source}`);
    }
  }
});

test("mobile deck controls keep full touch regions", () => {
  const deck = read("assets/paged-sections.css");
  assert.match(deck, /\.page-deck-anchor\s*\{[^}]*width:\s*44px;[^}]*height:\s*44px;/s);
  assert.match(deck, /\.page-deck-button\s*\{[^}]*width:\s*44px;[^}]*height:\s*44px;/s);
});

test("homepage actions lead to contact and courses, and the opinion article retains the preset enterprise inquiry journey", () => {
  const home = read("index.html");
  const article = read("articles/token-economy-ai-pricing/index.html");
  const course = read("courses/codex-enterprise/index.html");
  const contact = read("contact/index.html");
  const homeHero = home.match(/<div class="hero-actions">([\s\S]*?)<\/div>/)?.[1] ?? "";
  const articleActions = article.match(/<div class="cta-actions">([\s\S]*?)<\/div>/)?.[1] ?? "";
  const courseHero = course.match(/<div class="ae-actions">([\s\S]*?)<\/div>/)?.[1] ?? "";

  assert.match(homeHero, /href="\/courses\/ai\/">看課程<\/a>/);
  assert.match(homeHero, /href="\/contact\/">找我合作<\/a>/);
  assert.match(articleActions, /href="\/courses\/codex-enterprise\/\?from=token-economy#department-workshop"/);
  assert.ok(article.indexOf(articleActions) < article.indexOf('class="related-section"'));
  assert.match(courseHero, /class="ae-button ae-button-primary" href="\/contact\/\?inquiry=enterprise-training&amp;course=ai-agent#contact-form"/);
  const formats = course.match(/<section[^>]+id="formats"[^>]*>([\s\S]*?)<\/section>/)?.[1] ?? "";
  assert.match(formats, /id="department-workshop"/);
  assert.match(formats, /href="\/contact\/\?inquiry=enterprise-training&amp;course=ai-agent&amp;format=department-workshop#contact-form"/);
  assert.match(contact, /data-department-workshop-note hidden/);
  assert.match(contact, /日期和人數可以之後再談/);
  assert.match(contact, /id="contact-form"/);
  assert.match(contact, /<option>企業內訓<\/option>/);
});

test("in-page images use local paths and published covers match the archive", () => {
  for (const file of htmlFiles()) {
    for (const image of read(file).match(/<img\b[^>]*>/gi) ?? []) {
      assert.doesNotMatch(attribute(image, "src") ?? "", /^https:\/\/blake\.mba\//i, file);
    }
  }
  for (const article of publishedArticles(JSON.parse(read("content/articles.json")))) {
    const page = article.url.slice(1) + "index.html";
    const cover = read(page).match(/<img\b[^>]*>/i)?.[0];
    assert.match(article.image, /^\/assets\//, page);
    assert.equal(attribute(cover, "src"), article.image, page);
  }
});
