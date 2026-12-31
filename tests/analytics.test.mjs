import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const source = readFileSync(fileURLToPath(new URL("../assets/analytics.js", import.meta.url)), "utf8");

function loadAnalytics(storedChoice = null, readyState = "complete", hostname = "blake.mba") {
  const listeners = new Map();
  const created = [];
  const headNodes = [];
  const bodyNodes = [];
  const writes = [];
  const session = new Map();
  const document = {
    readyState,
    head: { appendChild: (node) => headNodes.push(node) },
    body: { append: (...nodes) => bodyNodes.push(...nodes) },
    addEventListener(type, handler) {
      listeners.set(type, handler);
    },
    createElement(tagName) {
      const node = {
        tagName,
        dataset: {},
        setAttribute(name, value) { this[name] = value; },
        addEventListener() {},
        append() {},
      };
      created.push(node);
      return node;
    },
    querySelector() { return null; },
  };
  const window = {
    dataLayer: [],
    document,
    location: new URL(`https://${hostname}/contact/`),
    sessionStorage: {
      getItem: (key) => session.get(key) ?? null,
      setItem: (key, value) => session.set(key, value),
    },
    localStorage: {
      getItem(key) {
        return key === "blake_analytics_consent_v1" ? storedChoice : null;
      },
      setItem(...args) { writes.push(args); },
      removeItem(key) { writes.push(key); },
      clear() { writes.push("clear"); },
    },
  };
  vm.runInNewContext(source, { window, document, localStorage: window.localStorage, URL });
  if (readyState === "loading") {
    document.readyState = "interactive";
    listeners.get("DOMContentLoaded")?.();
  }

  function click(href, textContent, button = false) {
    const target = {
      textContent,
      getAttribute: (name) => name === "href" ? href : null,
      closest: selector => selector.includes("a[href]") || (button && selector.includes("a.button")) ? target : null,
    };
    listeners.get("click")({ target });
  }

  return { window, created, headNodes, bodyNodes, writes, click };
}

test("analytics creates only the GTM script, without a banner, settings or stylesheet", () => {
  for (const choice of [null, "granted", "denied"]) {
    for (const state of ["loading", "complete"]) {
      const { created, headNodes, bodyNodes } = loadAnalytics(choice, state);
      assert.deepEqual(created.map((node) => node.tagName), ["script"]);
      assert.deepEqual(bodyNodes, []);
      assert.deepEqual(headNodes, created);
      assert.equal(headNodes[0].src, "https://www.googletagmanager.com/gtm.js?id=GTM-KLVS6KVH");
      assert.equal(headNodes[0].async, true);
    }
  }
});

for (const hostname of [
  "localhost",
  "127.0.0.1",
  "preview.pages.dev",
  "staging.blake.mba",
  "blake-mba-github.pages.dev",
  "claude-some-branch.blake-mba-github.pages.dev",
  "a1b2c3d4.blake-mba-github.pages.dev",
]) {
  test(`analytics skips GTM and events on ${hostname}`, () => {
    const { window, headNodes, created, click } = loadAnalytics(null, "complete", hostname);
    assert.deepEqual(headNodes, []);
    assert.ok(!created.some((node) => node.tagName === "script"));
    assert.ok(!window.dataLayer.some((entry) => entry.event === "gtm.js"));
    assert.equal(window.blakeAnalytics.entrySuffix(), "｜進站 /contact/｜direct");

    window.blakeAnalytics.trackEvent("select_content", { content_type: "cta" });
    window.gtag("event", "select_content", { content_type: "cta" });
    click("/contact/", "聯絡", true);
    assert.ok(!window.dataLayer.some((entry) => Object.hasOwn(entry, "event")));
    assert.deepEqual(window.dataLayer, []);
  });
}

test("analytics inserts the GTM script on www.blake.mba", () => {
  const { headNodes } = loadAnalytics(null, "complete", "www.blake.mba");
  assert.equal(headNodes.length, 1);
  assert.equal(headNodes[0].tagName, "script");
  assert.equal(headNodes[0].src, "https://www.googletagmanager.com/gtm.js?id=GTM-KLVS6KVH");
});

test("analytics defaults to granted unless previously denied and always denies ad storage and use", () => {
  for (const choice of [null, "granted", "denied"]) {
    const { window, writes } = loadAnalytics(choice);
    const [defaults, redaction, ...rest] = window.dataLayer;
    assert.deepEqual([defaults[0], defaults[1]], ["consent", "default"]);
    assert.deepEqual({ ...defaults[2] }, {
      ad_storage: "denied",
      analytics_storage: choice ?? "granted",
      ad_user_data: "denied",
      ad_personalization: "denied",
      wait_for_update: 500,
    });
    assert.deepEqual([...redaction], ["set", "ads_data_redaction", true]);
    if (choice) {
      const update = rest.shift();
      assert.deepEqual([update[0], update[1], { ...update[2] }], ["consent", "update", { analytics_storage: choice }]);
    }
    assert.deepEqual(rest.map((entry) => entry.event), ["gtm.js"]);
    assert.deepEqual(writes, []);
  }
});

test("first-time visitors can record events without saving a choice", () => {
  const { window, writes } = loadAnalytics();
  window.blakeAnalytics.trackEvent("generate_lead", { form_name: "contact" });
  assert.deepEqual({ ...window.dataLayer.at(-1) }, { event: "generate_lead", form_name: "contact" });
  assert.deepEqual(writes, []);
});

test("first-time visitors record email, PDF and CTA clicks after DOM ready, ignoring retired links", () => {
  const { window, click } = loadAnalytics(null, "loading");
  const start = window.dataLayer.length;
  click("https://" + ["line", "me"].join(".") + "/R/ti/p/@example", "舊聯絡入口");
  click("mailto:hi@blake.mba", "hi@blake.mba");
  click("/files/course.pdf", "下載");
  click("/contact/?from=home", "聯絡", true);
  assert.deepEqual(window.dataLayer.slice(start).map((entry) => ({ ...entry })), [
    { event: "select_content", content_type: "email", item_id: "mailto", link_text: "Email" },
    { event: "file_download", content_type: "pdf", file_name: "course.pdf", link_text: "下載" },
    { event: "select_content", content_type: "cta", item_id: "/files/course.pdf", link_text: "下載" },
    { event: "select_content", content_type: "cta", item_id: "/contact/", link_text: "聯絡" },
  ]);
});

test("站內聯絡與邀約文字連結只記目的地路徑", () => {
  const { window, click } = loadAnalytics();
  const start = window.dataLayer.length;
  click("/contact/?inquiry=speaking#contact-form", "  聯絡   Blake ");
  click("https://blake.mba/speaking/#faq", "邀請演講");
  click("/insights/", "看觀點");
  click("https://example.org/contact/", "其他網站");
  assert.deepEqual(window.dataLayer.slice(start).map(entry => ({ ...entry })), [
    { event: "select_content", content_type: "inquiry_link", item_id: "/contact/", link_text: "聯絡 Blake" },
    { event: "select_content", content_type: "inquiry_link", item_id: "/speaking/", link_text: "邀請演講" },
  ]);
});

test("mailto 只記 mailto，連結與文字都不傳信箱", () => {
  const { window, click } = loadAnalytics();
  const start = window.dataLayer.length;
  click("mailto:qa@example.org?subject=hi", "寫信");
  click("mailto:qa@example.org", "qa@example.org");
  click("mailto:qa@example.org", "寄信", true);
  assert.deepEqual(window.dataLayer.slice(start).map(entry => ({ ...entry })), [
    { event: "select_content", content_type: "email", item_id: "mailto", link_text: "寫信" },
    { event: "select_content", content_type: "email", item_id: "mailto", link_text: "Email" },
    { event: "select_content", content_type: "cta", item_id: "mailto", link_text: "寄信" },
  ]);
});

test("指定社群與其子網域只記網域", () => {
  const { window, click } = loadAnalytics();
  const start = window.dataLayer.length;
  const hosts = ["www.facebook.com", "instagram.com", "www.threads.com", "threads.net", "tw.linkedin.com"];
  for (const host of hosts) click(`https://${host}/profile?q=qa`, "社群");
  click("https://notfacebook.com/", "其他網站");
  click("https://threads.com.example.org/", "其他網站");
  assert.deepEqual(window.dataLayer.slice(start).map(entry => ({ ...entry })), hosts.map(host => ({
    event: "select_content", content_type: "social", item_id: host, link_text: "社群",
  })));
});

test(".button 前往聯絡頁只記一次既有 CTA", () => {
  const { window, click } = loadAnalytics();
  const start = window.dataLayer.length;
  click("/contact/?from=home", "聯絡", true);
  assert.deepEqual(window.dataLayer.slice(start).map(entry => ({ ...entry })), [
    { event: "select_content", content_type: "cta", item_id: "/contact/", link_text: "聯絡" },
  ]);
});

test("previously denied visitors record no custom events and never write to storage", () => {
  const { window, click, writes } = loadAnalytics("denied");
  const start = window.dataLayer.length;
  window.blakeAnalytics.trackEvent("generate_lead", { form_name: "contact" });
  click("mailto:hi@blake.mba", "Email");
  click("/files/course.pdf", "PDF");
  click("/contact/", "聯絡");
  assert.equal(window.dataLayer.length, start);
  assert.deepEqual(writes, []);
});

test("generate_lead retains lead_source and drops personal fields", () => {
  const { window } = loadAnalytics("granted");

  window.blakeAnalytics.trackEvent("generate_lead", {
    form_name: "coaching inquiry",
    inquiry_type: "book_call",
    lead_source: "homepage hero",
    姓名: "測試使用者",
    Email: "test@example.com",
    message: "please reach out",
  });

  const leadEvent = window.dataLayer.find((entry) => entry?.event === "generate_lead");
  const normalizedLeadEvent = Object.fromEntries(Object.entries(leadEvent));

  assert.deepEqual(normalizedLeadEvent, {
    event: "generate_lead",
    form_name: "coaching inquiry",
    inquiry_type: "book_call",
    lead_source: "homepage hero",
  });
  assert.ok(!("姓名" in normalizedLeadEvent));
  assert.ok(!("Email" in normalizedLeadEvent));
  assert.ok(!("message" in normalizedLeadEvent));
});
