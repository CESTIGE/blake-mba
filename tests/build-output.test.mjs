import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { BUILD_EXCLUSIONS, excludedPaths } from "../scripts/build-static-site.mjs";
import { projectRoot } from "./helpers/site-files.mjs";

test("the build excludes internal sources and keeps the ChatGPT redirect only", () => {
  for (const file of [
    "config", "scripts", "tests", "docs", "tools/page-status",
    "apps-script", "workers", "package.json", "ga4-gtm-setup-guide.md", ".gitignore",
  ]) {
    assert.ok(BUILD_EXCLUSIONS.includes(file), file);
  }
  const excluded = excludedPaths(projectRoot);
  const chatgpt = readdirSync(join(projectRoot, "tools/chatgpt"));
  assert.deepEqual(chatgpt.filter(name => !excluded.includes("tools/chatgpt/" + name)), ["index.html"]);
});

test("public files and the ChatGPT runtime survive build exclusions", () => {
  const excluded = excludedPaths(projectRoot);
  for (const file of [
    ".nojekyll", "_headers", "_redirects", "llms.txt", "robots.txt", "sitemap.xml", "content/articles.json",
    "tools/chatgpt/index.html", "chatgpt/index.html", "assets/favicon.png",
  ]) {
    assert.ok(!excluded.some(path => file === path || file.startsWith(path + "/")), file);
  }
});
