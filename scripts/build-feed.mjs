// Writes feed.xml (RSS 2.0) from the published articles in content/articles.json.
// Run after adding or editing an article: npm run build:feed
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { publishedArticles } from '../assets/insights-archive.js';

const origin = 'https://blake.mba';
const escapeXml = (value) => String(value)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;');
// Articles carry a date only; publish them at 09:00 Taipei time.
const rfc822 = (date) => new Date(`${date}T09:00:00+08:00`).toUTCString().replace('GMT', '+0000');

export const buildFeed = (articles) => {
  const items = publishedArticles(articles);
  const body = items.map((article) => `    <item>
      <title>${escapeXml(article.title)}</title>
      <link>${origin}${escapeXml(article.url)}</link>
      <guid isPermaLink="true">${origin}${escapeXml(article.url)}</guid>
      <pubDate>${rfc822(article.date)}</pubDate>
      <dc:creator>Blake Huang</dc:creator>
${[...new Set([article.category, ...(article.topics || [])])].map((topic) => `      <category>${escapeXml(topic)}</category>`).join('\n')}
      <description>${escapeXml(article.excerpt)}</description>
    </item>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>Blake 跟你說｜AI、職涯、創業與團隊實戰文章</title>
    <link>${origin}/insights/</link>
    <atom:link href="${origin}/feed.xml" rel="self" type="application/rss+xml"/>
    <description>Blake Huang（黃大成）的實戰觀點：AI 應用、企業數位轉型、業務團隊管理與創業故事。</description>
    <language>zh-Hant</language>
${items.length ? `    <lastBuildDate>${rfc822(items[0].date)}</lastBuildDate>\n` : ''}${body}
  </channel>
</rss>
`;
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const articles = JSON.parse(fs.readFileSync(path.join(root, 'content/articles.json'), 'utf8'));
  fs.writeFileSync(path.join(root, 'feed.xml'), buildFeed(articles));
  console.log('feed.xml written.');
}
