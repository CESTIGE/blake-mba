import assert from "node:assert/strict";
import test from "node:test";
import { slideKey, targetPage } from "../assets/home-slides.js";
import { tilePose, tileSize } from "../assets/teaching-explorer.js";
import { attribute, read } from "./helpers/site-files.mjs";

const html = read("index.html");
const sections = [...html.matchAll(/<section\b([^>]*)>([\s\S]*?)<\/section>/g)];
const slides = [
  ["top", "我是 Blake"],
  ["identity-challenge", "猜猜看"],
  ["story", "我的經歷"],
  ["companies", "三家公司"],
  ["roles", "媒體與顧問"],
  ["teaching", "為什麼教課"],
  ["teaching-records", "授課足跡"],
  ["class-feedback", "想聽你說"],
  ["connect", "保持聯絡"],
];

test("home has exactly nine titled slides in order, with legacy anchors inside their owners", () => {
  assert.equal(html.match(/<section\b/g).length, 9);
  assert.equal(html.match(/<h1\b/g).length, 1);
  assert.deepEqual(sections.map(([, tag]) => [attribute(tag, "id"), attribute(tag, "data-page-title")]), slides);
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const [, tag, content] of sections) {
    assert.ok(content.includes('id="' + attribute(tag, "aria-labelledby") + '"'));
  }
  assert.match(sections[4][2], /id="tvbs"/);
  assert.match(sections[6][2], /id="proof"/);
  assert.match(sections[6][2], /id="teaching-credentials"/);
  assert.doesNotMatch(html, /\d\d · [A-Z]|class="eyebrow|truth-kicker|te-intro|te-mode-description/);
});

test("home uses its own controller and keeps all image metadata and the click-to-play poster", () => {
  assert.doesNotMatch(html, /paged-sections\.(js|css)|who-is-blake\.js|<iframe\b/);
  for (const asset of ["home-slides.js", "home-slides.css", "teaching-explorer.js", "teaching-explorer.css"]) {
    assert.ok(html.includes("/assets/" + asset + "?v=20261215slides1"));
  }
  assert.match(sections[4][2], /src="\/assets\/tvbs-remote-work-blake-interview.jpg"/);
  assert.match(read("assets/home-slides.js"), /youtube-nocookie\.com\/embed\/hqGf97QMnPY/);
  assert.equal(html.match(/data-truth-card/g).length, 4);
  for (const [tag] of html.matchAll(/<img\b[^>]*>/g)) {
    assert.ok(attribute(tag, "alt")?.trim(), tag);
    assert.ok(Number(attribute(tag, "width")) > 0 && Number(attribute(tag, "height")) > 0, tag);
  }
});

test("desktop snap and controller share the presentation breakpoint and design scale", () => {
  const css = read("assets/home-slides.css");
  const condition = "(min-width: 901px) and (min-height: 480px)";
  assert.ok(read("assets/home-slides.js").includes(condition));
  assert.ok(css.includes("@media " + condition));
  assert.ok(css.includes("--u: min(calc(100vw / 1440), calc(100svh / 810))"));
  assert.match(css, /html\.home-slides\s*\{[^}]*scroll-snap-type: y mandatory/);
  assert.match(css, /main > section\s*\{[^}]*height: 100svh;[^}]*overflow: hidden;[^}]*scroll-snap-align: start;[^}]*scroll-snap-stop: always;[^}]*scroll-margin: 0;/);
  assert.doesNotMatch(css, /scroll-behavior: smooth|scroll-snap-type: y proximity/);
});

test("rapid advances and reversals accumulate from the requested target, bounded at both ends", () => {
  let target = 0;
  const press = (key, shift) => target = targetPage(target, key, slides.length, shift);
  assert.deepEqual(["PageDown", "ArrowRight", "ArrowDown", " ", "PageUp", "ArrowLeft", "ArrowUp"]
    .map(key => press(key)), [1, 2, 3, 4, 3, 2, 1]);
  assert.equal(press(" ", true), 0);
  assert.equal(press("PageUp"), 0);
  assert.equal(press("End"), 8);
  assert.equal(press("PageDown"), 8);
  assert.equal(press("Home"), 0);
  assert.equal(targetPage(3, "Enter", 9), null);
  assert.deepEqual(Array.from({ length: 8 }, () => press("PageDown")), [1, 2, 3, 4, 5, 6, 7, 8]);
});

test("keys respect editable and interactive focus, modifiers and natural scrolling mode", () => {
  const focused = tag => ({ closest: selector => selector.split(", ").includes(tag) });
  for (const tag of ["input", "textarea", "select"]) {
    assert.equal(slideKey({ key: "PageDown", target: focused(tag) }, true), null);
  }
  assert.equal(slideKey({ key: "End", target: { isContentEditable: true } }, true), null);
  for (const modifier of ["ctrlKey", "metaKey", "altKey"]) {
    assert.equal(slideKey({ key: "PageUp", [modifier]: true }, true), null);
  }
  for (const tag of ["a", "button"]) {
    for (const key of [" ", "Enter", "PageDown", "ArrowRight", "f"]) {
      assert.equal(slideKey({ key, target: focused(tag) }, true), [" ", "Enter"].includes(key) ? null : key);
    }
  }
  for (const key of ["ArrowDown", " ", "Home", "End", "f", "1", "PageUp", "PageDown"]) {
    assert.equal(slideKey({ key }, false), key.startsWith("Page") ? key : null);
  }
});

test("every wall card keeps its original course, image and record order", () => {
  const data = JSON.parse(read("assets/teaching-explorer-data.json"));
  const cards = [...sections[6][2].matchAll(/<button\b([^>]*data-index="\d+"[^>]*)>([\s\S]*?)<\/button>/g)];
  assert.equal(cards.length, 32);
  assert.equal(data.length, cards.length);
  cards.forEach(([, tag, content], i) => {
    assert.equal(Number(attribute(tag, "data-index")), i);
    assert.equal(attribute(tag, "aria-label"), data[i].org + "：" + data[i].title);
    assert.equal(attribute(content, "src"), data[i].image);
    assert.ok(content.includes(data[i].title) && content.includes(data[i].org));
  });
});

test("resized wall cards stay inside the stage in all three modes, including drag and maximum zoom", () => {
  for (const [width, height] of [[256, 340], [319, 340], [659, 430], [470, 264], [794, 446], [1588, 892]]) {
    const stage = { width, height };
    const tile = tileSize(width, height);
    assert.ok(tile.height < height && tile.width < width);
    assert.ok(Math.abs(tile.width / tile.height - 170 / 176) < 1e-6);
    for (const mode of [6, 8, 9]) {
      for (const zoom of [0.4, 1, 2]) {
        for (let phase = 0; phase < 25; phase++) {
          const state = { mode, index: 17, zoom, phase, panX: (phase - 12) * 107, panY: height * 0.15 };
          const rows = new Set();
          for (let i = 0; i < 32; i++) {
            const { x, y, scale, opacity } = tilePose(i, 32, stage, tile, state);
            assert.ok(Math.abs(x) + tile.width * scale / 2 <= width / 2);
            assert.ok(Math.abs(y) + tile.height * scale / 2 <= height / 2);
            if (opacity >= 0.3) rows.add(i % 3);
          }
          assert.ok(rows.size > 0);
          if (mode === 8) assert.equal(rows.size, 3);
        }
      }
    }
  }
});
