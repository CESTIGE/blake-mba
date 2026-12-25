import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { htmlFiles, projectRoot, read } from "./helpers/site-files.mjs";

const rules = read("_redirects")
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter((line) => line && !line.startsWith("#"))
  .map((line) => line.split(/\s+/));

function redirectFor(path) {
  for (const [pattern, destination, status] of rules) {
    const [prefix, suffix] = pattern.split("*");
    if (suffix === undefined) {
      if (path === pattern) return { destination, status };
      continue;
    }
    if (!path.startsWith(prefix) || !path.endsWith(suffix) || path.length < prefix.length + suffix.length) continue;
    const splat = path.slice(prefix.length, path.length - suffix.length);
    return { destination: destination.replace(":splat", () => splat), status };
  }
  return null;
}

test("retired TMarsBase URLs permanently redirect to their new destinations", () => {
  const home = "https://tmarsbase.tw/";
  const blake = home + "instructors/blake/";
  const pages = [
    "",
    "en/",
    "solutions/",
    "instructors/",
    "instructors/blake/",
    "instructors/chen-chih-hsin/",
    "instructors/isaac-chen/",
    "instructors/sophia-lai/",
  ];
  const concepts = [
    "",
    "01-mission-control/",
    "02-cinema-noir/",
    "03-holographic/",
    "04-neo-brutal/",
    "05-luxury-editorial/",
    "06-swiss-grid/",
    "07-data-observatory/",
    "08-retro-future/",
    "09-magazine-collage/",
    "10-kinetic-stage/",
    "11-mars-base-command/",
  ];

  function check(path, destination) {
    assert.deepEqual(redirectFor(path), { destination, status: "301" }, path);
  }

  check("/tmarsbase", home);
  check("/tmarsbase/blake-huang.vcf", blake);
  check("/tmarsbase-concepts", blake);
  for (const prefix of ["", "/sites/tmarsbase/dist"]) {
    for (const page of pages) check(prefix + "/tmarsbase/" + page, home + page);
    for (const concept of concepts) check(prefix + "/tmarsbase-concepts/" + concept, blake);
  }
  for (const suffix of ["", "/", "/dist/", "/README.md", "/.openai/hosting.json"]) {
    check("/sites/tmarsbase" + suffix, home);
  }
});

test("survey redirects are preserved and unrelated paths stay on blake.mba", () => {
  for (const path of ["/course-survey", "/course-survey/"]) {
    assert.deepEqual(redirectFor(path), { destination: "/survey/", status: "301" }, path);
  }
  for (const path of ["/", "/metabiz/", "/seedream/", "/courses/", "/assets/who-is-blake/tmarsbase-logo.png"]) {
    assert.equal(redirectFor(path), null, path);
  }
});

function removedAsset(name) {
  return name.startsWith("tmarsbase-") || ["mars.css", "mars-scene.js", "mars-ui.js", "mars-ui-en.js"].includes(name);
}

test("retired TMarsBase directories and assets are absent", () => {
  for (const path of ["tmarsbase", "tmarsbase-concepts", "sites/tmarsbase", "sites"]) {
    assert.equal(existsSync(join(projectRoot, path)), false, path);
  }
  assert.deepEqual(readdirSync(join(projectRoot, "assets")).filter(removedAsset), []);
});

function* urlReferences(source) {
  // Quoted paths in HTML, CSS and JavaScript, including inline styles and scripts.
  for (const [, , value] of source.matchAll(/(["'`])\s*([^"'`<>\s]+)(?=\s*\1)/g)) yield value;
  for (const [, value] of source.matchAll(/(?:\b(?:src|href|action|poster|srcset)\s*=|url\()\s*([^"')>\s]+)/gi)) yield value;
  for (const [, list] of source.matchAll(/\bsrcset\s*=\s*["']([^"']+)["']/gi)) {
    for (const item of list.split(",")) yield item.trim().split(/\s+/)[0];
  }
}

test("HTML, styles and scripts do not reference retired local pages or assets", () => {
  const assets = readdirSync(join(projectRoot, "assets"), { recursive: true })
    .filter((path) => !path.startsWith("vendor/") && /\.(css|js)$/i.test(path))
    .map((path) => "assets/" + path);
  const retiredPage = /^\/(?:tmarsbase(?:-concepts)?|sites\/tmarsbase)(?:\/|$)/;
  const references = [];
  for (const file of [...htmlFiles(), ...assets]) {
    const source = read(file).replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, "");
    for (const value of urlReferences(source)) {
      if (!/tmarsbase|mars[.-]/i.test(value)) continue;
      const url = new URL(value, "https://blake.mba/" + file);
      if (url.hostname.replace(/^www\./, "") !== "blake.mba") continue;
      const path = decodeURIComponent(url.pathname);
      if (retiredPage.test(path) || (path.startsWith("/assets/") && removedAsset(path.slice("/assets/".length)))) {
        references.push(file + " → " + value);
      }
    }
  }
  assert.deepEqual(references, []);
});
