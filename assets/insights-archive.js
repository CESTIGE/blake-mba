const escapeHtml = (value) => String(value)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;');

const segmenter = typeof globalThis.Intl?.Segmenter === 'function'
  ? new Intl.Segmenter('zh-Hant', { granularity: 'word' })
  : null;

// ICU may separate a unit, hyphenated name or HTML reference into several
// segments. Keep the original spelling (including spaces) for these tokens.
const reference = /&(?:#\d+|#x[\da-f]+|[a-z]\w*);/;
const quantity = /(?:[\d０-９]+(?:[.,][\d０-９]+)*|[一二三四五六七八九十百]+)\s*(?:小時|分鐘|分(?!之)|萬元|秒鐘|個月|件事|堂課|[招天秒名人個台項步堂場次週年月日頁件套種張份本家倍萬元歲%％])/;
const english = /[a-z][a-z\d]*(?:[.\-_'’][a-z\d]+)*/;
// Terms ICU splits inconsistently in the article and course titles.
const terms = /Claude Code|i狂人|賈伯斯|正職|員工|職涯|職缺|第一性|下一篇|客服|內訓|客製化|點餐|之父|的是|機器人|高暴露|高風險|吃到飽|逐題|提示詞|客群|桌位|購物車|斷網|這堂課|這門課|告訴我|你最想|課上完|是不是|三到五年|第一輪|待確認|接不上|選、用、育、留/;
const atomic = new RegExp([reference, terms, quantity, english].map(re => re.source).join('|'), 'giu');
const opening = /^[「『《（【〈〔“‘(\[]$/u;
const suffix = /^(?:[的了著過者力化量庫權單牆表級式]|的是)$/u;
const prefix = /^[是在把和與也不很一或能可再但從先讓要將被最更就還]$/u;
const single = /^\p{Script=Han}$/u;

function* tokens(text) {
  let start = 0;
  for (const match of text.matchAll(atomic)) {
    yield* segmenter.segment(text.slice(start, match.index));
    const segment = match[0];
    yield { segment, isWordLike: !segment.startsWith('&') };
    start = match.index + segment.length;
  }
  yield* segmenter.segment(text.slice(start));
}

// Accept escaped text nodes only. Never decode entities into executable markup.
export function breakHeadingText(text) {
  if (!segmenter || !text.trim() || text.includes('<wbr>')) return text;
  const words = [];
  let lead = '';
  let quoted = false;
  for (const { segment, isWordLike } of tokens(text)) {
    const last = words.at(-1);
    if (!isWordLike) {
      const quote = segment === '&quot;' || segment === '"';
      if (quote) quoted = !quoted;
      if (opening.test(segment) || (quote && quoted) || lead || !last) {
        lead += segment;
      } else {
        last.text += segment;
        if (!/^\s+$/.test(segment)) last.closed = true;
        if (/^(?:&nbsp;|&#160;|&#xa0;|\u00a0)$/i.test(segment)) last.noBreak = true;
      }
    } else if (last?.noBreak || (last && !last.closed && !lead && suffix.test(segment))) {
      last.text += lead + segment;
      last.word += segment;
      last.closed = last.noBreak = false;
      lead = '';
    } else {
      words.push({ word: segment, text: lead + segment });
      lead = '';
    }
  }

  // Prefer attaching modifiers to the following word and sentence-final
  // single characters to the preceding one. Never merge across punctuation.
  const groups = [];
  for (let i = 0; i < words.length; i++) {
    const current = words[i];
    const next = words[i + 1];
    const prev = groups.at(-1);
    const label = i === 0 && /^(?:\p{Script=Han}：|\d+\.)\s*$/u.test(current.text);
    if (prev && !prev.closed && single.test(current.word)
        && (current.closed || !next || (!prefix.test(current.word) && prefix.test(next.word)))) {
      prev.text += current.text;
      prev.closed = current.closed;
    } else if (next && (label || (!current.closed && single.test(current.word)))) {
      next.text = current.text + next.text;
      if (!prefix.test(current.word) || !prefix.test(next.word)) next.word = current.word + next.word;
    } else {
      groups.push(current);
    }
  }
  return groups.map(group => group.text).join('<wbr>') + lead;
}

export const titleHtml = (title) => breakHeadingText(escapeHtml(title));

export const publishedArticles = (articles) => articles
  .filter((article) => article.status === 'published')
  .sort((a, b) => b.date.localeCompare(a.date));

export const formatDate = (value) => value.replaceAll('-', '.');

const imageSize = ({ imageWidth, imageHeight }) => imageWidth && imageHeight
  ? ` width="${escapeHtml(imageWidth)}" height="${escapeHtml(imageHeight)}"`
  : '';

export const articleCard = (article, index) => `
  <article class="article-card" data-category="${escapeHtml(article.category)}">
    <a class="article-image" href="${escapeHtml(article.url)}" aria-label="閱讀：${escapeHtml(article.title)}">
      <img src="${escapeHtml(article.image)}"${imageSize(article)} alt="${escapeHtml(article.alt)}" loading="lazy">
      <span>${String(index + 1).padStart(2, '0')}</span>
    </a>
    <div class="article-copy">
      <p><span>${escapeHtml(article.category)}</span><time datetime="${escapeHtml(article.date)}">${escapeHtml(formatDate(article.date))}</time><small>${escapeHtml(article.readingTime)}</small></p>
      <h3><a href="${escapeHtml(article.url)}">${titleHtml(article.title)}</a></h3>
      <p>${escapeHtml(article.excerpt)}</p>
      <a class="read-link" href="${escapeHtml(article.url)}">閱讀完整文章 ↗</a>
    </div>
  </article>`;
