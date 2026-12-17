// Reading a Marp deck's source: front matter, where each slide starts, and
// the writing checks. Nothing here depends on the renderer, so it can be
// tested on its own.

import { usedNames, bytesOf, formatBytes } from './pictures.js';

export const THEMES = ['default', 'gaia', 'uncover'];

// A thematic break: three or more -, * or _ with optional spaces. Marp splits
// slides on these.
const RULER = /^ {0,3}(?:(?:-[ \t]*){3,}|(?:\*[ \t]*){3,}|(?:_[ \t]*){3,})$/;
const DASHES = /^ {0,3}-[ \t-]*$/;
const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const HTML_OPEN = /^ {0,3}<\/?(div|section|table|p|ul|ol|pre|blockquote|header|footer|figure|details|style|script|span|img|svg|center)\b/i;

/**
 * Split the source into front matter and slides.
 * Returns {
 *   lines, frontMatter: { start, end, data } | null,
 *   slideStarts: [line index of each slide's first line],
 *   lineSlide: Int32Array mapping each line to its slide index,
 *   breakIssues: [{ line, kind }]   separators that won't start a slide
 * }
 */
export function analyse(src) {
  const lines = src.split('\n');
  let frontMatter = null;
  let first = 0;
  if (/^---\s*$/.test(lines[0] ?? '')) {
    for (let j = 1; j < lines.length; j++) {
      if (/^(---|\.\.\.)\s*$/.test(lines[j])) {
        frontMatter = { start: 0, end: j, data: parseYamlish(lines.slice(1, j)) };
        first = j + 1;
        break;
      }
    }
  }

  const lineSlide = new Int32Array(lines.length);
  const slideStarts = [first];
  const breakIssues = [];
  let slide = 0;
  let fence = null;

  for (let i = first; i < lines.length; i++) {
    const line = lines[i];
    if (fence) {
      const m = line.match(FENCE);
      if (m && m[1][0] === fence[0] && m[1].length >= fence.length && !line.slice(m[0].length).trim()) fence = null;
      lineSlide[i] = slide;
      continue;
    }
    const f = line.match(FENCE);
    if (f) {
      fence = f[1];
      lineSlide[i] = slide;
      continue;
    }
    if (RULER.test(line)) {
      const prev = i > first ? lines[i - 1] : '';
      const kind = breakKind(prev, line);
      if (kind) {
        breakIssues.push({ line: i, kind });
      } else {
        slide++;
        slideStarts.push(i + 1);
      }
    }
    lineSlide[i] = slide;
  }
  return { lines, frontMatter, slideStarts, lineSlide, breakIssues };
}

// Why a separator directly after `prev` would not start a new slide, or null.
function breakKind(prev, line) {
  if (!prev.trim()) return null;
  const p = prev.trim();
  if (/^#{1,6}(\s|$)/.test(p)) return null;          // ATX heading: still a break
  if (p.endsWith('-->')) return null;                // HTML comment has ended
  if (/^([-*+]|\d+[.)])\s/.test(p)) return null;     // list item: still a break
  if (/^>/.test(p)) return null;                     // blockquote: still a break
  if (/^\|.*\|$/.test(p)) return null;               // table row: still a break
  if (HTML_OPEN.test(prev) || /^<\//.test(p) || /^<[a-z]/i.test(p)) return 'html';
  if (DASHES.test(line)) return 'setext';            // text then --- makes a heading
  return null;                                       // text then *** or ___ is a break
}

// Enough YAML for front matter: `key: value` pairs, quotes stripped.
function parseYamlish(lines) {
  const data = {};
  for (const l of lines) {
    const m = l.match(/^([A-Za-z_][\w-]*)\s*:\s*(.*?)\s*$/);
    if (m) data[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return data;
}

/** The slide the given line belongs to. */
export function slideAtLine(info, line) {
  if (!info.lineSlide.length) return 0;
  return info.lineSlide[Math.max(0, Math.min(line, info.lineSlide.length - 1))];
}

/**
 * Writing checks. `rendered` is optional: { slideCount, overflow: [slide indexes] }.
 * Each issue: { level: 'warn' | 'info', line, slide, message, fix? }
 * where fix is { kind: 'insert-blank', line } or { kind: 'front-matter' }.
 */
export function check(src, info = analyse(src), rendered = null, { knownThemes = THEMES, pictures = [] } = {}) {
  const issues = [];
  const { lines, frontMatter } = info;

  if (!frontMatter || !/^true$/i.test(frontMatter.data.marp ?? '')) {
    issues.push({
      level: 'info', line: 0, slide: 0,
      message: 'No “marp: true” front matter. This preview and Marp CLI render the deck anyway, but Marp for VS Code needs it.',
      fix: { kind: 'front-matter' },
    });
  }
  const theme = frontMatter?.data.theme;
  if (theme && !knownThemes.includes(theme)) {
    issues.push({
      level: 'warn', line: frontMatter.start, slide: 0,
      message: `Theme “${theme}” isn't installed, so this preview uses the default theme. Add its CSS under Theme › Manage themes.`,
      fix: { kind: 'themes' },
    });
  }

  for (const b of info.breakIssues) {
    issues.push({
      level: 'warn', line: b.line, slide: slideAtLine(info, b.line),
      message: b.kind === 'setext'
        ? 'This --- comes straight after text, so Markdown makes that text a heading instead of starting a new slide. Add a blank line before it.'
        : 'This --- comes straight after an HTML line, so it is swallowed by the HTML and the two slides merge. Add a blank line before it.',
      fix: { kind: 'insert-blank', line: b.line },
    });
  }

  let fence = null;
  const start = frontMatter ? frontMatter.end + 1 : 0;
  for (let i = start; i < lines.length; i++) {
    const line = lines[i];
    const f = line.match(FENCE);
    if (fence) { if (f && f[1][0] === fence[0]) fence = null; continue; }
    if (f) { fence = f[1]; continue; }

    if (/<[a-z][^>]*\sstyle\s*=/i.test(line)) {
      issues.push({
        level: 'info', line: i, slide: slideAtLine(info, i),
        message: 'Inline style="…" attributes are removed when Marp renders without HTML enabled. A <style scoped> block on the slide is safer.',
      });
    }
    const imgs = [...line.matchAll(/!\[[^\]]*\]\(\s*([^)\s]+)/g)].map((m) => m[1]);
    for (const url of imgs) {
      if (!/^(https?:|data:|#)/i.test(url)) {
        issues.push({
          level: 'info', line: i, slide: slideAtLine(info, i),
          message: `“${url}” is a file on a computer, so it can't show in Standard Notes. Use Insert › Picture from your computer to put the picture in the note instead.`,
          fix: { kind: 'pictures' },
        });
      }
    }
  }

  // empty slides
  const ends = info.slideStarts.slice(1).map((s) => s - 1).concat([lines.length]);
  info.slideStarts.forEach((s, n) => {
    const body = lines.slice(s, ends[n]).join('\n')
      .replace(/<!--[\s\S]*?-->/g, '').trim();
    if (!body && info.slideStarts.length > 1) {
      issues.push({ level: 'info', line: Math.min(s, lines.length - 1), slide: n, message: `Slide ${n + 1} is empty.` });
    }
  });

  // pictures stored in the note
  const used = usedNames(src);
  const defined = new Set(pictures.map((p) => p.name.toLowerCase()));
  for (const m of src.matchAll(/^\s{0,3}\[([^\]]+)\]:/gm)) defined.add(m[1].toLowerCase());
  lines.forEach((line, i) => {
    for (const m of line.matchAll(/!\[([^\]]*)\]\[([^\]]*)\]/g)) {
      const name = (m[2] || m[1]).toLowerCase();
      if (!defined.has(name)) {
        issues.push({ level: 'warn', line: i, slide: slideAtLine(info, i),
          message: `There's no picture called [${m[2] || m[1]}] in this note, so nothing will show here.` });
      }
    }
  });
  for (const p of pictures) {
    if (!used.has(p.name.toLowerCase())) {
      issues.push({ level: 'info', line: Math.max(0, lines.length - 1), slide: Math.max(0, info.slideStarts.length - 1),
        message: `Picture [${p.name}] (${formatBytes(bytesOf(p.url))}) isn't used on any slide. Removing it makes the note smaller.`,
        fix: { kind: 'remove-picture', name: p.name } });
    }
  }
  const total = pictures.reduce((n, p) => n + bytesOf(p.url), 0);
  if (total > 3 * 1048576) {
    issues.push({ level: 'warn', line: 0, slide: 0,
      message: `Pictures in this note add up to ${formatBytes(total)}. Very large notes sync slowly; remove pictures you don't use, or add smaller ones.`,
      fix: { kind: 'pictures' } });
  }

  if (rendered) {
    for (const n of rendered.overflow) {
      issues.push({
        level: 'warn', line: info.slideStarts[n] ?? 0, slide: n,
        message: `Slide ${n + 1}: content runs past the bottom edge. Cut text, split the slide, or size images down.`,
      });
    }
  }

  return issues.sort((a, b) => (a.level === b.level ? a.line - b.line : a.level === 'warn' ? -1 : 1));
}

/** Set (or add) a front-matter key, creating the front matter if needed. */
export function setFrontMatter(src, key, value) {
  const info = analyse(src);
  const entry = `${key}: ${value}`;
  if (!info.frontMatter) {
    const head = key === 'marp' ? ['---', entry, '---'] : ['---', 'marp: true', entry, '---'];
    return head.join('\n') + '\n\n' + src.replace(/^\n+/, '');
  }
  const { start, end } = info.frontMatter;
  const lines = info.lines.slice();
  for (let i = start + 1; i < end; i++) {
    if (new RegExp(`^${key}\\s*:`).test(lines[i])) {
      lines[i] = entry;
      return lines.join('\n');
    }
  }
  lines.splice(end, 0, entry);
  return lines.join('\n');
}

/** Plain-text preview for the Standard Notes note list. */
export function previewText(src, limit = 80) {
  const info = analyse(src);
  const body = info.lines.slice(info.frontMatter ? info.frontMatter.end + 1 : 0);
  const heading = body.find((l) => /^#{1,6}\s+\S/.test(l));
  const firstText = body.find((l) => l.trim() && !RULER.test(l) && !/^<!--/.test(l.trim()));
  let text = (heading || firstText || '').replace(/^#{1,6}\s+/, '').replace(/<!--.*?-->/g, '').trim();
  const n = info.slideStarts.length;
  text = text ? `${text} · ${n} slide${n === 1 ? '' : 's'}` : `${n} slide${n === 1 ? '' : 's'}`;
  return text.length > limit ? text.slice(0, limit - 1) + '…' : text;
}
