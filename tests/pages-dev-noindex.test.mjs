import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const headers = readFileSync(new URL("../_headers", import.meta.url), "utf8");
const lines = headers.split(/\r?\n/);

test("project and deployment Pages URLs send X-Robots-Tag: noindex", () => {
  for (const rule of ["https://:project.pages.dev/*", "https://:version.:project.pages.dev/*"]) {
    const index = lines.indexOf(rule);
    assert.notEqual(index, -1, `Missing rule: ${rule}`);
    assert.equal(lines[index + 1]?.trim(), "X-Robots-Tag: noindex", rule);
  }
});

test("all header rules are scoped to HTTPS Pages URLs", () => {
  const rules = lines.filter(line => /^[^\s#]/.test(line));
  for (const rule of rules) {
    assert.match(rule, /^https:\/\/[a-z\d.*:-]+\.pages\.dev(?:\/|$)/i);
  }
  assert.ok(!headers.includes("blake.mba"));
});
