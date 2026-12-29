import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../assets/site.js', import.meta.url), 'utf8');
const analytics = readFileSync(new URL('../assets/analytics.js', import.meta.url), 'utf8');
const initialize = source.slice(source.indexOf('function initializeContactForm('), source.indexOf('contactForms.forEach(initializeContactForm)'));
function harness(reply, page = {}) {
  const handlers = {};
  const status = { classList: { add(value) { status.state = value; } }, setAttribute() {} };
  const request = { value: '' };
  const leadSource = { value: 'BLAKE 官網聯絡頁' };
  const form = {
    dataset: { appsScriptEndpoint: 'https://script.google.com/macros/s/test/exec' },
    resetCount: 0,
    querySelector(selector) {
      return ({ '[data-form-status]': status, '[data-request-id]': request, '[name="名單來源"]': leadSource,
        '[data-contact-frame]': { name: 'frame' } })[selector] || null;
    },
    addEventListener(name, handler) { handlers[name] = handler; },
    setAttribute() {}, removeAttribute() {}, reset() { this.resetCount++; },
  };
  let requests = 0;
  let post;
  const context = vm.createContext({
    crypto: { randomUUID: () => 'qa-request-1' }, URLSearchParams, AbortController,
    FormData: class { constructor() { return new Map([['送單識別碼', request.value], ['姓名', 'QA'], ['名單來源', leadSource.value]]); } },
    HTMLFormElement: { prototype: { submit() {} } },
    window: { ...page, addEventListener() {}, setTimeout: () => 1, clearTimeout() {} },
    fetch: async (url, options) => {
      requests++;
      post = { url, body: options.body };
      assert.equal(options.body.get('blake_response'), 'json');
      assert.equal(options.body.get('送單識別碼'), 'qa-request-1');
      if (reply instanceof Error) throw reply;
      return { ok: true, json: async () => reply };
    },
  });
  vm.runInContext(initialize, context);
  context.initializeContactForm(form);
  return { form, status, leadSource, post: () => post, submit: () => handlers.submit({ preventDefault() {} }), requests: () => requests };
}
const receipt = { source: 'blake-google-contact', requestId: 'qa-request-1', success: true, notificationSent: true };
test('matching backend JSON receipt shows success and clears submitted fields', async () => {
  const h = harness(receipt); await h.submit();
  assert.equal(h.status.state, 'is-success'); assert.equal(h.form.resetCount, 1); assert.equal(h.requests(), 1);
});
for (const [name, reply] of [
  ['mismatched request', { ...receipt, requestId: 'another-request' }],
  ['wrong source', { ...receipt, source: 'other' }],
  ['backend failure', { ...receipt, success: false }],
  ['network failure', new Error('connection lost')],
]) test(`${name} preserves fields and never reports success or automatically retries`, async () => {
  const h = harness(reply); await h.submit();
  assert.equal(h.status.state, 'is-error'); assert.equal(h.form.resetCount, 0); assert.equal(h.requests(), 1);
});
test('saved lead with notification failure reports saved data without claiming mail delivery', async () => {
  const h = harness({ ...receipt, notificationSent: false }); await h.submit();
  assert.equal(h.status.state, 'is-success'); assert.match(h.status.textContent, /通知.*延遲/);
});

function visit(path, sessionStorage, referrer = '', consent = null) {
  const window = {
    location: new URL(path, 'https://blake.mba'),
    localStorage: { getItem: () => consent },
    sessionStorage,
  };
  const document = {
    referrer, head: { appendChild() {} }, createElement: () => ({ dataset: {} }), addEventListener() {},
  };
  vm.runInNewContext(analytics, { window, document, URL });
  return window;
}

function session() {
  const values = new Map();
  return { values, getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
}

test('文章進站後只在表單送出內容附上首次進站路徑與來源，GA 與原欄位不變', async () => {
  const storage = session();
  const article = visit('/articles/token-economy-ai-pricing/?utm_source=news&utm_medium=email&utm_campaign=冬季&name=QA&email=qa@example.com#faq',
    storage, 'https://www.google.com/search?q=QA');
  const page = visit('/contact/?utm_source=other', storage, article.location.href, 'granted');
  assert.deepEqual([...storage.values.values()].map(value => JSON.parse(value)), [{
    pathname: '/articles/token-economy-ai-pricing/', referrer: 'www.google.com',
    utm_source: 'news', utm_medium: 'email', utm_campaign: '冬季',
  }]);
  const h = harness(receipt, page);
  for (let attempt = 1; attempt <= 2; attempt++) {
    await h.submit();
    const { body, url } = h.post();
    assert.equal(url, h.form.dataset.appsScriptEndpoint);
    assert.deepEqual([...body.keys()], ['送單識別碼', '姓名', '名單來源', 'blake_response']);
    assert.equal(body.get('名單來源'), 'BLAKE 官網聯絡頁｜進站 /articles/token-economy-ai-pricing/｜news/email');
    assert.equal(h.leadSource.value, 'BLAKE 官網聯絡頁');
    const leads = page.dataLayer.filter(item => item.event === 'generate_lead');
    assert.equal(leads.length, attempt);
    assert.equal(leads.at(-1).lead_source, 'BLAKE 官網聯絡頁');
  }
});

test('直接開聯絡頁或由同站進入顯示 direct，外站只留網域，來源可單獨使用', async () => {
  for (const [query, referrer, expected] of [
    ['', '', 'direct'],
    ['', 'https://blake.mba/insights/', 'direct'],
    ['?utm_medium=post', 'https://example.org/path?name=QA', 'example.org'],
    ['?utm_source=threads', 'https://example.org/', 'threads'],
  ]) {
    const h = harness(receipt, visit('/contact/' + query, session(), referrer));
    await h.submit();
    assert.equal(h.post().body.get('名單來源'), 'BLAKE 官網聯絡頁｜進站 /contact/｜' + expected);
  }
});

test('denied 不讀寫進站資訊，名單來源維持原值', async () => {
  const storage = session();
  visit('/articles/token-economy-ai-pricing/', storage);
  let accesses = 0;
  const page = visit('/contact/', {
    getItem(key) { accesses++; return storage.getItem(key); },
    setItem() { accesses++; },
  }, '', 'denied');
  const h = harness(receipt, page);
  await h.submit();
  assert.equal(accesses, 0);
  assert.equal(h.post().body.get('名單來源'), 'BLAKE 官網聯絡頁');
  assert.ok(!page.dataLayer.some(item => item.event === 'generate_lead'));
});

test('拒絕分析或儲存空間不可用時仍能收到成功回執', async () => {
  const revoked = visit('/contact/?utm_source=news', session());
  revoked.localStorage.getItem = () => 'denied';
  const blocked = visit('/contact/', { getItem() { throw new Error('blocked'); } });
  for (const page of [revoked, blocked]) {
    const h = harness(receipt, page);
    await h.submit();
    assert.equal(h.status.state, 'is-success');
    assert.equal(h.post().body.get('名單來源'), 'BLAKE 官網聯絡頁');
  }
  assert.ok(!revoked.dataLayer.some(item => item.event === 'generate_lead'));
});
