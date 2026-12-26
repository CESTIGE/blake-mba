import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const minimumContrast = 4.5;

function normalizeSelector(selector) {
  return selector.replace(/\s+/g, " ").trim();
}

function parseStylesheet(file) {
  const css = readFileSync(new URL(`../${file}`, import.meta.url), "utf8")
    .replace(/^@import .*;$/gm, "")
    .replace(/\/\*[\s\S]*?\*\//g, "");
  const rules = new Map();
  let cursor = 0;

  while (cursor < css.length) {
    const openingBrace = css.indexOf("{", cursor);
    if (openingBrace < 0) break;
    const prelude = css.slice(cursor, openingBrace).trim();
    let depth = 1;
    let closingBrace = openingBrace + 1;
    while (closingBrace < css.length && depth > 0) {
      if (css[closingBrace] === "{") depth += 1;
      if (css[closingBrace] === "}") depth -= 1;
      closingBrace += 1;
    }
    assert.equal(depth, 0, `Unbalanced CSS braces in ${file}`);
    const body = css.slice(openingBrace + 1, closingBrace - 1);
    cursor = closingBrace;

    if (prelude.startsWith("@")) continue;
    const declarations = new Map();
    for (const declaration of body.split(";")) {
      const separator = declaration.indexOf(":");
      if (separator < 0) continue;
      const property = declaration.slice(0, separator).trim();
      const value = declaration.slice(separator + 1).trim();
      if (property && value) declarations.set(property, value);
    }

    for (const selector of prelude.split(",")) {
      const normalized = normalizeSelector(selector);
      const rule = rules.get(normalized) ?? new Map();
      for (const [property, value] of declarations) rule.set(property, value);
      rules.set(normalized, rule);
    }
  }

  const variables = rules.get(":root") ?? new Map();
  return { rules, variables };
}

function declaration(stylesheet, selector, property) {
  const value = stylesheet.rules.get(normalizeSelector(selector))?.get(property);
  assert.ok(value, `Missing ${property} declaration for ${selector}`);
  return value;
}

function resolveVariable(value, variables) {
  const match = value.match(/^var\((--[^),\s]+)\)$/);
  if (!match) return value;
  const resolved = variables.get(match[1]);
  assert.ok(resolved, `Missing CSS variable ${match[1]}`);
  return resolveVariable(resolved, variables);
}

function parseColor(value, variables) {
  const resolved = resolveVariable(value, variables);
  const hex = resolved.match(/^#([\da-f]{3}|[\da-f]{6})$/i)?.[1];
  if (hex) {
    const expanded = hex.length === 3 ? [...hex].map((digit) => digit.repeat(2)).join("") : hex;
    return {
      red: Number.parseInt(expanded.slice(0, 2), 16),
      green: Number.parseInt(expanded.slice(2, 4), 16),
      blue: Number.parseInt(expanded.slice(4, 6), 16),
      alpha: 1,
    };
  }

  const functional = resolved.match(/^rgba?\(([^)]+)\)$/i)?.[1];
  assert.ok(functional, `Unsupported CSS color ${resolved}`);
  const channels = functional.split(",").map((channel) => Number.parseFloat(channel.trim()));
  assert.ok(channels.length === 3 || channels.length === 4, `Invalid CSS color ${resolved}`);
  return {
    red: channels[0],
    green: channels[1],
    blue: channels[2],
    alpha: channels[3] ?? 1,
  };
}

function composite(foreground, background) {
  assert.equal(background.alpha, 1, "Contrast fixtures require an opaque background");
  const alpha = foreground.alpha;
  return {
    red: foreground.red * alpha + background.red * (1 - alpha),
    green: foreground.green * alpha + background.green * (1 - alpha),
    blue: foreground.blue * alpha + background.blue * (1 - alpha),
    alpha: 1,
  };
}

function relativeLuminance(color) {
  const channel = (value) => {
    const srgb = value / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(color.red) + 0.7152 * channel(color.green) + 0.0722 * channel(color.blue);
}

function contrastRatio(foreground, background) {
  const renderedForeground = composite(foreground, background);
  const luminances = [relativeLuminance(renderedForeground), relativeLuminance(background)].sort((a, b) => b - a);
  return (luminances[0] + 0.05) / (luminances[1] + 0.05);
}

const cases = [
  {
    name: "AI transform primary CTA",
    file: "assets/ai-transform.css",
    foreground: [".transform-button-primary", "color"],
    background: [".transform-button-primary", "background"],
  },
  {
    name: "AI transform urgency eyebrow",
    file: "assets/ai-transform.css",
    foreground: [".urgency-section .transform-eyebrow", "color"],
    background: [".urgency-section", "background"],
  },
  {
    name: "AI transform urgency explanation",
    file: "assets/ai-transform.css",
    foreground: [".urgency-section p", "color"],
    background: [".urgency-section", "background"],
  },
  {
    name: "AI transform urgency list detail",
    file: "assets/ai-transform.css",
    foreground: [".urgency-section li span", "color"],
    background: [".urgency-section", "background"],
  },
  {
    name: "AI transform blue-card explanation",
    file: "assets/ai-transform.css",
    foreground: [".problem-card-accent .problem-copy p", "color"],
    background: [".problem-card-accent", "background"],
  },
  {
    name: "AI transform muted copy on mint",
    file: "assets/ai-transform.css",
    foreground: [".section-heading>p", "color"],
    background: [".method-section", "background"],
  },
  {
    name: "AI transform muted copy on paper",
    file: "assets/ai-transform.css",
    foreground: [".split-heading>p", "color"],
    background: [".problem-section", "background"],
  },
  {
    name: "AI transform eyebrow on paper",
    file: "assets/ai-transform.css",
    foreground: [".problem-section .transform-eyebrow", "color"],
    background: [".problem-section", "background"],
  },
  {
    name: "AI transform eyebrow on mint",
    file: "assets/ai-transform.css",
    foreground: [".method-section .transform-eyebrow", "color"],
    background: [".method-section", "background"],
  },
  {
    name: "AI transform funding year badge",
    file: "assets/ai-transform.css",
    foreground: [".funding-card-head strong", "color"],
    background: [".funding-card-head strong", "background"],
  },
  {
    name: "AI transform method step number",
    file: "assets/ai-transform.css",
    foreground: [".method-grid li>span", "color"],
    background: [".method-section", "background"],
  },
  {
    name: "AI transform solution label",
    file: "assets/ai-transform.css",
    foreground: [".solution-copy small", "color"],
    background: [".problem-section", "background"],
  },
  {
    name: "choice eyebrow on paper",
    file: "assets/choice-over-effort.css",
    foreground: [".eyebrow", "color"],
    background: [".story-section", "background"],
  },
  {
    name: "choice eyebrow on paper-2",
    file: "assets/choice-over-effort.css",
    foreground: [".eyebrow", "color"],
    background: [".curriculum-section", "background"],
  },
  {
    name: "choice blue-card explanation",
    file: "assets/choice-over-effort.css",
    foreground: [".module-card-blue p", "color"],
    background: [".module-card-blue", "background"],
  },
  {
    name: "choice muted body copy on paper",
    file: "assets/choice-over-effort.css",
    foreground: [".split-heading > p", "color"],
    background: [".story-section", "background"],
  },
  {
    name: "choice course-material caption on paper",
    file: "assets/choice-over-effort.css",
    foreground: [".hero-course-card figcaption span", "color"],
    background: [".hero-course-card", "background"],
  },
  {
    name: "choice story-timeline label on paper",
    file: "assets/choice-over-effort.css",
    foreground: [".story-timeline small", "color"],
    background: [".story-section", "background"],
  },
  {
    name: "choice method-step label on paper",
    file: "assets/choice-over-effort.css",
    foreground: [".method-card-body > span", "color"],
    background: [".method-card", "background"],
  },
  {
    name: "choice output-phase label on white",
    file: "assets/choice-over-effort.css",
    foreground: [".output-card-heading span", "color"],
    background: [".output-card", "background"],
  },
];

const stylesheets = new Map();

for (const contrastCase of cases) {
  test(`${contrastCase.name} has at least ${minimumContrast}:1 contrast`, () => {
    const stylesheet = stylesheets.get(contrastCase.file) ?? parseStylesheet(contrastCase.file);
    stylesheets.set(contrastCase.file, stylesheet);
    const foreground = parseColor(declaration(stylesheet, ...contrastCase.foreground), stylesheet.variables);
    const background = parseColor(declaration(stylesheet, ...contrastCase.background), stylesheet.variables);
    const ratio = contrastRatio(foreground, background);

    assert.ok(
      ratio >= minimumContrast,
      `${contrastCase.file} ${contrastCase.foreground[0]} is ${ratio.toFixed(3)}:1 against ${contrastCase.background[0]}`,
    );
  });
}

// Read the actual declaration, including page-scoped tokens and element opacity.
// Hex backgrounds are axe samples for layered surfaces or a different stylesheet.
function checkPairs(file, pairs, scope = ":root") {
  const sheet = stylesheets.get(file) ?? parseStylesheet(file);
  stylesheets.set(file, sheet);
  const scoped = sheet.rules.get(scope);
  assert.ok(scoped, `Missing variable scope ${scope} in ${file}`);
  const variables = new Map([...sheet.variables, ...scoped]);
  function color(selector, property) {
    const value = selector.startsWith("#") ? selector : declaration(sheet, selector, property);
    return parseColor(value.replace(/\s*!important$/, ""), variables);
  }
  for (const [text, surface, minimum = 4.5, opacitySelector = text] of pairs) {
    test(`${file} — ${text} (${opacitySelector}) on ${surface} meets ${minimum}:1`, () => {
      const foreground = color(text, "color");
      const opacity = sheet.rules.get(opacitySelector)?.get("opacity") ?? "1";
      foreground.alpha *= Number(opacity);
      const ratio = contrastRatio(foreground, color(surface, "background"));
      assert.ok(ratio >= minimum, `${text} on ${surface}: ${ratio.toFixed(3)}:1`);
    });
  }
}

checkPairs("assets/styles.css", [
  [".section.ink .cta-panel .lead", ".cta-panel", 6],
  [".brand-text span:last-child", "#ebedee", 4.6],
  [".site-nav a", "#ebedee", 4.6],
  [".site-nav-copy small", "#ebedee"],
  [".site-nav-copy small", ".site-nav a:hover"],
  [".footer .brand-text span:last-child", ".footer"],
  [".footer .brand-text span:last-child", "#07151f"],
  [".footer .brand-text span:last-child", "#06131d"],
]);
checkPairs("assets/ai-action-proposal.css", [
  [".ap-step", ".ap-soft"],
  [".ap-teacher figcaption", declaration(stylesheets.get("assets/styles.css"), ".media-card", "background")],
], ".proposal-page");
checkPairs("assets/choice-over-effort.css", [
  [".output-card li span", ".output-card"],
  [".output-card-home li span", ".output-card", 4.5, ".output-card li span"],
  ["body", ".module-card", 4.6, ".module-card small"],
  [".module-card-featured", ".module-card-featured", 4.6, ".module-card small"],
  [".module-card-blue", ".module-card-blue", 4.6, ".module-card-blue small"],
  [".module-card-blue", ".module-card-blue", 4.6, ".module-card-blue .module-output"],
  [".output-preview span", ".story-section"],
  [".register-actions small", "#5a3e3c"], // 30% coral over the lighter navy gradient stop
]);
const workshop = 'body[data-page="enterprise-workshop"]';
checkPairs("assets/enterprise-ai-change.css", [
  [`${workshop} .brand-mark`, `${workshop} .brand-mark`],
  [`${workshop} .brand-text span:last-child`, "#122130"],
  [`${workshop} .site-nav-copy small`, "#122130"],
  [".workshop-eyebrow", ".enterprise-workshop-page"],
  [".workshop-eyebrow", ".workshop-cases"],
  [".workshop-eyebrow", ".workshop-sprint"],
  [".workshop-eyebrow", ".workshop-curriculum"],
  [".workshop-eyebrow", ".workshop-outcome"],
  [".barrier-list article > span", ".enterprise-workshop-page"],
  [".arrangement-steps > li > span", ".workshop-arrangement"],
  [".case-meta", ".case-card"],
  [".fit-column > span", ".fit-no"],
  [".module-meta", ".workshop-module"],
  [".workshop-module footer span", ".workshop-module", 4.6],
  [".workshop-button-primary", ".workshop-button-primary"],
  [".workshop-button-primary", ".workshop-actions .workshop-button-primary:hover"],
  [".workshop-button-primary", ".workshop-actions .workshop-button-primary:focus-visible"],
  [".workshop-method-flow li:last-child p", ".workshop-method-flow li:last-child"],
  [".workshop-module-featured .module-meta", ".workshop-module-featured"],
  [".workshop-module-featured > p", ".workshop-module-featured"],
  [".workshop-module-featured footer span", ".workshop-module-featured"],
  [".workshop-consultation .workshop-eyebrow", ".workshop-consultation"],
  [".workshop-consultation p:not(.workshop-eyebrow)", ".workshop-consultation"],
  [".consultation-action small", ".workshop-consultation"],
  [".consultation-action .workshop-button-primary", ".consultation-action .workshop-button-primary"],
], workshop);

test("workshop footer and brand share tokens with the header outside main", () => {
  const html = readFileSync(new URL("../courses/enterprise-ai-change/index.html", import.meta.url), "utf8");
  assert.match(html, /<body data-page="enterprise-workshop">[\s\S]*<\/main>\s*<footer class="footer workshop-footer">/);
  const sheet = stylesheets.get("assets/enterprise-ai-change.css");
  const tokens = sheet.rules.get(workshop);
  const background = parseColor(declaration(sheet, ".workshop-footer", "background"), tokens);
  const base = stylesheets.get("assets/styles.css");
  for (const selector of [".footer a", ".footer p"]) {
    assert.ok(contrastRatio(parseColor(declaration(base, selector, "color"), base.variables), background) >= 4.5);
  }
  assert.equal(declaration(sheet, ".workshop-hero .workshop-eyebrow", "color"), "#ff9b68");
});

checkPairs("assets/courses-editorial.css", [
  [".section:not(.ink) .eyebrow", 'body[data-page="courses"] .section.soft'],
  [".section:not(.ink) .eyebrow", 'body[data-page="courses"]'],
  [".module-card > span", ".module-card"],
  [".module-card > strong", ".module-card"],
  [".course-summary-card .summary-label", ".course-summary-card"],
  ['body[data-page="courses"] .button.course-primary:hover', 'body[data-page="courses"] .button.course-primary:hover'],
]);
checkPairs("assets/course-journey.css", [
  [".directory-result-head>span", ".course-history-section", 4.6],
  [".directory-note", ".course-history-section", 4.6],
  [".course-index", ".course-directory-row:hover", 4.6],
  [".course-row-footer>span", ".course-directory-row:hover", 4.6],
  [".directory-heading>p", ".course-programs", 4.6],
  [".section-kicker", ".teaching-evidence"],
  [".evidence-photo figcaption", ".teaching-evidence", 4.6],
  [".learning-method span", ".teaching-evidence", 4.6],
  [".learning-method small", ".teaching-evidence", 4.6],
  [".partner-heading>span", ".teaching-evidence", 4.6],
  ['.course-directory-filters button[aria-pressed="true"]', '.course-directory-filters button[aria-pressed="true"]', 4.5, ".course-directory-filters button span"],
  [".course-directory-filters button", ".course-directory-filters button:hover", 4.5, '.course-directory-filters button:not([aria-pressed="true"]) span'],
], 'body[data-page="courses"]');
checkPairs("courses/ai-work-productivity/styles.css", [
  [".module-card:nth-child(3) header > span", ".module-card"],
  [".faq-list details > p", ".faq-section", 4.6],
], ".course-page");
checkPairs("assets/agi-levels.css", [
  [".level-4 a", ".level-4 a"],
  [".level-4 a", "#c97618"],
  [".level-3 span", ".level-3 a"],
  [".levels-intro h2 strong", ".levels-intro"],
  [".reset-zone button", ".agi-footer"],
]);
checkPairs("assets/article-editorial.css", [
  [".related-heading .eyebrow", ".related-section"],
  [".related-card small", ".related-card"],
  [".article-pagination small", "#faf7f3"],
]);
checkPairs("assets/resources-editorial.css", [
  [".archive .eyebrow", ".paper"],
  [".archive-selects label", ".paper", 4.6],
  [".filter-bar button:not(.active) small", ".paper"],
]);
checkPairs("assets/ai-future-of-work.css", [
  [".evidence-caution", ".news-film", 4.6],
  [".cinema-extension", ".cinema-film", 4.6],
  [".story-page-nav small", "#44484e"], // translucent navy over white
  [".source-film small", ".source-film", 4.6],
  [".story-footer p", ".story-footer", 4.6],
]);
checkPairs("assets/contact-blake.css", [
  ['body[data-page="contact"] .site-nav-copy small', "#192a35"],
]);
checkPairs("assets/deck.css", [[".deck-synthesis p", ".deck-synthesis", 4.6]]);
checkPairs("assets/survey.css", [
  [".survey-form-heading span", ".survey-form"],
  [".survey-question em", ".survey-form"],
  [".survey-form-heading i", ".survey-form"],
  [".field-error", ".survey-form"],
  ["input::placeholder", "#ffffff"],
  [".survey-submit:active", ".survey-submit:active"],
]);
checkPairs("assets/technology-milestones.css", [
  [".spotlight-label", "#f3eee5"],
  [".spotlight-sources", "#f3eee5", 4.6],
  ['.spotlight-dividend-toggle[aria-expanded="false"] [data-toggle-label]', "#f9f6f1"],
  ['.dividend-toggle[aria-expanded="true"] [data-toggle-label]', '.dividend-toggle[aria-expanded="true"]'],
]);

test("mobile navigation and course sections resolve the correct shared tokens", () => {
  const base = stylesheets.get("assets/styles.css");
  const courses = stylesheets.get("assets/courses-editorial.css");
  const variables = new Map([...base.variables, ...courses.variables]);
  assert.equal(variables.get("--white"), "#ffffff");
  assert.equal(variables.get("--coral"), "#ff6534");
  const lead = parseColor(declaration(base, ".lead", "color"), variables);
  const paper = parseColor(declaration(courses, 'body[data-page="courses"] .section.soft', "background"), variables);
  assert.ok(contrastRatio(lead, paper) >= 4.6);
});

test("each course depth graphic has an accessible name and image role", () => {
  const html = readFileSync(new URL("../courses/codex-enterprise/index.html", import.meta.url), "utf8");
  const graphics = html.match(/<div\b[^>]*aria-label="實作深度 [^"]+"[^>]*>/g) ?? [];
  assert.equal(graphics.length, 3);
  for (const tag of graphics) assert.match(tag, /\brole="img"/);
});
