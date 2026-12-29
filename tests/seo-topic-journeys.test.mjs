import test from "node:test";
import assert from "node:assert/strict";
import { read } from "./helpers/site-files.mjs";

function anchors(html, { exactText = false } = {}) {
  return [...html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map(([, href, label]) => ({
    href,
    text: exactText ? label.replace(/<[^>]+>/g, "") : label.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
  }));
}

function assertContextualLink(page, href, phrase) {
  const links = anchors(read(page));
  assert.ok(
    links.some((link) => link.href === href && link.text.includes(phrase)),
    `${page}: missing contextual link "${phrase}" to ${href}`,
  );
}

test("home search and social titles explain the brand's AI value", () => {
  const html = read("index.html");
  for (const title of [
    html.match(/<title>([^<]+)<\/title>/)?.[1],
    html.match(/<meta property="og:title" content="([^"]+)">/)?.[1],
    html.match(/<meta name="twitter:title" content="([^"]+)"/)?.[1],
  ]) {
    assert.equal(title, "黃大成 Blake Huang｜企業 AI 導入顧問與實戰講師｜BLAKE.MBA");
  }
});

test("home hero offers a direct journey to the AI practice course", () => {
  assertContextualLink("index.html", "/courses/ai/", "看課程");
});

test("editorial articles offer direct contextual journeys to relevant courses", () => {
  const expectedJourneys = [
    ["articles/ai-career-positioning/index.html", "/courses/career-transition/", "AI 職涯轉型課程"],
    ["articles/ai-career-positioning/index.html", "/courses/choice-over-effort/", "職涯選擇與個人定位"],
    ["articles/taiwan-software-startup-ai-window/index.html", "/courses/software-startup/", "AI 軟體新創驗證與 MVP"],
    ["articles/taiwan-software-startup-ai-window/index.html", "/courses/entrepreneurship/", "問題驗證開始的創業實戰課程"],
    ["articles/first-principles-idiot-index/index.html", "/courses/entrepreneurship/", "問題驗證開始的創業實戰課程"],
    ["articles/first-principles-idiot-index/index.html", "/courses/software-startup/", "第一性原理驗證軟體產品"],
    ["articles/pattern-recognition-decision-making/index.html", "/courses/ai/", "AI 研究、判斷與驗證工作流程"],
    ["articles/pattern-recognition-decision-making/index.html", "/courses/choice-over-effort/", "職涯選擇與個人定位"],
    ["articles/books-grow-old-dreams-dont-rust/index.html", "/courses/career-transition/", "職涯方向與能力證據"],
  ];

  for (const [page, href, phrase] of expectedJourneys) {
    assertContextualLink(page, href, phrase);
  }
});

function schema(html, type) {
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .map(([, json]) => JSON.parse(json)).filter(block => block["@type"] === type);
  assert.equal(blocks.length, 1, type);
  return blocks[0];
}

function assertVisibleFaq(html, count) {
  const faq = html.match(/<section[^>]* id="faq"[^>]*>([\s\S]*?)<\/section>/)?.[1];
  assert.ok(faq);
  assert.doesNotMatch(faq, /<details\b/);
  const visible = [...faq.matchAll(/<h3>([^<]+)<\/h3>\s*<p>([^<]+)<\/p>/g)]
    .map(([, question, answer]) => [question, answer]);
  assert.equal(visible.length, count);
  assert.deepEqual(schema(html, "FAQPage").mainEntity.map(q => [q.name, q.acceptedAnswer.text]), visible);
}

test("企業 AI 培訓補助有六項摘要、直接顯示的問答與麵包屑，保留師資規定摺疊", () => {
  const html = read("ai-enterprise/index.html");
  const summary = html.match(/<h2>重點摘要<\/h2>([\s\S]*?)<\/section>/);
  assert.ok(summary && summary.index > html.indexOf('class="hero"') && summary.index < html.indexOf("01 ／ 申請資格"));
  assert.equal((summary[1].match(/<li>/g) ?? []).length, 6);
  assertVisibleFaq(html, 5);
  assert.deepEqual(schema(html, "BreadcrumbList").itemListElement.map(item => [item.position, item.name, item.item]), [
    [1, "首頁", "https://blake.mba/"], [2, "企業 AI 培訓補助", "https://blake.mba/ai-enterprise/"],
  ]);
  assert.equal((html.match(/<details\b/g) ?? []).length, 1);
  assert.match(html, /<details><summary>查看師資、出席與工具使用規定<\/summary>/);
  const groups = [...html.matchAll(/<div class="buttons">([\s\S]*?)<\/div>/g)];
  assert.equal(groups.length, 2);
  for (const [, buttons] of groups) {
    assert.deepEqual(anchors(buttons), [{
      href: "/contact/?inquiry=ai-enterprise-subsidy#contact-form",
      text: "填聯絡表單，找 Blake 討論申請 →",
    }]);
  }
  assert.doesNotMatch(html, /class="qr"|\.qr\b|QR Code/);
});

test("五個入口各提供一次有來源標示的補助連結", () => {
  for (const [page, source] of [
    ["index.html", "home"], ["speaking/index.html", "speaking"], ["insights/index.html", "insights"],
    ["topics/digital-transformation/index.html", "topic-digital-transformation"],
    ["topics/ai-application/index.html", "topic-ai-application"],
  ]) {
    const text = "服務業公司想讓員工學 AI？看企業 AI 培訓補助怎麼申請 →";
    const href = `/ai-enterprise/?from=${source}`;
    assert.deepEqual(anchors(read(page)).filter(a => a.href === href), [{ href, text }], page);
  }
});

test("演講與企業內訓四題問答直接顯示，與 FAQPage 逐字一致", () => {
  const html = read("speaking/index.html");
  assert.doesNotMatch(html, /<details\b/);
  assertVisibleFaq(html, 4);
});

test("主題總覽與四頁的標題、說明、相關文章及麵包屑一致", () => {
  const html = read("topics/index.html");
  const origin = "https://blake.mba";
  const overview = origin + "/topics/";
  assert.equal(schema(html, "CollectionPage").url, overview);
  assert.deepEqual(schema(html, "BreadcrumbList").itemListElement.map(item => item.name), ["首頁", "主題總覽"]);
  assert.ok(html.includes('<meta property="og:image" content="https://blake.mba/topics/og.png">'));
  assertContextualLink("index.html", "/topics/", "主題總覽");
  assertContextualLink("insights/index.html", "/topics/", "依主題瀏覽 →");

  const slugs = ["ai-application", "digital-transformation", "sales-team-management", "startup-stories"];
  const items = schema(html, "ItemList").itemListElement;
  const cards = html.match(/<article\b[^>]*>[\s\S]*?<\/article>/g) ?? [];
  assert.equal(items.length, slugs.length);
  assert.equal(cards.length, slugs.length);
  slugs.forEach((slug, index) => {
    const href = "/topics/" + slug + "/";
    const topic = read(href.slice(1) + "index.html");
    const text = topic.match(/<h1\b[^>]*>(.*?)<\/h1>/)[1].replace(/<[^>]*>/g, "");
    const description = topic.match(/<meta name="description" content="([^"]+)">/)[1];
    const sections = topic.match(/<section[^>]+id="articles"[^>]*>([\s\S]*?)<\/section>/)[1];
    const links = [...sections.matchAll(/<h3>(<a [^>]+>.*?<\/a>)<\/h3>/g)]
      .map(([, a]) => anchors(a, { exactText: true })[0]);
    const [heading] = anchors(cards[index]);
    const [, ...articles] = anchors(cards[index], { exactText: true });
    assert.deepEqual(heading, { href, text });
    assert.equal(articles.length, 2, slug);
    assert.equal(new Set(articles.map(article => article.href)).size, 2, slug);
    assert.deepEqual(articles, links.slice(0, 2), slug);
    assert.ok(cards[index].includes("<p>" + description + "</p>"));
    const item = items[index];
    assert.deepEqual([item.position, item.name, item.url], [index + 1, text, origin + href]);
    const crumbs = schema(topic, "BreadcrumbList").itemListElement;
    assert.deepEqual(crumbs.map(item => [item.position, item.item]), [
      [1, origin + "/"], [2, origin + "/insights/"], [3, overview], [4, origin + href],
    ]);
    const trail = topic.match(/<div class="transform-breadcrumbs"[^>]*>(.*?)<\/div>/)[1];
    assert.deepEqual(anchors(trail).at(-1), { href: "/topics/", text: "主題總覽" });
  });
});
