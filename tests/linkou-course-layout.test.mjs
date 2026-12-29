import assert from "node:assert/strict";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { attribute, read } from "./helpers/site-files.mjs";

const course = (file) => read("courses/ai-work-productivity/" + file);
const html = course("index.html");
const css = course("styles.css");
const fixedTag = html.match(/<a class="mobile-register"[^>]*>/)?.[0] ?? "";

test("Linkou uses the matching layout and observer revisions", () => {
  assert.match(html, /href="styles\.css\?v=20261226e"/);
  assert.match(html, /src="site\.js\?v=20261226b"/);
});

test("the teacher backdrop sits behind the natural-size photo and stops before the caption", () => {
  assert.match(html, /<figure class="teacher-portrait">\s*<div class="teacher-portrait__photo">\s*<img [^>]+>\s*<\/div>\s*<figcaption>[^<]+<\/figcaption>/);
  assert.doesNotMatch(css, /\.teacher-portrait::before|\.teacher-portrait img\s*\{[^}]*(?:aspect-ratio|object-fit:\s*cover)/);
  assert.match(css, /\.teacher-portrait img\s*\{[^}]*width:\s*100%;[^}]*height:\s*auto;/);
  const frame = css.match(/\.teacher-portrait__photo\s*\{([^}]+)\}/)?.[1] ?? "";
  const backdrop = css.match(/\.teacher-portrait__photo::before\s*\{([^}]+)\}/)?.[1] ?? "";
  assert.match(frame, /position:\s*relative;/);
  assert.match(frame, /isolation:\s*isolate;/);
  assert.match(backdrop, /z-index:\s*-1;/);
  const gap = Number(frame.match(/margin-bottom:\s*(\d+)px/)?.[1]);
  const offset = Number(backdrop.match(/inset:\s*\S+\s+\S+\s+(-?\d+)px/)?.[1]);
  assert.ok(gap + offset > 0);
});

function setupRegister(withObserver) {
  const hero = {};
  const fixed = { href: attribute(fixedTag, "href"), hidden: /\shidden\b/.test(fixedTag) };
  const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)[1];
  const links = [...main.matchAll(/<a class="button button--primary"[^>]*>/g)]
    .map(([tag]) => ({ href: attribute(tag, "href") }));
  let bottom = 950;
  links[0].closest = (selector) => selector === ".hero" ? hero : null;
  links[0].getBoundingClientRect = () => ({ bottom });
  const root = {
    dataset: {}, classList: { add() {} },
    querySelector: (selector) => selector === ".mobile-register" ? fixed : null,
    querySelectorAll: (selector) => selector === "main .button--primary" ? links : [],
  };
  const callbacks = new Map();
  const window = { location: { search: "" }, matchMedia: () => ({ matches: true }) };
  if (withObserver) {
    window.IntersectionObserver = class {
      constructor(callback) { this.callback = callback; }
      observe(target) { callbacks.set(target, this.callback); }
    };
  }
  runInNewContext(course("site.js"), {
    window, URLSearchParams, IntersectionObserver: window.IntersectionObserver,
    document: { querySelector: (selector) => selector === "#lcc-ai-course" ? root : null },
  });
  function intersect(target, isIntersecting, firstBottom = bottom) {
    bottom = firstBottom;
    callbacks.get(target)([{ target, isIntersecting }]);
    return fixed.hidden;
  }
  return { fixed, hero, links, intersect, callbacks };
}

test("fixed registration stays out of the tab order by default and without observer support", () => {
  assert.match(fixedTag, /\shidden\b/);
  assert.match(css, /\.mobile-register\s*\{\s*display:\s*none;\s*\}/);
  assert.doesNotMatch(css, /\.mobile-register\s*\{[^}]*display:\s*flex/);
  assert.match(css, /@media \(max-width: 980px\)[\s\S]*\.mobile-register:not\(\[hidden\]\)\s*\{[^}]*display:\s*flex;[^}]*animation:\s*register-slide-in/);
  assert.equal(setupRegister(false).fixed.hidden, true);
});

test("fixed registration appears only past the first link with no inline registration visible", () => {
  const { fixed, hero, links, intersect, callbacks } = setupRegister(true);
  const registrations = links.filter(link => link.href === fixed.href);
  assert.equal(registrations.length, 3);
  const contact = links.find(link => link.href === "/contact/");
  assert.ok(contact);
  assert.equal(callbacks.has(contact), false, "the contact link is not a registration control");
  const [first, panel, final] = registrations;
  assert.equal(fixed.hidden, true);
  assert.equal(intersect(first, false), true, "first link below the fold");
  assert.equal(intersect(first, true, 1), true, "first link partially visible");
  assert.equal(intersect(first, false, -1), false);
  assert.equal(intersect(panel, true), true);
  assert.equal(intersect(final, true), true);
  assert.equal(intersect(panel, false), true, "final link still visible");
  assert.equal(intersect(final, false), false);
  assert.equal(intersect(hero, true, 950), true, "jump to page top");
  assert.equal(intersect(hero, false, -950), false, "jump past the hero");
  assert.equal(intersect(first, true, 20), true, "scroll back to first link");
});
