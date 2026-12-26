const escapeHtml = (value) => String(value)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;');

export const publishedArticles = (articles) => articles
  .filter((article) => article.status === 'published')
  .sort((a, b) => b.date.localeCompare(a.date));

export const formatDate = (value) => value.replaceAll('-', '.');

export const articleCard = (article, index) => `
  <article class="article-card" data-category="${escapeHtml(article.category)}">
    <a class="article-image" href="${escapeHtml(article.url)}" aria-label="閱讀：${escapeHtml(article.title)}">
      <img src="${escapeHtml(article.thumb || article.image)}" alt="${escapeHtml(article.alt)}" width="640" height="360" loading="lazy" decoding="async">
      <span>${String(index + 1).padStart(2, '0')}</span>
    </a>
    <div class="article-copy">
      <p><span>${escapeHtml(article.category)}</span><time datetime="${escapeHtml(article.date)}">${escapeHtml(formatDate(article.date))}</time><small>${escapeHtml(article.readingTime)}</small></p>
      <h3><a href="${escapeHtml(article.url)}">${escapeHtml(article.title)}</a></h3>
      <p>${escapeHtml(article.excerpt)}</p>
      <a class="read-link" href="${escapeHtml(article.url)}">閱讀完整文章 ↗</a>
    </div>
  </article>`;
