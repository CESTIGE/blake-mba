import { breakHeadingText } from '../assets/insights-archive.js';

// Leave existing <wbr> in the text run so the shared formatter recognizes
// previously processed runs. Quoted attributes may contain ">" or markup.
const markup = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<(?!wbr>)\/?([a-z][\w:-]*)(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi;
const rawText = new Set(['script', 'style', 'textarea', 'title']);

export function wrapHeadings(html) {
  const tags = new RegExp(markup);
  const output = [];
  let heading = false;
  let svgDepth = 0;
  let start = 0;
  let copied = 0;
  let nodes = [];

  // Segment through inline formatting, then map each break back into the
  // original text nodes. Only copy slices of the source, never serialize tags.
  function flush() {
    if (!nodes.length) return;
    const text = nodes.map(node => node.text).join('');
    if (!text.includes('<wbr>')) {
      let index = 0;
      let offset = 0;
      for (const part of breakHeadingText(text).split('<wbr>').slice(0, -1)) {
        offset += part.length;
        while (offset > nodes[index].text.length) {
          offset -= nodes[index++].text.length;
        }
        const position = nodes[index].start + offset;
        output.push(html.slice(copied, position), '<wbr>');
        copied = position;
      }
    }
    nodes = [];
  }

  let match;
  while ((match = tags.exec(html))) {
    const [tag, name] = match;
    const element = name?.toLowerCase();
    const closing = tag.startsWith('</');
    if (heading && !svgDepth && start < match.index) {
      nodes.push({ start, text: html.slice(start, match.index) });
    }
    start = tags.lastIndex;
    if (!closing && rawText.has(element) && !tag.endsWith('/>')) {
      flush();
      const end = new RegExp(`</${element}\\s*>`, 'ig');
      end.lastIndex = start;
      if (!end.exec(html)) break;
      start = tags.lastIndex = end.lastIndex;
    } else if (element === 'svg') {
      flush();
      if (!tag.endsWith('/>')) svgDepth = Math.max(0, svgDepth + (closing ? -1 : 1));
    } else if (!svgDepth && /^h[123]$/.test(element)) {
      flush();
      heading = !closing;
    } else if (element === 'br') {
      flush();
    }
  }
  output.push(html.slice(copied));
  return output.join('');
}
