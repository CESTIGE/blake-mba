// Sets <lastmod> for every sitemap.xml entry to the date of the last commit
// that changed the page's file. Run before committing: npm run sitemap:lastmod
// (commit page changes first, then run this and commit the sitemap).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sitemapPath = path.join(root, 'sitemap.xml');
const origin = 'https://blake.mba/';

const lastChanged = (file) => execFileSync('git', ['log', '-1', '--format=%cs', '--', file], { cwd: root, encoding: 'utf8' }).trim();

const locs = [...fs.readFileSync(sitemapPath, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
const entries = locs.map((loc) => {
  if (!loc.startsWith(origin) || !loc.endsWith('/')) throw new Error(`Unexpected sitemap URL: ${loc}`);
  const file = `${loc.slice(origin.length)}index.html`;
  const date = lastChanged(file);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`No commit date found for ${file}`);
  return `  <url><loc>${loc}</loc><lastmod>${date}</lastmod></url>`;
});

fs.writeFileSync(sitemapPath, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>\n`);
console.log(`sitemap.xml: ${entries.length} URLs with lastmod.`);
