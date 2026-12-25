import { articleCard, formatDate, publishedArticles } from './insights-archive.js';

const taxonomy = ['AI 職涯定位', '選擇重於努力', 'OGSM 人生策略', 'AI 工作流', '創業實戰'];
const state = { articles: [], filter: 'all', year: 'all', sort: 'newest' };

function renderArticles() {
  const grid = document.querySelector('[data-article-grid]');
  const empty = document.querySelector('[data-empty]');
  const visible = state.articles
    .filter((article) => state.filter === 'all' || (article.topics || [article.category]).includes(state.filter))
    .filter((article) => state.year === 'all' || article.date.startsWith(state.year))
    .sort((a, b) => state.sort === 'newest' ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date));
  grid.innerHTML = visible.map(articleCard).join('');
  empty.hidden = visible.length > 0;
}
// A history traversal can rebuild the page while Chrome restores the form values.
function saveArchiveControls() {
  const { filter, year, sort } = state;
  history.replaceState({ ...history.state, insightsArchive: { filter, year, sort } }, '');
}

function renderFilters() {
  const filters = document.querySelector('[data-filters]');
  filters.insertAdjacentHTML('beforeend', taxonomy.map((category) => {
    const count = state.articles.filter((article) => (article.topics || [article.category]).includes(category)).length;
    return `<button type="button" data-filter="${category}" aria-pressed="false">${category}<small>${count}</small></button>`;
  }
  ).join(''));
  filters.querySelectorAll('button[data-filter]').forEach((button) => {
    const active = button.dataset.filter === state.filter;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  filters.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-filter]');
    if (!button) return;
    state.filter = button.dataset.filter;
    saveArchiveControls();
    filters.querySelectorAll('button').forEach((item) => {
      const active = item === button;
      item.classList.toggle('active', active);
      item.setAttribute('aria-pressed', String(active));
    });
    renderArticles();
  });
}

function renderArchiveControls() {
  const yearSelect = document.querySelector('[data-year-filter]');
  const sortSelect = document.querySelector('[data-sort]');
  const years = [...new Set(state.articles.map((article) => article.date.slice(0, 4)))].sort().reverse();
  yearSelect.insertAdjacentHTML('beforeend', years.map((year) => `<option value="${year}">${year} 年</option>`).join(''));
  yearSelect.value = state.year;
  sortSelect.value = state.sort;
  yearSelect.addEventListener('change', () => {
    state.year = yearSelect.value;
    saveArchiveControls();
    renderArticles();
  });
  sortSelect.addEventListener('change', () => {
    state.sort = sortSelect.value;
    saveArchiveControls();
    renderArticles();
  });
}

function renderFeatured() {
  const article = state.articles.find((item) => item.featured) || state.articles[0];
  if (!article) return;
  const image = document.querySelector('[data-featured-image]');
  if (article.thumb && article.imageLarge) {
    image.srcset = `${article.thumb} 640w, ${article.imageLarge} 1280w`;
    image.src = article.imageLarge;
  } else {
    image.removeAttribute('srcset');
    image.src = article.image;
  }
  image.alt = article.alt;
  document.querySelector('[data-featured-title]').textContent = article.title;
  document.querySelector('[data-featured-excerpt]').textContent = article.excerpt;
  const date = document.querySelector('[data-featured-date]');
  date.dateTime = article.date;
  date.textContent = formatDate(article.date);
  document.querySelector('[data-featured-link]').href = article.url;
}

async function initArticles() {
  try {
    const response = await fetch('/content/articles.json');
    if (!response.ok) throw new Error('Article data unavailable');
    state.articles = publishedArticles(await response.json());
    document.querySelector('[data-article-count]').textContent = String(state.articles.length).padStart(2, '0');
    document.querySelector('[data-category-count]').textContent = String(taxonomy.length).padStart(2, '0');
    const saved = history.state?.insightsArchive;
    if (saved) {
      state.filter = taxonomy.includes(saved.filter) ? saved.filter : 'all';
      state.year = state.articles.some((article) => article.date.slice(0, 4) === saved.year) ? saved.year : 'all';
      state.sort = saved.sort === 'oldest' ? 'oldest' : 'newest';
    }
    renderFeatured();
    renderFilters();
    renderArchiveControls();
    renderArticles();
    document.querySelector('[data-archive-toolbar]').hidden = false;
  } catch {
    document.querySelector('[data-load-error]').hidden = false;
  }
}

initArticles();
