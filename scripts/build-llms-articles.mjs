// Rewrites the "## 文章列表" section at the end of llms.txt from content/articles.json.
// Run after adding or editing an article: npm run build:llms
import fs from 'node:fs';
import { publishedArticles } from '../assets/insights-archive.js';

const heading = '## 文章列表';
const articles = publishedArticles(JSON.parse(fs.readFileSync('content/articles.json', 'utf8')));
const source = fs.readFileSync('llms.txt', 'utf8');
const head = (source.includes(heading) ? source.slice(0, source.indexOf(heading)) : source).trimEnd();
const lines = articles.map((article) =>
  `* [${article.title}](https://blake.mba${article.url}) (${article.date}，${article.category})\n  ${article.excerpt}`);
fs.writeFileSync('llms.txt', `${head}\n\n${heading}\n作者皆為 Blake Huang（黃大成）。RSS：https://blake.mba/feed.xml\n${lines.join('\n')}\n`);
console.log(`llms.txt: ${articles.length} articles listed.`);
