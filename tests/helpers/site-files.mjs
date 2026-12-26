import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

export const projectRoot = join(dirname(fileURLToPath(import.meta.url)), "../..");

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function read(relativePath) {
  return readFileSync(join(projectRoot, relativePath), "utf8");
}

export function htmlFiles(directory = projectRoot) {
  return siteFiles(".html", directory);
}

export function siteFiles(extension, directory = projectRoot) {
  const results = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if ([".git", "node_modules", "_site"].includes(entry.name)) continue;
    const absolute = join(directory, entry.name);
    if (entry.isDirectory()) results.push(...siteFiles(extension, absolute));
    if (entry.isFile() && entry.name.endsWith(extension)) {
      results.push(relative(projectRoot, absolute));
    }
  }
  return results.sort();
}

export function tagWithAttribute(source, tagName, attributeName) {
  const expression = new RegExp(
    `<${escapeRegExp(tagName)}\\b(?=[^>]*\\s+${escapeRegExp(attributeName)}(?:\\s|=|>))[^>]*>`,
    "i",
  );
  return source.match(expression)?.[0] ?? "";
}

export function attribute(tag, name) {
  const match = tag.match(
    new RegExp(`(?:^|\\s)${escapeRegExp(name)}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"),
  );
  return match ? match[1] ?? match[2] ?? match[3] : null;
}
