import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../assets/site.js', import.meta.url), 'utf8');
const navigation = source.slice(
  source.indexOf('if (navToggle && nav)'),
  source.indexOf('const currentPage'),
);

function harness() {
  const classes = new Set();
  const attributes = new Map([['aria-expanded', 'false']]);
  const handlers = {};
  const link = {};
  const outside = {};
  const document = {
    activeElement: outside,
    body: {
      classList: {
        contains: name => classes.has(name),
        remove: name => classes.delete(name),
        toggle(name) {
          if (classes.has(name)) {
            classes.delete(name);
            return false;
          }
          classes.add(name);
          return true;
        },
      },
    },
    addEventListener(name, handler) { handlers[name] = handler; },
  };
  const navToggle = {
    addEventListener(name, handler) { handlers.toggle = handler; },
    setAttribute(name, value) { attributes.set(name, value); },
    focus() { document.activeElement = navToggle; },
  };
  const nav = {
    contains: element => element === link || element === nav,
    addEventListener(name, handler) { handlers.link = handler; },
  };
  vm.runInNewContext(navigation, { navToggle, nav, document });
  return {
    document, navToggle, link, outside,
    open() { handlers.toggle(); },
    key(key) { handlers.keydown?.({ key }); },
    followLink() { handlers.link({ target: { closest: () => link } }); },
    isOpen: () => classes.has('nav-open'),
    expanded: () => attributes.get('aria-expanded'),
  };
}

test('Escape closes an expanded navigation and retains toggle focus', () => {
  const h = harness();
  h.open();
  h.navToggle.focus();
  h.key('Escape');
  assert.equal(h.isOpen(), false);
  assert.equal(h.expanded(), 'false');
  assert.equal(h.document.activeElement, h.navToggle);
});

test('Escape returns focus from a navigation link to the toggle', () => {
  const h = harness();
  h.open();
  h.document.activeElement = h.link;
  h.key('Escape');
  assert.equal(h.isOpen(), false);
  assert.equal(h.expanded(), 'false');
  assert.equal(h.document.activeElement, h.navToggle);
});

test('Escape preserves focus outside the navigation', () => {
  const h = harness();
  h.open();
  h.key('Escape');
  assert.equal(h.isOpen(), false);
  assert.equal(h.document.activeElement, h.outside);
  h.key('Escape');
  assert.equal(h.document.activeElement, h.outside);
});

test('other keys preserve the expanded navigation', () => {
  const h = harness();
  h.open();
  h.key('ArrowDown');
  assert.equal(h.isOpen(), true);
  assert.equal(h.expanded(), 'true');
});

test('following a link continues to close navigation', () => {
  const h = harness();
  h.open();
  h.followLink();
  assert.equal(h.isOpen(), false);
  assert.equal(h.expanded(), 'false');
});
