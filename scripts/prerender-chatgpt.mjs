// Snapshots the rendered /chatgpt/ page into chatgpt/index.html so crawlers
// that do not run JavaScript can read it. The app replaces the snapshot on load.
// Re-run after replacing the bundle in chatgpt/assets:
//   CHROME_BIN=/path/to/chrome npm run prerender:chatgpt
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pagePath = path.join(root, 'chatgpt/index.html');
const chrome = process.env.CHROME_BIN || 'google-chrome';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml' };
const open = '<div id="root">';
const close = '</div><noscript>';

const emptyShell = (html) => {
  const start = html.indexOf(open);
  const end = html.lastIndexOf(close);
  if (start < 0 || end < start) throw new Error('chatgpt/index.html: #root container was not found.');
  return { before: html.slice(0, start + open.length), inner: html.slice(start + open.length, end), after: html.slice(end) };
};

const source = emptyShell(fs.readFileSync(pagePath, 'utf8'));
const server = http.createServer((request, response) => {
  let file = path.join(root, decodeURIComponent(new URL(request.url, 'http://localhost').pathname));
  if (!file.startsWith(root)) { response.writeHead(403).end(); return; }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!fs.existsSync(file)) { response.writeHead(404).end(); return; }
  // Serve the page without an earlier snapshot so the app renders from scratch.
  const body = file === pagePath ? source.before + source.after : fs.readFileSync(file);
  response.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' }).end(body);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

try {
  const dom = await new Promise((resolve, reject) => {
    execFile(chrome, ['--headless=new', '--no-sandbox', '--disable-gpu', '--virtual-time-budget=8000', '--dump-dom', `http://127.0.0.1:${server.address().port}/chatgpt/`], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 60000 }, (error, stdout) => (error ? reject(error) : resolve(stdout)));
  });
  const snapshot = emptyShell(dom).inner
    // The video player is added by the app; a static copy would load it twice.
    .replace(/<iframe\b[\s\S]*?<\/iframe>/g, '');
  if (!/<h1[\s>]/.test(snapshot) || !snapshot.includes('<article')) throw new Error('Rendered page looks empty; snapshot not written.');
  fs.writeFileSync(pagePath, source.before + snapshot + source.after);
  console.log(`chatgpt/index.html: wrote ${snapshot.length} characters of prerendered content.`);
} finally {
  server.close();
}
