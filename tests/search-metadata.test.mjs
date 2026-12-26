import assert from "node:assert/strict";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { apply, routeFor } from "../scripts/page-publication.mjs";
import { attribute, htmlFiles, projectRoot, read } from "./helpers/site-files.mjs";

const origin = "https://blake.mba";
const config = JSON.parse(read("config/page-publication.json"));
const files = htmlFiles();

function metaEntries(html) {
  const head = html.split(/<\/head>/i, 1)[0];
  const tags = head.match(/<meta\b[^>]*>/gi) ?? [];
  return tags.map(tag => [
    attribute(tag, "property") ?? attribute(tag, "name"), attribute(tag, "content"),
  ]);
}

function metadata(html) {
  return Object.fromEntries(metaEntries(html));
}

const indexable = files.filter(file =>
  config.pages[routeFor(file)] !== false && !/\bnoindex\b/i.test(metadata(read(file)).robots),
);

test("published sitemap lists every indexable URL exactly once and excludes paused routes", t => {
  const root = mkdtempSync(join(tmpdir(), "search-metadata-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const file of [...files, "sitemap.xml"]) {
    const target = join(root, file);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(join(projectRoot, file), target);
  }
  apply(root, config, files, "test");
  const sitemap = readFileSync(join(root, "sitemap.xml"), "utf8");
  const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
  assert.deepEqual(urls.sort(), indexable.map(file => origin + routeFor(file)).sort());
});

test("indexable pages have exactly one og:image:alt", () => {
  const invalid = [];
  for (const file of indexable) {
    const alts = metaEntries(read(file)).filter(([key]) => key === "og:image:alt");
    if (alts.length !== 1 || !alts[0][1]?.trim()) invalid.push(file);
  }
  assert.deepEqual(invalid, [], "Expected one nonempty og:image:alt per indexable page");
});

const images = files.flatMap(file => {
  const entries = metaEntries(read(file));
  return entries.filter(([key]) => key === "og:image").map(([, src]) => {
    const url = new URL(src, origin + routeFor(file));
    return { file, entries, path: decodeURIComponent(url.pathname), local: url.origin === origin };
  });
});

test("course photo descriptions do not disclaim actual teaching records", () => {
  for (const { file, entries, path } of images) {
    if (!path.includes("/course-photos/")) continue;
    for (const [key, content] of entries) {
      if (key === "og:image:alt" || key === "twitter:image:alt") {
        assert.doesNotMatch(content, /非實際授課紀錄/, file + " " + key);
      }
    }
  }
});

test("among published pages only the homepage and 選擇重於努力 pages may share /og.png", () => {
  const allowed = new Set(["/", "/book/", "/courses/choice-over-effort/"]);
  const unexpected = images.filter(({ file, local, path }) => {
    const route = routeFor(file);
    return local && path === "/og.png" && config.pages[route] !== false && !allowed.has(route);
  });
  assert.deepEqual(unexpected.map(({ file }) => file), [], "Unexpected /og.png");
});

test("pages and articles.json do not reference retired Gamma article covers", () => {
  const retired = /\b(?:gamma-ai-strategy|gamma-team-leadership|gamma-business-growth)\./i;
  const sources = [...files, "content/articles.json"];
  assert.deepEqual(sources.filter(file => retired.test(read(file))), []);
});

test("indexable pages have complete social metadata and local images", () => {
  for (const file of indexable) {
    const meta = metadata(read(file));
    for (const key of ["og:type", "og:title", "og:description", "og:image"]) {
      assert.ok(meta[key]?.trim(), file + " " + key);
    }
    assert.equal(meta["og:url"], origin + routeFor(file), file);
    assert.equal(meta["twitter:card"], "summary_large_image", file);
    assert.equal(new URL(meta["og:image"]).origin, origin, file);
  }
});

test("every local og:image points to an existing raster file", () => {
  const signatures = {
    png: /^89504e470d0a1a0a/,
    jpg: /^ffd8ff/,
    jpeg: /^ffd8ff/,
    webp: /^52494646.{8}57454250/,
    gif: /^47494638(37|39)61/,
    avif: /^.{8}6674797061766966/,
  };
  const missing = [];
  for (const { file, local, path } of images) {
    if (!local) continue;
    const target = join(projectRoot, path);
    if (!statSync(target, { throwIfNoEntry: false })?.isFile()) {
      missing.push(file + " " + path);
      continue;
    }
    const signature = signatures[path.split(".").pop().toLowerCase()];
    assert.ok(signature, file + " needs a raster image: " + path);
    const bytes = readFileSync(target);
    assert.match(bytes.subarray(0, 12).toString("hex"), signature, file + " " + path);
  }
  assert.deepEqual(missing, [], "Missing local og:image files");
});

test("all JSON-LD parses and published articles and courses have one entity and breadcrumb", () => {
  for (const file of files) {
    const blocks = [];
    for (const [, tag, content] of read(file).matchAll(/(<script\b[^>]*>)([\s\S]*?)<\/script>/gi)) {
      if (attribute(tag, "type") !== "application/ld+json") continue;
      assert.doesNotThrow(() => blocks.push(JSON.parse(content)), file);
    }
    if (!indexable.includes(file)) continue;
    const route = routeFor(file);
    const one = type => {
      const matches = blocks.filter(block => block["@type"] === type);
      assert.equal(matches.length, 1, file + " " + type);
      return matches[0];
    };
    if (route === "/") {
      assert.equal(one("WebSite").url, origin + "/");
      assert.equal(one("Person").name, "William Blake Huang");
    }
    if (!/^\/(articles|courses)\/[^/]+\/$/.test(route)) continue;
    const article = route.startsWith("/articles/");
    const entity = one(article ? "Article" : "Course");
    assert.equal(article ? entity.mainEntityOfPage : entity.url, origin + route, file);
    if (!article) {
      assert.ok(entity.name && entity.description && entity.provider?.name, file);
      assert.equal(entity.provider["@type"], route === "/courses/ai-work-productivity/" ? "Organization" : "Person", file);
    }
    const items = one("BreadcrumbList").itemListElement;
    assert.deepEqual(items.map(item => [item.position, item.name, item.item]), [
      [1, "首頁", origin + "/"],
      [2, article ? "看觀點" : "課程總覽", origin + (article ? "/insights/" : "/courses/")],
      [3, article ? entity.headline : entity.name, origin + route],
    ], file);
  }
});

test("Claude Code cover shares the on-page alt while preserving social metadata", () => {
  const html = read("articles/claude-code-12-tips/index.html");
  const meta = metadata(html);
  const entry = JSON.parse(read("content/articles.json")).find(item => item.slug === "claude-code-12-tips");
  assert.equal(entry.image, "/assets/claude-code-12-tips.webp");
  assert.equal(entry.alt, "12 招，先學 4 招：不會寫程式，也能今天就用");
  const socialAlt = "12 招，先學 4 招：說目標不說步驟、敢給大任務、叫它自己驗證、看不懂就叫它畫給你看";
  const hero = html.match(/<figure class="media-card token-cover">\s*(<img\b[^>]*>)/)?.[1];
  assert.ok(hero);
  assert.equal(attribute(hero, "src"), entry.image);
  assert.equal(attribute(hero, "alt"), entry.alt);
  assert.equal(attribute(hero, "width"), "1600");
  assert.equal(attribute(hero, "height"), "900");
  const jpg = origin + "/assets/claude-code-12-tips.jpg";
  for (const key of ["og:image", "twitter:image"]) {
    assert.equal(meta[key], jpg);
    assert.equal(meta[key + ":alt"], socialAlt);
  }
  assert.equal(meta["og:image:width"], "1600");
  assert.equal(meta["og:image:height"], "900");
  const article = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(article.image, jpg);
  assert.equal(article.description, meta.description);
});

test("insights featured cover matches the featured entry in articles.json", () => {
  const featured = JSON.parse(read("content/articles.json")).find(item => item.featured === true);
  assert.ok(featured, "Expected a featured article in articles.json");
  const card = read("insights/index.html").match(/<img\b[^>]*data-featured-image[^>]*>/)?.[0];
  assert.ok(card);
  assert.equal(attribute(card, "src"), featured.image);
  assert.equal(attribute(card, "alt"), featured.alt);
  assert.equal(attribute(card, "width"), String(featured.imageWidth ?? 1600));
  assert.equal(attribute(card, "height"), String(featured.imageHeight ?? 900));
});
