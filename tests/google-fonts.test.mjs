import test from "node:test";
import assert from "node:assert/strict";
import { attribute, htmlFiles, read, siteFiles } from "./helpers/site-files.mjs";

const pages = htmlFiles();

test("Google Fonts load from HTML, never via CSS @import", () => {
  for (const file of [...siteFiles(".css"), ...pages]) {
    assert.doesNotMatch(read(file), /@import\b[^;{}]*fonts\.(?:googleapis|gstatic)\.com/i, file);
  }
});

test("Google Fonts use continuous weights, swap and one preconnect per origin", () => {
  const editorial = ["Noto Sans TC:wght@400..800", "Noto Serif TC:wght@600..900"];
  const familiesBySheet = new Map([
    ["/assets/article-editorial.css", editorial],
    ["/assets/resources-editorial.css", editorial],
    ["/assets/deck.css", ["Noto Sans TC:wght@400..900", "Noto Serif TC:wght@600..900"]],
    ["/assets/ai-future-of-work.css", ["Noto Sans TC:wght@400..900", "Noto Serif TC:wght@500..900"]],
  ]);

  for (const page of pages) {
    const html = read(page);
    const head = html.split(/<\/head>/i)[0];
    const links = (head.match(/<link\b[^>]*>/gi) ?? []).map(tag => ({
      tag,
      rel: attribute(tag, "rel"),
      url: new URL((attribute(tag, "href") ?? "").replaceAll("&amp;", "&"), `https://blake.mba/${page}`),
    }));
    const sheet = links.find(({ url }) => familiesBySheet.has(url.pathname));
    const fonts = links.filter(({ url }) => url.hostname === "fonts.googleapis.com" && url.pathname !== "/");
    const references = html.match(/fonts\.googleapis\.com\/css2?\b/gi) ?? [];
    assert.equal(references.length, fonts.length, `${page} — font links must be in the head`);
    if (!sheet && !fonts.length) continue;

    assert.equal(fonts.length, 1, page);
    const [{ url, rel }] = fonts;
    assert.equal(rel, "stylesheet", page);
    assert.equal(url.pathname, "/css2", page);
    assert.equal(url.searchParams.get("display"), "swap", page);
    const families = url.searchParams.getAll("family");
    assert.ok(families.length, page);
    for (const family of families) {
      const range = family.match(/:wght@(\d+)\.\.(\d+)$/);
      assert.ok(range && Number(range[1]) < Number(range[2]), `${page} — ${family}`);
    }
    if (sheet) assert.deepEqual(families, familiesBySheet.get(sheet.url.pathname), page);

    for (const host of ["fonts.googleapis.com", "fonts.gstatic.com"]) {
      const hints = links.filter(link => link.rel === "preconnect" && link.url.href === `https://${host}/`);
      assert.equal(hints.length, 1, `${page} — ${host}`);
      if (host === "fonts.gstatic.com") assert.match(hints[0].tag, /\scrossorigin\b/i, page);
    }
  }
});
