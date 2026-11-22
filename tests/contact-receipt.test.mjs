import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../assets/site.js', import.meta.url), 'utf8');
const initialize = source.slice(source.indexOf('function initializeContactForm('), source.indexOf('contactForms.forEach(initializeContactForm)'));
function harness(reply) {
  const handlers = {};
  const status = { classList: { add(value) { status.state = value; } }, setAttribute() {} };
  const request = { value: '' };
  const form = {
    dataset: { appsScriptEndpoint: 'https://script.google.com/macros/s/test/exec' },
    resetCount: 0,
    querySelector(selector) {
      return ({ '[data-form-status]': status, '[data-request-id]': request,
        '[data-contact-frame]': { name: 'frame' } })[selector] || null;
    },
    addEventListener(name, handler) { handlers[name] = handler; },
    setAttribute() {}, removeAttribute() {}, reset() { this.resetCount++; },
  };
  let requests = 0;
  const context = vm.createContext({
    crypto: { randomUUID: () => 'qa-request-1' }, URLSearchParams, AbortController,
    FormData: class { constructor() { return new Map([['送單識別碼', request.value], ['姓名', 'QA']]); } },
    HTMLFormElement: { prototype: { submit() {} } },
    window: { addEventListener() {}, setTimeout: () => 1, clearTimeout() {} },
    fetch: async (url, options) => {
      requests++;
      assert.equal(options.body.get('blake_response'), 'json');
      assert.equal(options.body.get('送單識別碼'), 'qa-request-1');
      if (reply instanceof Error) throw reply;
      return { ok: true, json: async () => reply };
    },
  });
  vm.runInContext(initialize, context);
  context.initializeContactForm(form);
  return { form, status, submit: () => handlers.submit({ preventDefault() {} }), requests: () => requests };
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
