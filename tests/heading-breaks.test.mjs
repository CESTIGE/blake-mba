import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { articleCard, breakHeadingText, publishedArticles, titleHtml } from '../assets/insights-archive.js';
import { preparePages } from '../scripts/build-static-site.mjs';
import { wrapHeadings } from '../scripts/heading-breaks.mjs';
import { paused, routeFor } from '../scripts/page-publication.mjs';
import { htmlFiles, projectRoot, read } from './helpers/site-files.mjs';

const strip = html => html.replaceAll('<wbr>', '');
const headings = html => html.match(/<h([123])\b[^>]*>[\s\S]*?<\/h\1>/gi) ?? [];

test('Chinese words, particles and punctuation keep their neighbours', () => {
  for (const expected of [
    '先用｜四種｜訊號，｜看懂｜自己',
    '為什麼｜老闆｜三秒｜做的｜決定，｜比你｜分析｜三天｜還準？',
    '只想｜拿到｜標準｜答案，｜或保證｜複製｜別人的｜結果',
    '看懂｜「標準｜答案」，｜重新｜決定。',
    '看懂｜『標準｜答案』｜（完整｜版本）｜與《工作｜方法》。',
    '企業的｜策略｜和產品',
    '學習了｜工作｜方法',
    '4 招、｜12 招、｜90 天、｜60 秒',
    '4招、｜12招、｜90天、｜60秒',
    '400 台｜機器人',
    '其他 ｜399 台｜有沒有｜必要',
    'Claude Code ｜與 GPT-4.1',
    '處理｜三分之二｜客服｜對話，',
  ]) {
    const text = expected.replaceAll('｜', '');
    const output = breakHeadingText(text);
    assert.equal(output, expected.replaceAll('｜', '<wbr>'), text);
    assert.equal(breakHeadingText(output), output);
  }
});

test('HTML references remain intact and article titles are escaped before wrapping', () => {
  const source = '方法 &amp; 測試 &#123; &#x1F4A1; 12&nbsp;招';
  const output = breakHeadingText(source);
  assert.equal(strip(output), source);
  for (const ref of ['&amp;', '&#123;', '&#x1F4A1;', '12&nbsp;招']) assert.ok(output.includes(ref));
  const title = '工作方法 <img src=x onerror="bad()"> & 企業';
  const safe = titleHtml(title);
  assert.equal(strip(safe), '工作方法 &lt;img src=x onerror=&quot;bad()&quot;&gt; &amp; 企業');
  assert.match(safe, /<wbr>/);
  const card = articleCard({ ...JSON.parse(read('content/articles.json'))[0], title }, 0);
  assert.ok(card.includes('>' + safe + '</a></h3>'));
  assert.ok(card.includes('aria-label="閱讀：' + strip(safe) + '"'));
});

test('browsers without Intl.Segmenter still get safe unsegmented titles', async t => {
  t.mock.property(Intl, 'Segmenter', undefined);
  const fallback = await import('../assets/insights-archive.js?no-segmenter');
  assert.equal(fallback.titleHtml('工作方法 <b> & "答案"'), '工作方法 &lt;b&gt; &amp; &quot;答案&quot;');
});

test('only heading text changes, preserving attributes, spans, br and opaque content', () => {
  const outside = `<!-- <h1>工作方法</h1> --><p title="<h2>工作方法</h2>">工作方法</p>
    <script>let value = "<h3>工作方法</h3>"</script><style>h1:after{content:"<h1>工作方法</h1>"}</style>
    <svg><svg><title>工作方法</title></svg><foreignObject><h2>工作方法</h2></foreignObject></svg>
    <h4>工作方法</h4>`;
  const inside = '<span data-label="工作方法 > 產出"><span>工作方法</span></span><br />工作方法';
  const opaque = '<svg><text>工作方法</text></svg><script>工作方法</script><style>工作方法</style>';
  const html = outside + '<h1 title="工作方法">' + inside + opaque + '</h1><H2>工作方法</H2><h3>工作方法</h3>';
  const output = wrapHeadings(html);
  assert.equal(output, outside + '<h1 title="工作方法">' + inside.replaceAll('>工作方法', '>工作<wbr>方法')
    + opaque + '</h1><H2>工作<wbr>方法</H2><h3>工作<wbr>方法</h3>');
  assert.equal(wrapHeadings(output), output);
});

test('inline formatting can cross a word or precede its punctuation', () => {
  const html = '<h1>先用四種訊<span>號，看懂自己</span></h1><h2>標準<span>答案</span>，重新決定。</h2>';
  const output = wrapHeadings(html);
  assert.equal(output, '<h1>先用<wbr>四種<wbr>訊<span>號，<wbr>看懂<wbr>自己</span></h1>'
    + '<h2>標準<wbr><span>答案</span>，<wbr>重新<wbr>決定。</h2>');
  assert.equal(wrapHeadings(output), output);
});

test('HTML discovery ignores built pages, Git data and dependencies at every depth', t => {
  const root = mkdtempSync(join(tmpdir(), 'heading-discovery-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const folder of ['', 'articles']) {
    for (const child of ['', '_site', '.git', 'node_modules']) {
      const dir = join(root, folder, child);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, 'index.html'), '<h1>工作方法</h1>');
    }
  }
  assert.deepEqual(htmlFiles(root), [
    relative(projectRoot, join(root, 'articles/index.html')),
    relative(projectRoot, join(root, 'index.html')),
  ]);
});

test('built headings match source byte for byte except wbr, including archive cards', t => {
  const root = mkdtempSync(join(tmpdir(), 'heading-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const files = htmlFiles();
  for (const file of [...files, 'content/articles.json', 'sitemap.xml', 'config/page-publication.json']) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), read(file));
  }
  preparePages(root, files, 'https://script.google.com/macros/s/local-test/exec', 'local-test');
  const { pages } = JSON.parse(read('config/page-publication.json'));
  const articles = publishedArticles(JSON.parse(read('content/articles.json')));
  const cardHeadings = articles.map(a => `<h3><a href="${a.url}">${a.title}</a></h3>`);
  for (const file of files) {
    const html = readFileSync(join(root, file), 'utf8');
    const route = routeFor(file);
    if (pages[route] === false) {
      assert.equal(html, paused, file);
      continue;
    }
    let source = read(file);
    if (route === '/insights/') {
      source = source.replace('<!-- insights-article-cards -->', cardHeadings.join(''));
      assert.ok(html.includes(articles.map(articleCard).join('')));
      assert.ok(html.includes('<h2 data-featured-title>' + titleHtml(articles[0].title) + '</h2>'));
    }
    const original = headings(source);
    const built = headings(html);
    assert.deepEqual(built.map(strip), original.map(strip), file);
    original.forEach((heading, index) => {
      if (heading.includes('<wbr>')) assert.equal(built[index], heading, file);
    });
    if (route === '/') {
      assert.doesNotMatch(html, /<wbr>/);
      continue;
    }
    assert.equal(wrapHeadings(html), html, file + ' idempotence');
    if (!headings(html).length) continue;
    const styles = [...html.matchAll(/href="([^"]+\.css)\?v=[^"]+"/g)]
      .map(([, href]) => read(new URL(href, 'https://blake.mba/' + file).pathname.slice(1)));
    const css = styles.join('\n') + (html.match(/<style>[^]*?<\/style>/g) ?? []).join('\n');
    assert.match(css, /h1, h2, h3\s*\{\s*text-wrap: balance;\s*word-break: keep-all;\s*overflow-wrap: anywhere;\s*line-break: strict;/, file);
    for (const heading of headings(html)) {
      const text = heading.replace(/<br\s*\/?>/gi, '<wbr>').replace(/<(?!wbr>)[^>]*>/g, '');
      for (const part of text.split('<wbr>')) {
        assert.doesNotMatch(part.trim(), /^[，。、：！？；」』》）]/, file + ' ' + heading);
        assert.doesNotMatch(part.trim(), /[「『《（]$/, file + ' ' + heading);
        assert.doesNotMatch(part.trim(), /^\p{Script=Han}[，。、：！？；」』》）]*$/u, file + ' ' + heading);
      }
    }
  }
});
