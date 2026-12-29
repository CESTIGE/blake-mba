import assert from "node:assert/strict";
import { statSync } from "node:fs";
import test from "node:test";
import { createWheelHandler, setupDataFlow, setupEntrances, slideKey, targetPage } from "../assets/home-slides.js";
import { frontIndex, tilePose, tileSize, wallSlots } from "../assets/teaching-explorer.js";
import { attribute, projectRoot, read } from "./helpers/site-files.mjs";

const html = read("index.html");
const sections = [...html.matchAll(/<section\b([^>]*)>([\s\S]*?)<\/section>/g)];
const slides = [
  ["top", "我是 Blake"],
  ["identity-challenge", "猜猜看"],
  ["story", "我的經歷"],
  ["companies", "三家公司"],
  ["aiedp", "AIEDP 專利"],
  ["partners", "合作地圖"],
  ["stage", "Meet Taipei"],
  ["roles", "媒體與顧問"],
  ["teaching", "授課經驗"],
  ["teaching-records", "授課足跡"],
  ["class-feedback", "想聽你說"],
  ["connect", "保持聯絡"],
];
const content = Object.fromEntries(sections.map(([, tag, body]) => [attribute(tag, "id"), body]));
const plain = source => source.replace(/<[^>]+>/g, "").trim();

test("home has exactly twelve titled slides in order, with legacy anchors inside their owners", () => {
  assert.equal(html.match(/<section\b/g).length, 12);
  assert.equal(html.match(/<h1\b/g).length, 1);
  assert.deepEqual(sections.map(([, tag]) => [attribute(tag, "id"), attribute(tag, "data-page-title")]), slides);
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const [, tag, content] of sections) {
    assert.ok(content.includes('id="' + attribute(tag, "aria-labelledby") + '"'));
  }
  for (const [owner, anchors] of Object.entries({
    aiedp: ["marketing-tech"],
    roles: ["tvbs"],
    "teaching-records": ["proof", "teaching-credentials"],
  })) {
    for (const id of anchors) assert.ok(content[owner].includes('id="' + id + '"'), id);
  }
  assert.doesNotMatch(html, /\d\d · [A-Z]|class="eyebrow|truth-kicker|te-intro|te-mode-description/);
});

test("the twelve headings match the script and retired chapters and photos are gone", () => {
  assert.deepEqual([...html.matchAll(/<h[12]\b[^>]*>(.*?)<\/h[12]>/g)].map(m => plain(m[1])), [
    "企業用 AI，先把一件工作做成。", "哪一個，最不像 BLAKE？", "從第一線成交，到把經驗做成產品。",
    "我創辦與共同創辦的三家公司", "AIEDP，把企業資料接成同一份", "我和這些單位合作過", "新創如何擁抱AI 產業化新浪潮",
    "媒體專訪與企業顧問", "走進課堂，分享實戰經驗", "走進課堂，看見交流。",
    "最後，我想聽你說。", "從最新動態開始，繼續保持連結。",
  ]);
  for (const source of [html, read("assets/home-slides.css"), read("assets/home-slides.js")]) {
    assert.doesNotMatch(source, /turning-point|case-layout|case-result|built-with-ai|build-layout|records-dialog|proof-tutorabc|course-photos/);
  }
  assert.doesNotMatch(plain(html), /年薪|技術客服|三年多|這份簡報|26 小時|4 門課/);
  const award = content["identity-challenge"].match(/src="([^"]+award-2018-detail\.jpg)"/)[1];
  const size = statSync(projectRoot + award).size;
  assert.ok(size > 0 && size <= 300000);
});

test("the opening restores the highlighted promise, portrait seal and six credits", () => {
  assert.match(content.top, /黃大成 Blake[\s\S]*企業用 AI，<br>先把<em>一件工作<\/em>做成。/);
  assert.match(plain(content.top), /帶過逾百人的業務團隊，和夥伴三次創業，做過數位行銷、會員系統和企業顧問。\s+現在教企業把 AI 用進工作。/);
  assert.match(content.top, /href="\/contact\/">找我合作[\s\S]*href="\/courses\/ai\/">看課程/);
  assert.match(plain(content.top), /執行致勝\s+所學傳承\s+合作、授課與採訪\s+UV100・台積電慈善基金會・政治大學・輔仁大學・全國創新創業總會・TVBS/);
});

test("career stations keep dates, organizations, headline results and explanations together", () => {
  assert.deepEqual([...content.story.matchAll(/<li>([\s\S]*?)<\/li>/g)]
    .map(([, item]) => plain(item).split(/\n\s*/)), [
    ["2015 以前", "希均", "第一次創業", "從零開始找客戶、做網站和電商。"],
    ["2015–2021", "TutorABC", "逾百人團隊", "從第一線業務做到業務副總監，帶出超過 10 位主管。"],
    ["2022 至今", "metabiz 用益網路科技", "近 200 個品牌", "共同創辦，團隊幫品牌接起會員、電商和門市資料。"],
    ["2026", "tmarsbase 創火星基地", "教企業用 AI", "把商業、管理和 AI 經驗做成課程與顧問服務。"],
  ]);
});

test("four unnumbered reveals keep their keyboard order, photos and answers", () => {
  const cards = [...content["identity-challenge"].matchAll(/<button\b[^>]*data-truth-card aria-expanded="false">([\s\S]*?)<\/button>/g)];
  assert.deepEqual(cards.map(([, card]) => [
    plain(card.match(/<strong\b[^>]*>(.*?)<\/strong>/)[1]),
    attribute(card, "src").split("/").at(-1),
    card.split("</strong>")[1].split("<br>").map(plain),
  ]), [
    ["從第一線業務，走到業務副總監", "tutorgroup-accountability-award-2018-detail.jpg", ["真的。2018 年拿到", "iTutorGroup", "Accountability Award。"]],
    ["創辦公司，把問題一步步做成產品", "proof-founder-team-web.jpg", ["真的。", "這是 metabiz 團隊", "在 LITEON+ 的合照。"]],
    ["把創業、管理與 AI，帶進教學現場", "nantou-auto-ai-20260812-web.jpg", ["真的。2026 年 8 月，", "在南投教汽車業者。"]],
    ["我有八塊腹肌", "proof-eight-pack.png", ["也是真的。", "這是以前去衝浪的照片。"]],
  ]);
});

test("desktop milestones have room between columns", () => {
  const css = read("assets/home-slides.css");
  assert.match(css, /\.milestones\s*\{[^}]*--column-gap: calc\(40 \* var\(--u\)\);[^}]*gap: var\(--column-gap\)/);
  assert.match(css, /\.milestones strong\s*\{[^}]*white-space: nowrap/);
  assert.match(css, /\.milestones strong\s*\{ font-size: calc\(50 \* var\(--u\)\)/);
});

test("reveals keep full-height cover photos and the same fixed lines on phones and desktop", () => {
  const css = read("assets/home-slides.css");
  assert.match(css, /\.guess-card\s*\{[^}]*container-type: inline-size/);
  assert.match(css, /\.guess-answer\s*\{[^}]*grid-template-columns: 46% minmax\(0, 1fr\)[^}]*height: 41cqw[^}]*white-space: nowrap/);
  assert.match(css, /\.guess-answer > img, \.guess-answer \.nantou\s*\{ width: 100%; height: 100%;/);
  assert.match(css, /\.guess-answer > img\s*\{[^}]*object-fit: cover; object-position: center bottom/);
  assert.doesNotMatch(css, /\.guess-card:first-child|\.guess-answer[^{}]*\{[^}]*object-fit: contain/);
});

test("home uses its own controller and keeps all image metadata and the click-to-play poster", () => {
  assert.doesNotMatch(html, /paged-sections\.(js|css)|who-is-blake\.js|<iframe\b/);
  assert.ok(html.includes("/assets/home-slides.css?v=20261229contact1"));
  for (const asset of ["home-slides.js", "teaching-explorer.js", "teaching-explorer.css"]) {
    assert.ok(html.includes("/assets/" + asset + "?v=20261215slides8"));
  }
  assert.match(content.roles, /src="\/assets\/tvbs-remote-work-blake-interview.jpg"/);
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
  assert.match(css, /@media \(min-width: 540px\)\s*\{\s*\.guess-grid\s*\{[^}]*repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(css, /\.guess-card\s*\{[^}]*min-height: 150px/);
  assert.match(compact, /\[aria-expanded="false"\] \.guess-answer\s*\{ display: none/);
  assert.match(compact, /\[aria-expanded="true"\]\s*\{ grid-column: 1 \/ -1/);
  assert.match(content.top, /<span>全國創新創業總會<\/span>/);
  assert.match(compact, /#stage\s*\{ padding-top: 0/);
});

test("classroom collage, all six teaching engagements and the online course are present", () => {
  assert.deepEqual([...content.teaching.matchAll(/<figure\b[^>]*>([\s\S]*?)<\/figure>/g)]
    .map(([, figure]) => [attribute(figure, "src"), plain(figure)]), [
    ["/assets/teaching-gallery/keelung-ai-class.jpg", "基隆就業中心"],
    ["/assets/teaching-gallery/nantou-auto-ai-20260812-web.jpg", "南投縣汽車商業同業公會"],
    ["/assets/teaching-gallery/labor-ai-class.jpg", "勞動部相關課程"],
  ]);
  assert.deepEqual([...content.teaching.matchAll(/<dt>(.*?)<\/dt>\s*<dd>(.*?)<\/dd>/g)]
    .map(([, org, title]) => [plain(org), title]), [
    ["e 等公務園+", "數據治理共識（線上課程）"],
    ["台積電慈善基金會", "速效技職培力執行計畫"],
    ["全國創新創業總會", "ChatGPT、AI 行銷與零售"],
    ["政治大學創聯會", "創客松・創業思維課"],
    ["輔仁大學跨領域學院", "AI 創新與產業鏈結"],
    ["基隆、羅東、金門就業中心", "AI 創新與產業連結"],
  ]);
  assert.match(content.teaching, /href="https:\/\/elearn.hrd.gov.tw\/info\/10046618"[^>]*>e 等公務園\+/);
  for (const id of ["identity-challenge", "teaching"]) assert.match(content[id], /class="nantou"/);
  assert.match(read("assets/home-slides.css"), /\.nantou img\s*\{[^}]*height: 116%;[^}]*object-position: right/);
});

test("desktop reveals share a type size and height, and the teaching collage and QR stay in their columns", () => {
  const css = read("assets/home-slides.css");
  const desktop = css.match(/@media \(min-width: 901px\) and \(min-height: 480px\) \{([\s\S]*?)\n\}/)[1];
  assert.match(desktop, /\.guess-answer\s*\{[^}]*height: calc\(242 \* var\(--u\)\)[^}]*font-size: calc\(26 \* var\(--u\)\)/);
  assert.match(desktop, /\.teaching-layout\s*\{[^}]*58fr[^}]*42fr/);
  assert.match(desktop, /\.survey-layout\s*\{[^}]*calc\(420 \* var\(--u\)\)/);
  assert.match(desktop, /\.slide-content\s*\{ width: var\(--content\)/);
  assert.doesNotMatch(desktop, /\.survey-layout\s*\{[^}]*\bwidth:/);
});

test("AIEDP ties the patent to the stated sources, core, outputs and dated figures", () => {
  const flow = content.aiedp;
  const lines = plain(flow).split(/\n\s*/).filter(Boolean);
  assert.deepEqual(lines, [
    "metabiz 團隊研發", "AIEDP，把企業資料接成同一份",
    "新型專利", "M679716", "人工智慧 EDP 企業資料交換系統",
    "門市 POS", "電商CYBERBIZ・91APP", "通訊平台", "ERPOdoo", "官網", "預約", "CRM", "Excel 與資料庫",
    "AIEDP", "資料交換", "對成同一位客人", "權限與紀錄",
    "慣用的 AI", "ChatGPT", "Claude", "Gemini", "營運應用", "會員", "預約", "門市", "商城",
    "近 200 個合作品牌", "約 200 萬名會員", "9 個產業", "累計至 2026 年 11 月",
  ]);
  const patent = flow.match(/<a\b[^>]+>/)[0];
  assert.equal(decodeURI(attribute(patent, "href")), "https://info.technews.tw/company/90350153-用益網路科技股份有限公司");
  assert.equal(attribute(patent, "aria-label"), "新型專利 M679716，查看專利登記資料");
  assert.match(flow, /role="img" aria-label="[^"]*門市 POS[^"]*通訊平台[^"]*AIEDP[^"]*ChatGPT[^"]*商城/);
  assert.deepEqual([...flow.matchAll(/<img src="\/assets\/partners\/(.+?)"/g)].map(m => m[1]),
    ["openai.svg", "claude.svg", "gemini.svg"]);
});

test("each of the eight inputs and seven outputs has a static route and a matching motion path", () => {
  const svg = content.aiedp.match(/<svg class="aiedp-lines"[\s\S]*?<\/svg>/)[0];
  const routes = [...svg.matchAll(/<path id="([^"]+)"/g)].map(m => m[1]);
  assert.equal(routes.filter(id => id.startsWith("in-")).length, 8);
  assert.equal(routes.filter(id => id.startsWith("out-")).length, 7);
  assert.deepEqual([...svg.matchAll(/offset-path: url\(#([^)]+)\)/g)].map(m => m[1]).sort(), routes.sort());
});

test("the partnership map names all 20 units, assets and relationships in mobile reading order", () => {
  const map = content.partners;
  assert.doesNotMatch(map, /官方|認證|策略夥伴/);
  assert.match(map, /包含公司入選的計畫、投資方，<br>和我授課的單位。/);
  assert.match(map, /blake-hero-20261215\.jpg[^>]*>[\s\S]*?<figcaption>黃大成 Blake<\/figcaption>/);
  assert.equal(map.match(/<path pathLength="1"/g).length, 6);
  const groups = map.split('<div class="partner-group ').slice(1);
  const cards = groups.map(group => [...group.matchAll(/<figure>\s*<div class="partner-logo[^"]*">([\s\S]*?)<\/div>\s*([\s\S]*?)<\/figure>/g)]
    .map(([, mark, caption]) => [attribute(mark, "alt") ?? plain(mark), attribute(mark, "src")?.split("/").at(-1),
      plain(mark), plain(caption)]));
  assert.equal(cards.flat().length, 20);
  assert.deepEqual(groups.map(group => group.match(/<h3>(.+?)<\/h3>/)[1]),
    ["AI 與科技", "新創加速器", "品牌", "投資方", "公協會與公部門", "大學與社大"]);
  assert.deepEqual(cards, [
    [
      ["NVIDIA", "nvidia.png", "", "入選 Inception 計畫"],
      ["OpenAI", "openai.svg", "OpenAI", "加入 Partner Network"],
      ["Anthropic", "claude.svg", "Claude", "加入 Partner Network"],
      ["Microsoft", undefined, "Microsoft", "經銷合作"],
    ], [
      ["LITEON+", "liteon-plus.png", "", "首屆重點成員"],
      ["Garage+", undefined, "Garage+", "入選加速器"],
      ["雲豹育成", "leopard.png", "雲豹育成", "第 13 屆團隊"],
      ["北醫大加速器", "tmu.png", "臺北醫學大學", "入選加速器"],
    ], [
      ["UV100", "uv100.webp", "", ""],
      ["HAPPYHAIR", undefined, "HAPPYHAIR", ""],
    ], [
      ["國發基金", undefined, "國發基金", ""],
      ["宇斻管顧", "mosaic.png", "宇斻管顧", ""],
    ], [
      ["全國創新創業總會", "niea.png", "", "AI 課程授課"],
      ["台積電慈善基金會", "tsmc.png", "", "技職培力計畫"],
      ["勞動部勞動力發展署", "wda.png", "", "就業中心授課"],
      ["扶輪社", "rotary.png", "", "醫療與 AI 講座"],
    ], [
      ["政治大學", "nccu.png", "", "創業思維課"],
      ["輔仁大學", "fju.jpg", "輔仁大學", "AI 創新課程"],
      ["國立臺北商業大學", "ntub-current.jpg", "臺北商業大學", "AI 學習應用"],
      ["林口社區大學", "lcc-web.png", "林口社區大學", "AI 職場課程"],
    ],
  ]);
});

test("only the partnership map enters, and both animations are limited to desktop screens without reduced motion", () => {
  assert.deepEqual(Object.keys(content).filter(id => content[id].includes("data-animate")), ["partners"]);
  const css = read("assets/home-slides.css");
  const motion = css.match(/@media screen and \(min-width: 901px\) and \(min-height: 480px\) and \(prefers-reduced-motion: no-preference\) \{([\s\S]*?)\n\}/)[1];
  assert.match(motion, /\.partner-map\.in-view \.partner-lines path\s*\{[^}]*650ms/);
  assert.match(motion, /\.partner-map\.in-view \.partner-group\s*\{[^}]*480ms ease-out 240ms/);
  assert.match(motion, /\.aiedp-lines\.flowing circle \{ animation-play-state: running/);
  assert.match(css, /\.aiedp-lines circle \{ display: none/);
  assert.doesNotMatch(css.replace(motion, ""), /\.watching|animation: aiedp-/);
});

test("data flow pauses off screen or in a hidden tab and resumes only while visible", t => {
  globalThis.document = Object.assign(new EventTarget(), { hidden: false });
  t.after(() => { delete globalThis.document; });
  let notify;
  let playing;
  const lines = { classList: { toggle(name, value) {
    assert.equal(name, "flowing");
    playing = value;
  } } };
  setupDataFlow(lines, class {
    constructor(callback) { notify = callback; }
    observe(target) { assert.equal(target, lines); }
  });
  notify([{ isIntersecting: true }]);
  assert.equal(playing, true);
  document.hidden = true;
  document.dispatchEvent(new Event("visibilitychange"));
  assert.equal(playing, false);
  notify([{ isIntersecting: false }]);
  document.hidden = false;
  document.dispatchEvent(new Event("visibilitychange"));
  assert.equal(playing, false);
  notify([{ isIntersecting: true }]);
  assert.equal(playing, true);
  notify([{ isIntersecting: false }]);
  assert.equal(playing, false);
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
  const steps = [];
  const handle = createWheelHandler(desktop, key => steps.push(key), () => {});
  function wheel(deltaY, timeStamp, options = {}) {
    let prevented = false;
    handle({ deltaY, deltaX: 0, deltaMode: 0, timeStamp, ...options, preventDefault() { prevented = true; } });
    return prevented;
  }
  return { desktop, steps, wheel };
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

test("zoom, nested scrolling and natural document flow keep native wheel events", t => {
  const { desktop, steps, wheel } = wheelHarness();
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
  assert.equal(press("End"), 11);
  assert.equal(press("PageDown"), 11);
  assert.equal(press("Home"), 0);
  assert.equal(targetPage(3, "Enter", slides.length), null);
  assert.deepEqual(Array.from({ length: 11 }, () => press("PageDown")), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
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

test("the inline wall defaults to the ellipse, with all controls and the certificate", () => {
  const wall = content["teaching-records"];
  assert.doesNotMatch(html, /<dialog|aria-haspopup="dialog"/);
  assert.match(wall, /class="te-explorer" data-mode="9"/);
  assert.match(wall, /nccu-makerthon-certificate-2026\.pdf/);
  assert.match(wall, /class="te-stage"[\s\S]*class="te-detail"[\s\S]*class="te-toolbar"/);
  assert.deepEqual([...wall.matchAll(/<button[^>]*data-mode="(\d+)" aria-pressed="(\w+)"/g)]
    .map(m => m.slice(1)), [["6", "false"], ["8", "false"], ["9", "true"]]);
  assert.deepEqual([...wall.matchAll(/data-action="(\w+)"/g)].map(m => m[1]), ["prev", "play", "next", "out", "in", "reset"]);
  const controller = read("assets/teaching-explorer.js");
  assert.doesNotMatch(controller, /dialog|keydown/);
  assert.match(controller, /paused = reduced\.matches \|\| !desktop\.matches/);
  for (const key of ["ArrowDown", "PageDown", "PageUp", "ArrowLeft", " "]) {
    assert.equal(slideKey({ key, target: { closest: () => null } }, true), key);
  }
});

test("every wall card keeps its original course, image and record order", () => {
  const data = JSON.parse(read("assets/teaching-explorer-data.json"));
  const cards = [...content["teaching-records"].matchAll(/<button\b([^>]*data-index="\d+"[^>]*)>([\s\S]*?)<\/button>/g)];
  assert.equal(cards.length, 32);
  assert.equal(data.length, cards.length);
  cards.forEach(([, tag, content], i) => {
    assert.equal(Number(attribute(tag, "data-index")), i);
    assert.equal(attribute(tag, "aria-label"), data[i].org + "：" + data[i].title);
    assert.equal(attribute(content, "src"), data[i].image);
    assert.ok(content.includes(data[i].title) && content.includes(data[i].org));
  });
});

test("photos fill their cards, logos fit inside and the centered title has its own row", () => {
  const css = read("assets/teaching-explorer.css");
  assert.match(css, /\.te-card img\s*\{[^}]*object-fit: contain/);
  assert.match(css, /\.te-photo img\s*\{[^}]*object-fit: cover/);
  assert.match(css, /\.te-detail h3\s*\{[^}]*flex: 0 0 100%; text-align: center/);
  assert.match(css, /\.te-detail :is\(small, p\)\s*\{ white-space: nowrap/);
  assert.match(read("assets/home-slides.css"), /\.class-certificate-link\s*\{[^}]*text-decoration-line: underline;[^}]*text-decoration-skip-ink: none/);
});

test("the wall opens on Keelung and all five photos reach the front during one stable rotation", () => {
  const records = JSON.parse(read("assets/teaching-explorer-data.json"));
  const slots = wallSlots(records);
  assert.equal(new Set(slots).size, records.length);
  const anchor = slots.indexOf(Math.floor(slots.length / 2));
  assert.match(records[anchor].image, /keelung-ai-class\.jpg$/);
  const stage = { width: 1200, height: 464 };
  const tile = tileSize(stage.width, stage.height);
  const state = { mode: 9, slots, anchor, index: anchor, zoom: 1, panX: 0, panY: 0 };
  const photos = new Set();
  let lastChange = 0;
  for (let frame = 0; frame < 60 * 2 * Math.PI / 0.12; frame++) {
    state.phase = frame / 60;
    const poses = slots.map((_, i) => tilePose(i, slots.length, stage, tile, state));
    const front = frontIndex(poses, state);
    assert.ok(poses.every(pose => pose.depth <= poses[front].depth + 1e-9));
    if (front !== state.index) {
      assert.ok(frame - lastChange >= 60, "no transient selections");
      lastChange = frame;
      state.index = front;
    }
    if (records[front].kind === "課堂照片") photos.add(front);
  }
  assert.equal(photos.size, 5);
});

test("either moving layout can bring any record to the center and track the front after dragging", () => {
  const slots = wallSlots(JSON.parse(read("assets/teaching-explorer-data.json")));
  const stage = { width: 1200, height: 464 };
  for (const mode of [8, 9]) {
    const tile = tileSize(stage.width, stage.height, mode);
    for (const anchor of slots) {
      const state = { mode, slots, anchor, index: 0, zoom: 1, panX: 0, panY: 0, phase: 0 };
      const layout = () => slots.map((_, i) => tilePose(i, slots.length, stage, tile, state));
      const centered = layout();
      assert.equal(frontIndex(centered, state), anchor);
      assert.ok(Math.hypot(centered[anchor].x, centered[anchor].y) < 1e-6);
      Object.assign(state, { index: anchor, panX: -424, panY: 31, phase: 6.5, zoom: 1.2 });
      const moved = layout();
      const front = moved[frontIndex(moved, state)];
      assert.equal(front.opacity, 1);
      const distance = p => Math.hypot(p.x, p.y);
      for (const pose of moved.filter(p => p.opacity >= 0.3)) {
        if (mode === 8) assert.ok(distance(front) <= distance(pose) + 1e-6);
        else assert.ok(front.depth >= pose.depth - 1e-9);
      }
    }
  }
  assert.equal(frontIndex([], { mode: 6, index: 17 }), 17);
});

test("resized wall cards stay inside the stage in all three modes, including drag and maximum zoom", () => {
  for (const [width, height] of [
    [256, 340], [288, 340], [319, 340], [351, 340], [659, 430], [691, 430],
    [470, 264], [794, 446], [1588, 892], [853, 330], [1200, 464], [1600, 619],
  ]) {
    const stage = { width, height };
    for (const mode of [6, 8, 9]) {
      const tile = tileSize(width, height, mode);
      assert.ok(tile.height < height && tile.width < width);
      if (mode !== 8) assert.ok(Math.abs(tile.width / tile.height - 170 / 176) < 1e-6);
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

test("the front card is at least 230 design units wide throughout a full rotation", () => {
  const stage = { width: 1200, height: 464 };
  assert.ok(read("assets/teaching-explorer.css").includes("--stage-height: calc(464 * var(--u))"));
  for (const mode of [6, 8, 9]) {
    const tile = tileSize(stage.width, stage.height, mode);
    for (let phase = 0; phase < 54; phase += 0.25) {
      const state = { mode, index: 0, zoom: 1, phase, panX: 0, panY: 0 };
      const cards = Array.from({ length: 32 }, (_, i) => tilePose(i, 32, stage, tile, state));
      const [front] = cards.filter(card => card.opacity === 1).sort((a, b) => b.depth - a.depth);
      assert.ok(tile.width * front.scale * Math.cos(front.rotation) >= 230, mode + " phase " + phase);
    }
  }
});
