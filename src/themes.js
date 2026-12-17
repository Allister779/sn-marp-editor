// Custom Marp themes. Each theme is stored whole (its CSS) in the plugin's
// preferences, which Standard Notes encrypts and syncs, so a theme added on
// one device is there on the others and nothing is fetched while you write.
//
// A stored theme: { name, css, source, updated }
//   name     the theme's name from its `/* @theme name */` comment
//   source   the address it was loaded from, or '' if the CSS was pasted

import { THEMES } from './deck.js';

export const PREF_KEY = 'themes';
const MAX_CSS = 400 * 1024;

/** The `@theme` name declared in a theme's CSS, or null. */
export function themeName(css) {
  const m = String(css).match(/\/\*[\s\S]*?@theme\s+([^\s*]+)[\s\S]*?\*\//);
  return m ? m[1] : null;
}

/**
 * Turn a GitHub page address into the address of the raw file, so a link
 * copied from the browser works:
 *   github.com/owner/repo/blob/main/themes/x.css
 *   → raw.githubusercontent.com/owner/repo/main/themes/x.css
 */
export function rawUrl(url) {
  const u = url.trim();
  const blob = u.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/(?:blob|raw)\/(.+)$/i);
  if (blob) return `https://raw.githubusercontent.com/${blob[1]}/${blob[2]}/${blob[3].replace(/[?#].*$/, '')}`;
  const gist = u.match(/^https?:\/\/gist\.github\.com\/([^/]+)\/([0-9a-f]+)\/?$/i);
  if (gist) return `https://gist.githubusercontent.com/${gist[1]}/${gist[2]}/raw`;
  return u;
}

/** Check a theme's CSS before storing it. Returns { name } or throws. */
export function validate(css, { tryAdd } = {}) {
  if (!css || !css.trim()) throw new Error('The theme is empty.');
  if (css.length > MAX_CSS) throw new Error('That theme is larger than 400 KB, which is too big to store with the plugin.');
  if (/^\s*<(!doctype|html)/i.test(css)) throw new Error('That address returned a web page, not CSS. Use the link to the .css file itself (on GitHub, the file page or its Raw button).');
  const name = themeName(css);
  if (!name) throw new Error('This CSS has no /* @theme name */ comment, so Marp can’t use it as a theme. Add one at the top, e.g. /* @theme mytheme */');
  if (tryAdd) tryAdd(css); // let Marp parse it: throws on CSS it can't read
  return { name };
}

export async function fetchTheme(url) {
  const address = rawUrl(url);
  if (!/^https?:\/\//i.test(address)) throw new Error('Enter a full address starting with https://');
  let res;
  try {
    res = await fetch(address, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
  } catch {
    throw new Error('Couldn’t download that address. The site may not allow it (GitHub links work), or you may be offline. You can paste the CSS instead.');
  }
  if (!res.ok) throw new Error(`The address answered ${res.status}${res.status === 404 ? ': not found. Is the repository public?' : '.'}`);
  return { css: await res.text(), source: address };
}

export function loadStored(getPref) {
  const raw = getPref(PREF_KEY);
  let list = [];
  try { list = Array.isArray(raw) ? raw : JSON.parse(raw || '[]'); } catch { list = []; }
  return list.filter((t) => t && t.name && t.css);
}

/** Add or replace a theme in the list, by name. */
export function upsert(list, theme) {
  const rest = list.filter((t) => t.name !== theme.name);
  return [...rest, theme].sort((a, b) => a.name.localeCompare(b.name));
}

export function isBuiltIn(name) {
  return THEMES.includes(name);
}
