import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { articleCard, publishedArticles } from '../assets/insights-archive.js';

export const BUILD_EXCLUSIONS = [
  'config', 'scripts', 'tests', 'docs', 'tools/page-status',
  'apps-script', 'workers', 'package.json', 'ga4-gtm-setup-guide.md', '.gitignore',
  { directory: 'tools/chatgpt', keep: ['index.html'] },
];

// Resolve exceptions against the extracted archive, which may differ from the working tree.
export function excludedPaths(output) {
  return BUILD_EXCLUSIONS.flatMap((rule) => {
    if (typeof rule === 'string') return rule;
    return fs.readdirSync(path.join(output, rule.directory))
      .filter((name) => !rule.keep.includes(name))
      .map((name) => path.join(rule.directory, name));
  });
}

function buildStaticSite() {
  const output = path.resolve(process.argv[2] || '_site');
  const endpoint = process.env.SURVEY_ENDPOINT || '';

  if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(endpoint)) {
    throw new Error('SURVEY_ENDPOINT is missing or invalid.');
  }

  fs.rmSync(output, { recursive: true, force: true });
  fs.mkdirSync(output, { recursive: true });

  const archive = execFileSync('git', ['archive', 'HEAD'], { maxBuffer: 512 * 1024 * 1024 });
  execFileSync('tar', ['-x', '-C', output], { input: archive });

  const surveyPath = path.join(output, 'survey/index.html');
  const surveySource = fs.readFileSync(surveyPath, 'utf8');
  const marker = 'data-survey-endpoint=""';
  if (!surveySource.includes(marker)) {
    throw new Error('Survey endpoint marker was not found.');
  }
  fs.writeFileSync(
    surveyPath,
    surveySource.replace(marker, `data-survey-endpoint="${endpoint}"`),
  );

  const insightsPath = path.join(output, 'insights/index.html');
  const insightsSource = fs.readFileSync(insightsPath, 'utf8');
  const archiveMarker = '<!-- insights-article-cards -->';
  if (!insightsSource.includes(archiveMarker)) {
    throw new Error('Insights article cards marker was not found.');
  }
  const articleData = JSON.parse(fs.readFileSync(path.join(output, 'content/articles.json'), 'utf8'));
  const cards = publishedArticles(articleData).map(articleCard).join('');
  fs.writeFileSync(insightsPath, insightsSource.replace(archiveMarker, () => cards));

  const commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  execFileSync(process.execPath, ['scripts/page-publication.mjs', output], {
    env: { ...process.env, GITHUB_SHA: process.env.CF_PAGES_COMMIT_SHA || process.env.GITHUB_SHA || commit },
    stdio: 'inherit',
  });

  for (const relativePath of excludedPaths(output)) {
    fs.rmSync(path.join(output, relativePath), { recursive: true, force: true });
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  buildStaticSite();
}
