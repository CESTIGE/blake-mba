import assert from "node:assert/strict";
import { statSync } from "node:fs";
import test from "node:test";
import { createWheelHandler, setupEntrances, slideKey, targetPage } from "../assets/home-slides.js";
import { setupRecordsDialog, tilePose, tileSize } from "../assets/teaching-explorer.js";
import { attribute, projectRoot, read } from "./helpers/site-files.mjs";

const html = read("index.html");
const sections = [...html.matchAll(/<section\b([^>]*)>([\s\S]*?)<\/section>/g)];
const slides = [
  ["top", "黃大成 Blake"],
  ["identity-challenge", "猜猜看"],
  ["story", "TutorABC"],
  ["turning-point", "技術客服"],
  ["companies", "合作與採訪"],
  ["marketing-tech", "行銷與系統"],
  ["case", "卡住的案子"],
  ["case-result", "四十幾萬名會員"],
  ["built-with-ai", "這份簡報"],
  ["teaching", "授課"],
  ["class-feedback", "換你說"],
];
const content = Object.fromEntries(sections.map(([, tag, body]) => [attribute(tag, "id"), body]));
const plain = source => source.replace(/<[^>]+>/g, "").trim();

test("home has exactly eleven titled slides in order, with legacy anchors inside their owners", () => {
  assert.equal(html.match(/<section\b/g).length, 11);
  assert.equal(html.match(/<h1\b/g).length, 1);
  assert.deepEqual(sections.map(([, tag]) => [attribute(tag, "id"), attribute(tag, "data-page-title")]), slides);
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const [, tag, content] of sections) {
    assert.ok(content.includes('id="' + attribute(tag, "aria-labelledby") + '"'));
  }
  for (const [owner, anchors] of Object.entries({
    companies: ["roles", "tvbs"],
    teaching: ["teaching-records", "proof", "teaching-credentials"],
    "class-feedback": ["connect"],
  })) {
    for (const id of anchors) assert.ok(content[owner].split("<dialog")[0].includes('id="' + id + '"'), id);
  }
  assert.doesNotMatch(html, /\d\d · [A-Z]|class="eyebrow|truth-kicker|te-intro|te-mode-description/);
});

test("the eleven headings match the script and retired chapters and photos are gone", () => {
  assert.deepEqual([...html.matchAll(/<h[12]\b[^>]*>(.*?)<\/h[12]>/g)].map(m => plain(m[1])), [
    "黃大成 Blake", "哪一件事最不像我？", "從第一線業務，做到業務副總監", "技術客服",
    "合作過的單位，和採訪過我的媒體", "行銷和系統，我兩邊都做過", "做了三年多，沒能如期上線。",
    "四十幾萬名會員", "你現在看的這份簡報，是我用 AI 做的。", "4 門課，每門 26 小時",
    "你最想請 AI幫你做哪件事？",
  ]);
  assert.doesNotMatch(html, /執行致勝|創業、做業務、再創業|我參與創辦的三家公司|媒體採訪與顧問工作|我為什麼開始教課|下課後，怎麼找到我|blake-full-body|gamma-blake-photo-2/);
  for (const source of [html, read("assets/home-slides.css"), read("assets/who-is-blake.css")]) {
    assert.doesNotMatch(source, /portrait-caption|orbit-note|milestones|timeline-item|company-card|media-layout|teaching-layout|connect-card|feedback-topics/);
  }
  assert.doesNotMatch(content["turning-point"], /<img\b/);
  assert.match(content.story, /proof-tutorabc\.png/);
  const award = content.story.match(/src="([^"]+award-2018-detail\.jpg)"/)[1];
  const size = statSync(projectRoot + award).size;
  assert.ok(size > 0 && size <= 300000);
  assert.match(content.teaching, /src="\/assets\/course-photos\/blake-26\.webp"/);
});

test("four unnumbered reveals keep their keyboard order, photos and answers", () => {
  const cards = [...content["identity-challenge"].matchAll(/<button\b[^>]*data-truth-card aria-expanded="false">([\s\S]*?)<\/button>/g)];
  assert.deepEqual(cards.map(([, card]) => [
    plain(card.match(/<strong\b[^>]*>(.*?)<\/strong>/)[1]),
    attribute(card, "src").split("/").at(-1),
    plain(card.split("</strong>")[1]),
  ]), [
    ["上過電視新聞", "tvbs-remote-work-blake-interview.jpg", "真的。TVBS 來採訪遠距工作。"],
    ["跟同一位夥伴創業三次", "proof-founder-team-web.jpg", "真的。第三次創業的公司，2026 年完成逾千萬元種子輪。"],
    ["到高中教剪影片", "yongping-video-class-web.jpg", "真的。這是新北永平高中的課堂。"],
    ["有八塊腹肌", "proof-eight-pack.png", "以前真的有。這是我去衝浪的照片。"],
  ]);
});

test("home uses its own controller and keeps all image metadata and the click-to-play poster", () => {
  assert.doesNotMatch(html, /paged-sections\.(js|css)|who-is-blake\.js|<iframe\b/);
  for (const asset of ["home-slides.js", "home-slides.css", "teaching-explorer.js", "teaching-explorer.css"]) {
    assert.ok(html.includes("/assets/" + asset + "?v=20261215slides3"));
  }
  assert.match(sections[4][2], /src="\/assets\/tvbs-remote-work-blake-interview.jpg"/);
  assert.match(read("assets/home-slides.js"), /youtube-nocookie\.com\/embed\/hqGf97QMnPY/);
  assert.equal(html.match(/data-truth-card/g).length, 4);
  for (const [tag] of html.matchAll(/<img\b[^>]*>/g)) {
    assert.ok(attribute(tag, "alt")?.trim(), tag);
    assert.ok(Number(attribute(tag, "width")) > 0 && Number(attribute(tag, "height")) > 0, tag);
    assert.equal(attribute(tag, "loading"), content.top.includes(tag) ? "eager" : "lazy");
  }
  for (const [tag] of html.matchAll(/<a\b[^>]*href="https?:[^>]+>/g)) {
    assert.equal(attribute(tag, "target"), "_blank");
    assert.equal(attribute(tag, "rel"), "noreferrer");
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

test("compact layouts hide navigation and reserve a full row only for revealed cards", () => {
  const css = read("assets/home-slides.css");
  const compact = [...css.matchAll(/@media not all and \(min-width: 901px\) and \(min-height: 480px\) \{([\s\S]*?)\n\}/g)]
    .map(match => match[1]).join("\n");
  assert.match(compact, /\.page-deck-nav\s*\{\s*display: none/);
  assert.match(compact, /\.guess-grid\s*\{[^}]*repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(css, /\.guess-card\s*\{[^}]*min-height: 150px/);
  assert.match(compact, /\[aria-expanded="false"\] \.guess-answer\s*\{ display: none/);
  assert.match(compact, /\[aria-expanded="true"\]\s*\{ grid-column: 1 \/ -1/);
  assert.match(content.top, /<span>全國創新創業總會<\/span>/);
  assert.match(content["case-result"], /<span>一個多月<\/span>/);
});

test("desktop card halves, message, teaching photo and survey follow the slide grid", () => {
  const css = read("assets/home-slides.css");
  const desktop = css.match(/@media \(min-width: 901px\) and \(min-height: 480px\) \{([\s\S]*?)\n\}/)[1];
  assert.match(css, /\.guess-grid\s*\{\s*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(desktop, /\.guess-answer\s*\{\s*grid-template-columns: 50% minmax\(0, 1fr\)/);
  assert.match(desktop, /\.build-layout\s*\{[^}]*calc\(560 \* var\(--u\)\)/);
  assert.match(desktop, /\.message blockquote\s*\{ font-size: calc\(38 \* var\(--u\)\)/);
  assert.match(desktop, /\.class-photo\s*\{ inset: 0 0 0 auto; width: 50%/);
  assert.match(css, /\.class-copy ul\s*\{[^}]*repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(desktop, /\.class-copy ul\s*\{ font-size: calc\(32 \* var\(--u\)\)/);
  assert.match(desktop, /\.slide-content\s*\{ width: var\(--content\)/);
  assert.doesNotMatch(desktop, /\.survey-layout\s*\{[^}]*\bwidth:/);
});

test("only the flow, result and AI slides animate and motion requires both JS and user preference", () => {
  assert.deepEqual(Object.keys(content).filter(id => content[id].includes("data-animate")),
    ["marketing-tech", "case-result", "built-with-ai"]);
  assert.match(content["marketing-tech"], /aria-label="廣告 → 網站 → 會員 ← 門市"/);
  for (const id of ["case", "case-result"]) assert.match(content[id], /class="slide-content case-layout"/);
  const css = read("assets/home-slides.css");
  const motion = css.match(/@media \(min-width: 901px\) and \(min-height: 480px\) and \(prefers-reduced-motion: no-preference\) \{([\s\S]*?)\n\}/)[1];
  assert.match(motion, /\.member-flow\.in-view i\s*\{[^}]*700ms/);
  assert.match(motion, /#result-title \.in-view::after\s*\{[^}]*500ms/);
  assert.match(motion, /\.build-layout\.in-view > div\s*\{[^}]*transition-delay: 500ms/);
  assert.doesNotMatch(css.replace(motion, ""), /scaleX\(0\)|\.watching/);
});

test("entrances always finish after 1.2s, even without an observer callback, and never hide mobile content", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const desktop = Object.assign(new EventTarget(), { matches: true });
  const reduced = Object.assign(new EventTarget(), { matches: false });
  const classes = new Set();
  const element = { classList: {
    add: name => classes.add(name),
    remove: (...names) => names.forEach(name => classes.delete(name)),
  } };
  const page = { querySelector: () => element };
  let notify;
  const enter = setupEntrances(desktop, reduced, class {
    constructor(callback) { notify = callback; }
    observe(target) { assert.equal(target, element); }
    disconnect() {}
  });
  enter(page);
  t.mock.timers.tick(1199);
  assert.deepEqual([...classes], ["watching"]);
  t.mock.timers.tick(1);
  assert.equal(classes.size, 0);
  enter(page);
  notify([{ target: element, intersectionRatio: 0.5 }]);
  assert.ok(classes.has("in-view"));
  desktop.matches = false;
  desktop.dispatchEvent(new Event("change"));
  assert.equal(classes.size, 0);
  enter(page);
  assert.equal(classes.size, 0);
  desktop.matches = reduced.matches = true;
  enter(page);
  assert.equal(classes.size, 0);
});

function wheelHarness() {
  const desktop = { matches: true };
  const dialog = { open: false };
  const steps = [];
  const handle = createWheelHandler(desktop, dialog, key => steps.push(key), () => {});
  function wheel(deltaY, timeStamp, options = {}) {
    let prevented = false;
    handle({ deltaY, deltaX: 0, deltaMode: 0, timeStamp, ...options, preventDefault() { prevented = true; } });
    return prevented;
  }
  return { desktop, dialog, steps, wheel };
}

test("one mouse notch moves one slide, including 300px, successive ticks and line/page events", () => {
  const { steps, wheel } = wheelHarness();
  assert.match(read("assets/home-slides.js"), /addEventListener\("wheel", [^\n]*passive: false/);
  assert.equal(wheel(300, 0), true);
  assert.deepEqual(steps, ["PageDown"]);
  wheel(300, 60);
  wheel(300, 120);
  wheel(-3, 150, { deltaMode: 1 });
  wheel(-3, 180, { deltaMode: 1 });
  wheel(-1, 200, { deltaMode: 2 });
  assert.deepEqual(steps, ["PageDown", "PageDown", "PageDown", "PageUp", "PageUp", "PageUp"]);
});

test("trackpad deltas accumulate, then acceleration and a long inertial tail stay on the requested slide", () => {
  const { steps, wheel } = wheelHarness();
  assert.equal(wheel(16, 0), true);
  wheel(22, 16);
  assert.deepEqual(steps, []);
  for (const [i, delta] of [25, 60, 112, 85, 56, 44, 44, 35, 22, 12, 8, 4, 2, 1].entries()) {
    assert.equal(wheel(delta, 32 + i * 32), true);
    assert.deepEqual(steps, ["PageDown"]);
  }
  wheel(22, 32 + 13 * 32 + 140);
  wheel(18, 32 + 13 * 32 + 156);
  assert.deepEqual(steps, ["PageDown", "PageDown"]);
});

test("140ms of quiet resets both an incomplete gesture and a locked slide", () => {
  const { steps, wheel } = wheelHarness();
  wheel(25, 0);
  wheel(30, 140);
  assert.deepEqual(steps, []);
  wheel(12, 155);
  wheel(15, 294);
  assert.deepEqual(steps, ["PageDown"]);
  wheel(20, 434);
  wheel(22, 450);
  assert.deepEqual(steps, ["PageDown", "PageDown"]);
});

test("a fresh push after decay or a reversal can turn before idle, without inheriting prior deltas", () => {
  const { steps, wheel } = wheelHarness();
  [60, 40, 20, 6, 25, 22].forEach((delta, i) => wheel(delta, i * 16));
  assert.deepEqual(steps, ["PageDown", "PageDown"]);
  wheel(-20, 96);
  assert.equal(steps.length, 2);
  wheel(-25, 112);
  wheel(-12, 128);
  wheel(-8, 144);
  assert.deepEqual(steps, ["PageDown", "PageDown", "PageUp"]);
});

test("dialog, zoom, nested scrolling and natural document flow keep native wheel events", t => {
  const { desktop, dialog, steps, wheel } = wheelHarness();
  dialog.open = true;
  assert.equal(wheel(300, 0), false);
  dialog.open = false;
  assert.equal(wheel(300, 10, { ctrlKey: true }), false);
  assert.equal(wheel(300, 20, { defaultPrevented: true }), false);
  assert.equal(wheel(10, 30, { deltaX: 100 }), false);
  desktop.matches = false;
  assert.equal(wheel(300, 40), false);
  desktop.matches = true;
  const body = {};
  globalThis.document = { body };
  globalThis.getComputedStyle = node => node.style;
  t.after(() => { delete globalThis.document; delete globalThis.getComputedStyle; });
  const panel = { parentElement: body, scrollHeight: 600, clientHeight: 200, style: { overflowY: "auto" } };
  const target = { parentElement: panel };
  assert.equal(wheel(300, 50, { target }), false);
  assert.deepEqual(steps, []);
  panel.style.overflowY = "hidden";
  assert.equal(wheel(300, 60, { target }), true);
  assert.deepEqual(steps, ["PageDown"]);
});

test("rapid advances and reversals accumulate from the requested target, bounded at both ends", () => {
  let target = 0;
  const press = (key, shift) => target = targetPage(target, key, slides.length, shift);
  assert.deepEqual(["PageDown", "ArrowRight", "ArrowDown", " ", "PageUp", "ArrowLeft", "ArrowUp"]
    .map(key => press(key)), [1, 2, 3, 4, 3, 2, 1]);
  assert.equal(press(" ", true), 0);
  assert.equal(press("PageUp"), 0);
  assert.equal(press("End"), 10);
  assert.equal(press("PageDown"), 10);
  assert.equal(press("Home"), 0);
  assert.equal(targetPage(3, "Enter", 11), null);
  assert.deepEqual(Array.from({ length: 10 }, () => press("PageDown")), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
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

test("the closed native dialog includes a close action, all controls, certificate and working HTML fallback", () => {
  const [intro, dialog] = content.teaching.split("<dialog");
  assert.match(intro, /<button[^>]*aria-controls="records-dialog"[^>]*hidden>看全部授課紀錄<\/button>/);
  assert.match(intro, /href="\/courses\/#teaching-history">看全部授課紀錄<\/a>/);
  assert.match(read("courses/index.html"), /id="teaching-history"[\s\S]*<details class="history-disclosure"/);
  assert.match(dialog, /^ id="records-dialog"[^>]*>/);
  assert.doesNotMatch(dialog.split(">")[0], /\bopen\b/);
  assert.match(dialog, /<form method="dialog"><button[^>]*autofocus>關閉<\/button><\/form>/);
  assert.match(dialog, /class="te-explorer"[\s\S]*nccu-makerthon-certificate-2026\.pdf[\s\S]*<\/dialog>/);
  assert.deepEqual([...dialog.matchAll(/<button[^>]*data-mode="(\d+)"/g)].map(m => m[1]), ["6", "8", "9"]);
  assert.deepEqual([...dialog.matchAll(/data-action="(\w+)"/g)].map(m => m[1]), ["prev", "play", "next", "out", "in", "reset"]);
});

test("opening initializes the visible explorer once, suppresses slide shortcuts and restores focus on close", () => {
  const wall = {};
  const dialog = Object.assign(new EventTarget(), {
    open: false,
    showModal() { this.open = true; },
    querySelector(selector) { return selector === ".te-explorer" ? wall : null; },
  });
  let focuses = 0;
  const trigger = Object.assign(new EventTarget(), {
    hidden: true, nextElementSibling: { hidden: false }, focus() { focuses++; },
  });
  const starts = [];
  setupRecordsDialog({}, trigger);
  assert.equal(trigger.hidden, true);
  assert.equal(trigger.nextElementSibling.hidden, false);
  setupRecordsDialog(dialog, trigger, root => starts.push([dialog.open, root]));
  assert.equal(trigger.hidden, false);
  assert.equal(trigger.nextElementSibling.hidden, true);
  assert.equal(dialog.open, false);
  assert.deepEqual(starts, []);
  for (let i = 1; i <= 2; i++) {
    trigger.dispatchEvent(new Event("click"));
    assert.equal(dialog.open, true);
    assert.deepEqual(starts, [[true, wall]]);
    for (const key of ["PageDown", "PageUp", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", " ", "f", "1", "Escape"]) {
      for (const desktop of [true, false]) assert.equal(slideKey({ key }, desktop, dialog.open), null);
    }
    dialog.open = false;
    dialog.dispatchEvent(new Event("close"));
    assert.equal(focuses, i);
    assert.equal(slideKey({ key: "PageDown" }, true, dialog.open), "PageDown");
  }
});

test("every wall card keeps its original course, image and record order", () => {
  const data = JSON.parse(read("assets/teaching-explorer-data.json"));
  const cards = [...content.teaching.matchAll(/<button\b([^>]*data-index="\d+"[^>]*)>([\s\S]*?)<\/button>/g)];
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
