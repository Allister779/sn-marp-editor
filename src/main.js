// Marp Slides: a Standard Notes editor for writing Marp decks.
import { Marp } from '@marp-team/marp-core';
import { browser } from '@marp-team/marp-core/browser';
import { analyse, check, setFrontMatter, previewText, slideAtLine, THEMES } from './deck.js';
import { SNIPPETS, SNIPPET_BY_ID, STARTER } from './snippets.js';
import { connect } from './sn.js';
import { buildHtmlDeck, fileName } from './export.js';
import { splitPictures, joinPictures, usedNames, nextName, bytesOf, formatBytes, fileToPicture } from './pictures.js';
import { PREF_KEY as THEMES_PREF, loadStored, upsert, validate, fetchTheme, isBuiltIn } from './themes.js';

/* global __VERSION__ */
const VERSION = typeof __VERSION__ !== 'undefined' ? __VERSION__ : 'dev';
const $ = (sel) => document.querySelector(sel);

// Custom themes are added to a fresh Marp instance whenever the list changes.
function makeMarp(themes) {
  const m = new Marp({ html: true, inlineSVG: true });
  for (const t of themes) {
    try { m.themeSet.add(t.css); } catch (err) { console.warn(`Theme ${t.name} could not be loaded:`, err); }
  }
  return m;
}
let marp = makeMarp([]);

const ui = {
  app: $('#app'),
  panes: $('#panes'),
  editor: $('#editor'),
  preview: $('#preview'),
  slides: $('#slides'),
  marpCss: $('#marp-css'),
  gutter: $('#gutter'),
  theme: $('#theme'),
  insert: $('#insert'),
  exportSel: $('#export'),
  checksBtn: $('#checks-btn'),
  checksCount: $('#checks-count'),
  checks: $('#checks'),
  checksList: $('#checks-list'),
  help: $('#help'),
  present: $('#present'),
  toast: $('#toast'),
  status: $('#status'),
  where: $('#where'),
  picturesPanel: $('#pictures'),
  picturesList: $('#pictures-list'),
  pictureInput: $('#picture-input'),
  picturesBtn: $('#pictures-btn'),
  themesPanel: $('#themes'),
  themesList: $('#themes-list'),
  themeUrl: $('#theme-url'),
  themeCss: $('#theme-css'),
  themeMsg: $('#theme-msg'),
};

const state = {
  text: '',
  info: analyse(''),
  rendered: { slides: [], css: '', comments: [] },
  overflow: [],
  issues: [],
  current: 0,
  presenting: -1,
  locked: false,
  loaded: false,
  customThemes: [],
  pictures: [],   // stored in the note, hidden from the editor (see pictures.js)
};

/** The whole note: the text in the editor plus the stored pictures. */
function fullText() {
  return joinPictures(state.text, state.pictures);
}

// ---------------------------------------------------------------- connection

const sn = connect({
  sample: STARTER,
  onReady: ({ platform, demo }) => {
    ui.app.classList.add(`platform-${platform || 'web'}`);
    if (demo) ui.status.textContent = 'Demo mode: open this inside Standard Notes to edit notes. Text is kept in this browser.';
    setMode(sn.getPref('mode') || 'split', false);
    const ratio = parseFloat(sn.getPref('split'));
    if (ratio > 0.15 && ratio < 0.85) setSplit(ratio);
    applyThemes(loadStored((k) => sn.getPref(k)), false);
  },
  onNote: ({ text, metadataOnly, locked, spellcheck }) => {
    state.locked = locked;
    ui.editor.readOnly = locked;
    ui.app.classList.toggle('locked', locked);
    ui.editor.spellcheck = spellcheck;
    if (metadataOnly && state.loaded) return;
    if (text === fullText() && state.loaded) return;
    const firstLoad = !state.loaded;
    state.loaded = true;
    const { body, pictures } = splitPictures(text);
    state.pictures = pictures;
    setText(body, { save: false });
    if (!ui.picturesPanel.hidden) drawPictures();
    if (firstLoad) {
      ui.editor.setSelectionRange(0, 0);
      ui.editor.scrollTop = 0;
    }
  },
});

// ---------------------------------------------------------------- rendering

let renderTimer = 0;
let browserHelper = null;

function setText(text, { save = true } = {}) {
  state.text = text;
  if (ui.editor.value !== text) ui.editor.value = text;
  scheduleRender(0);
  if (save) saveSoon();
}

function scheduleRender(delay = 160) {
  clearTimeout(renderTimer);
  renderTimer = setTimeout(render, delay);
}

function render() {
  state.info = analyse(state.text);
  let out;
  try {
    const r = marp.render(fullText(), { htmlAsArray: true });
    out = { slides: r.html, css: r.css, comments: r.comments || [] };
    ui.preview.classList.remove('error');
  } catch (err) {
    ui.preview.classList.add('error');
    ui.slides.innerHTML = `<div class="render-error">Couldn't render this deck: ${escape(err.message)}</div>`;
    return;
  }
  state.rendered = out;
  ui.marpCss.textContent = out.css;

  // reuse slide elements where the HTML hasn't changed, so typing doesn't flash
  const existing = [...ui.slides.children];
  out.slides.forEach((html, i) => {
    let wrap = existing[i];
    if (!wrap || !wrap.classList.contains('slide')) {
      wrap = document.createElement('div');
      wrap.className = 'slide';
      wrap.innerHTML = '<div class="num"></div><div class="marpit"></div>';
      ui.slides.appendChild(wrap);
    }
    wrap.dataset.index = String(i);
    wrap.querySelector('.num').textContent = String(i + 1);
    const holder = wrap.querySelector('.marpit');
    if (holder.dataset.html !== html) {
      holder.innerHTML = html;
      holder.dataset.html = html;
    }
  });
  for (let i = out.slides.length; i < existing.length; i++) existing[i].remove();

  if (!browserHelper) {
    try { browserHelper = browser(ui.slides); } catch { browserHelper = false; }
  }

  requestAnimationFrame(() => {
    state.overflow = measureOverflow();
    refreshChecks();
    markCurrent(true);
  });
}

function measureOverflow() {
  const over = [];
  ui.slides.querySelectorAll('.slide').forEach((wrap, i) => {
    const sec = wrap.querySelector('section');
    if (!sec) return;
    const contentBottom = [...sec.children].reduce((m, el) => {
      if (el.matches('header, footer, style, script')) return m;
      return Math.max(m, el.offsetTop + el.offsetHeight);
    }, 0);
    const limit = sec.clientHeight || 720;
    if (sec.scrollHeight > limit + 4 || contentBottom > limit + 2) over.push(i);
  });
  return over;
}

// ---------------------------------------------------------------- saving

let saveTimer = 0;
function saveSoon() {
  if (state.locked) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => sn.save(fullText(), previewText(state.text)), 120);
}

ui.editor.addEventListener('input', () => {
  state.text = ui.editor.value;
  scheduleRender();
  saveSoon();
});

// ---------------------------------------------------------------- caret and slide sync

function caretLine() {
  return ui.editor.value.slice(0, ui.editor.selectionStart).split('\n').length - 1;
}

function markCurrent(force = false) {
  const n = Math.min(slideAtLine(state.info, caretLine()), Math.max(0, state.rendered.slides.length - 1));
  if (n === state.current && !force) return;
  state.current = n;
  ui.slides.querySelectorAll('.slide').forEach((w, i) => w.classList.toggle('current', i === n));
  if (!force) ui.slides.children[n]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  ui.where.textContent = `Slide ${n + 1} of ${state.rendered.slides.length}`;
}

['keyup', 'click', 'focus'].forEach((ev) => ui.editor.addEventListener(ev, () => markCurrent()));
document.addEventListener('selectionchange', () => {
  if (document.activeElement === ui.editor) markCurrent();
});

function goToLine(line, { select = false } = {}) {
  const lines = ui.editor.value.split('\n');
  line = Math.max(0, Math.min(line, lines.length - 1));
  let pos = 0;
  for (let i = 0; i < line; i++) pos += lines[i].length + 1;
  const end = select ? pos + lines[line].length : pos;
  ui.editor.focus({ preventScroll: true });
  ui.editor.setSelectionRange(pos, end);
  // scroll the line near the top third of the editor
  const lh = parseFloat(getComputedStyle(ui.editor).lineHeight) || 20;
  ui.editor.scrollTop = Math.max(0, line * lh - ui.editor.clientHeight / 3);
  markCurrent();
}

ui.slides.addEventListener('click', (e) => {
  const wrap = e.target.closest('.slide');
  if (!wrap) return;
  const n = Number(wrap.dataset.index);
  if (ui.panes.dataset.mode === 'preview') return;
  const start = state.info.slideStarts[n] ?? 0;
  goToLine(firstContentLine(start));
});
ui.slides.addEventListener('dblclick', (e) => {
  const wrap = e.target.closest('.slide');
  if (wrap) present(Number(wrap.dataset.index));
});

function firstContentLine(start) {
  const lines = state.info.lines;
  let i = start;
  while (i < lines.length - 1 && !lines[i].trim()) i++;
  return i;
}

// ---------------------------------------------------------------- modes and split

function setMode(mode, remember = true) {
  if (!['edit', 'split', 'preview'].includes(mode)) mode = 'split';
  ui.panes.dataset.mode = mode;
  document.querySelectorAll('[data-mode]').forEach((b) => {
    if (b.tagName === 'BUTTON') b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
  });
  if (remember) sn.setPref('mode', mode);
  if (mode !== 'preview') ui.editor.focus({ preventScroll: true });
}
document.querySelectorAll('button[data-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));

function setSplit(ratio) {
  ui.panes.style.setProperty('--split', `${(ratio * 100).toFixed(1)}%`);
}

ui.gutter.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  ui.gutter.setPointerCapture(e.pointerId);
  const rect = ui.panes.getBoundingClientRect();
  const vertical = getComputedStyle(ui.panes).flexDirection === 'column';
  let ratio = 0.5;
  const move = (ev) => {
    ratio = vertical ? (ev.clientY - rect.top) / rect.height : (ev.clientX - rect.left) / rect.width;
    ratio = Math.max(0.2, Math.min(0.8, ratio));
    setSplit(ratio);
  };
  const up = () => {
    ui.gutter.removeEventListener('pointermove', move);
    ui.gutter.removeEventListener('pointerup', up);
    sn.setPref('split', ratio.toFixed(3));
  };
  ui.gutter.addEventListener('pointermove', move);
  ui.gutter.addEventListener('pointerup', up);
});
ui.gutter.addEventListener('dblclick', () => { setSplit(0.5); sn.setPref('split', '0.5'); });

// ---------------------------------------------------------------- inserting

function replaceRange(start, end, text, selStart = null, selEnd = null) {
  if (state.locked) return toast('This note is locked.');
  ui.editor.focus({ preventScroll: true });
  ui.editor.setSelectionRange(start, end);
  // execCommand keeps the browser's undo history; fall back if it's refused
  const ok = document.execCommand && document.execCommand('insertText', false, text);
  if (!ok) {
    ui.editor.setRangeText(text, start, end, 'end');
    ui.editor.dispatchEvent(new Event('input', { bubbles: true }));
  }
  if (selStart != null) ui.editor.setSelectionRange(start + selStart, start + (selEnd ?? selStart));
  markCurrent();
}

function insertSnippet(snip) {
  if (snip.where === 'picture') {
    pickPictures();
    return;
  }
  if (snip.where === 'starter') {
    if (ui.editor.value.trim()) return toast('The starter deck replaces everything, so it only works in an empty note.');
    replaceRange(0, ui.editor.value.length, STARTER);
    return;
  }
  // a pair of | marks the text to select after inserting
  let text = snip.text;
  let selA = null;
  let selB = null;
  const a = text.indexOf('|');
  if (a >= 0) {
    const b = text.indexOf('|', a + 1);
    text = text.slice(0, a) + text.slice(a + 1, b) + text.slice(b + 1);
    selA = a;
    selB = b - 1;
  }

  const value = ui.editor.value;
  if (snip.where === 'cursor') {
    const s = ui.editor.selectionStart;
    const e = ui.editor.selectionEnd;
    // block snippets start on their own line
    let prefix = '';
    if (text.includes('\n') && !text.startsWith('\n') && s > 0 && value[s - 1] !== '\n') prefix = '\n';
    replaceRange(s, e, prefix + text, selA != null ? selA + prefix.length : null, selB != null ? selB + prefix.length : null);
    return;
  }

  const info = analyse(value);
  let line;
  if (snip.where === 'global') {
    line = info.frontMatter ? info.frontMatter.end + 1 : 0;
  } else {
    line = info.slideStarts[slideAtLine(info, caretLine())] ?? 0;
    // skip blank lines and directives already at the top of the slide
    while (line < info.lines.length && !info.lines[line].trim()) line++;
  }
  let pos = 0;
  for (let i = 0; i < line && i < info.lines.length; i++) pos += info.lines[i].length + 1;
  pos = Math.min(pos, value.length);
  const needsLead = pos > 0 && value[pos - 1] !== '\n';
  const inserted = (needsLead ? '\n' : '') + text + '\n';
  replaceRange(pos, pos, inserted,
    selA != null ? selA + (needsLead ? 1 : 0) : inserted.length,
    selB != null ? selB + (needsLead ? 1 : 0) : inserted.length);
}

// Insert menu
for (const g of SNIPPETS) {
  const og = document.createElement('optgroup');
  og.label = g.group;
  for (const s of g.items) {
    const o = document.createElement('option');
    o.value = s.id;
    o.textContent = s.label;
    og.appendChild(o);
  }
  ui.insert.appendChild(og);
}
ui.insert.addEventListener('change', () => {
  const snip = SNIPPET_BY_ID[ui.insert.value];
  ui.insert.value = '';
  if (snip) insertSnippet(snip);
});
$('#new-slide').addEventListener('click', () => insertSnippet(SNIPPET_BY_ID.slide));

// Theme menu: built-in themes, your themes, and the theme manager
function buildThemeMenu() {
  ui.theme.innerHTML = '<option value="">Theme…</option>';
  const add = (parent, value, label) => {
    const o = document.createElement('option');
    o.value = value;
    o.textContent = label;
    parent.appendChild(o);
  };
  const builtIn = document.createElement('optgroup');
  builtIn.label = 'Built into Marp';
  THEMES.forEach((t) => add(builtIn, t, `Theme: ${t}`));
  ui.theme.appendChild(builtIn);
  const custom = state.customThemes.filter((t) => !isBuiltIn(t.name));
  if (custom.length) {
    const g = document.createElement('optgroup');
    g.label = 'Your themes';
    custom.forEach((t) => add(g, t.name, `Theme: ${t.name}`));
    ui.theme.appendChild(g);
  }
  add(ui.theme, '__manage', 'Manage themes…');
  syncThemeMenu();
}
buildThemeMenu();

function knownThemes() {
  return [...new Set([...THEMES, ...state.customThemes.map((t) => t.name)])];
}

ui.theme.addEventListener('change', () => {
  const t = ui.theme.value;
  if (t === '__manage') { syncThemeMenu(); openThemes(); return; }
  if (!t) return;
  const next = setFrontMatter(ui.editor.value, 'theme', t);
  replaceRange(0, ui.editor.value.length, next);
  syncThemeMenu();
});
function syncThemeMenu() {
  const t = state.info.frontMatter?.data.theme || 'default';
  const known = knownThemes().includes(t);
  ui.theme.value = known ? t : '';
  ui.theme.querySelector('option[value=""]').textContent = known ? 'Theme…' : `Theme: ${t} (custom)`;
}

// keyboard shortcuts in the editor
ui.editor.addEventListener('keydown', (e) => {
  const mod = e.metaKey || e.ctrlKey;
  if (mod && e.key === 'Enter') { e.preventDefault(); insertSnippet(SNIPPET_BY_ID.slide); }
  else if (mod && e.shiftKey && (e.key === 'P' || e.key === 'p')) { e.preventDefault(); present(state.current); }
  else if (mod && e.key === '/') { e.preventDefault(); insertSnippet(SNIPPET_BY_ID.note); }
});

// ---------------------------------------------------------------- checks

function refreshChecks() {
  state.issues = check(state.text, state.info, { overflow: state.overflow }, { knownThemes: knownThemes(), pictures: state.pictures });
  const warns = state.issues.filter((i) => i.level === 'warn').length;
  ui.checksCount.textContent = String(state.issues.length);
  ui.checksBtn.classList.toggle('has-warn', warns > 0);
  ui.checksBtn.classList.toggle('clean', state.issues.length === 0);
  ui.checksBtn.title = state.issues.length
    ? `${warns} warning${warns === 1 ? '' : 's'}, ${state.issues.length - warns} tip${state.issues.length - warns === 1 ? '' : 's'}`
    : 'No problems found';
  ui.slides.querySelectorAll('.slide').forEach((w, i) => w.classList.toggle('overflow', state.overflow.includes(i)));
  syncThemeMenu();
  if (!ui.checks.hidden) drawChecks();
}

function drawChecks() {
  ui.checksList.innerHTML = '';
  if (!state.issues.length) {
    ui.checksList.innerHTML = '<li class="none">No problems found.</li>';
    return;
  }
  for (const issue of state.issues) {
    const li = document.createElement('li');
    li.className = issue.level;
    li.innerHTML = `<button class="where">Slide ${issue.slide + 1} · line ${issue.line + 1}</button><span class="msg"></span>`;
    li.querySelector('.msg').textContent = issue.message;
    li.querySelector('.where').addEventListener('click', () => {
      if (ui.panes.dataset.mode === 'preview') setMode('split');
      goToLine(issue.line, { select: true });
      ui.slides.children[issue.slide]?.scrollIntoView({ block: 'nearest' });
    });
    if (issue.fix) {
      const fix = document.createElement('button');
      fix.className = 'fix';
      fix.textContent = { 'front-matter': 'Add it', themes: 'Add theme', 'remove-picture': 'Remove', pictures: 'Add picture' }[issue.fix.kind] || 'Fix';
      fix.addEventListener('click', () => applyFix(issue.fix));
      li.appendChild(fix);
    }
    ui.checksList.appendChild(li);
  }
}

function applyFix(fix) {
  const value = ui.editor.value;
  if (fix.kind === 'insert-blank') {
    const lines = value.split('\n');
    let pos = 0;
    for (let i = 0; i < fix.line; i++) pos += lines[i].length + 1;
    replaceRange(pos, pos, '\n');
  } else if (fix.kind === 'remove-picture') {
    removePicture(fix.name);
  } else if (fix.kind === 'pictures') {
    openPictures();
  } else if (fix.kind === 'themes') {
    openThemes(state.info.frontMatter?.data.theme);
  } else if (fix.kind === 'front-matter') {
    replaceRange(0, value.length, setFrontMatter(value, 'marp', 'true'));
  }
}

ui.checksBtn.addEventListener('click', () => {
  ui.checks.hidden = !ui.checks.hidden;
  ui.help.hidden = true;
  ui.themesPanel.hidden = true;
  ui.picturesPanel.hidden = true;
  if (!ui.checks.hidden) drawChecks();
});
$('#checks-close').addEventListener('click', () => { ui.checks.hidden = true; });

// ---------------------------------------------------------------- help

$('#help-btn').addEventListener('click', () => {
  ui.help.hidden = !ui.help.hidden;
  ui.checks.hidden = true;
  ui.themesPanel.hidden = true;
  ui.picturesPanel.hidden = true;
});
$('#help-close').addEventListener('click', () => { ui.help.hidden = true; });
$('#version').textContent = VERSION;

// ---------------------------------------------------------------- custom themes

function applyThemes(list, save = true) {
  state.customThemes = list;
  marp = makeMarp(list);
  if (save) sn.setPref(THEMES_PREF, list);
  buildThemeMenu();
  if (!ui.themesPanel.hidden) drawThemes();
  scheduleRender(0);
}

function openThemes(wanted) {
  ui.themesPanel.hidden = false;
  ui.picturesPanel.hidden = true;
  ui.checks.hidden = true;
  ui.help.hidden = true;
  themeMessage(wanted && !knownThemes().includes(wanted)
    ? `This deck uses “${wanted}”. Add that theme's CSS here: paste a link to the .css file, or the CSS itself.`
    : '');
  drawThemes();
}

function themeMessage(text, kind = 'info') {
  ui.themeMsg.textContent = text;
  ui.themeMsg.className = `theme-msg ${kind}`;
  ui.themeMsg.hidden = !text;
}

function drawThemes() {
  ui.themesList.innerHTML = '';
  if (!state.customThemes.length) {
    ui.themesList.innerHTML = '<li class="none">No custom themes yet.</li>';
    return;
  }
  const inUse = state.info.frontMatter?.data.theme;
  for (const t of state.customThemes) {
    const li = document.createElement('li');
    li.innerHTML = '<div class="t-main"><strong class="t-name"></strong><span class="t-src"></span></div><div class="t-actions"></div>';
    li.querySelector('.t-name').textContent = t.name + (t.name === inUse ? ' (this deck)' : '') + (isBuiltIn(t.name) ? ' · replaces built-in' : '');
    li.querySelector('.t-src').textContent = `${t.source ? 'From ' + t.source : 'Pasted CSS'} · ${(t.css.length / 1024).toFixed(1)} KB · ${new Date(t.updated).toLocaleDateString()}`;
    const actions = li.querySelector('.t-actions');
    const btn = (label, fn) => { const b = document.createElement('button'); b.className = 'tool'; b.textContent = label; b.addEventListener('click', fn); actions.appendChild(b); };
    if (t.name !== inUse) btn('Use', () => { ui.theme.value = t.name; ui.theme.dispatchEvent(new Event('change')); drawThemes(); });
    if (t.source) btn('Update', () => addFromUrl(t.source));
    btn('Remove', () => {
      applyThemes(state.customThemes.filter((x) => x.name !== t.name));
      themeMessage(`Removed “${t.name}”.`);
    });
    ui.themesList.appendChild(li);
  }
}

function storeTheme(css, source) {
  const { name } = validate(css, { tryAdd: (c) => new Marp().themeSet.add(c) });
  const existed = state.customThemes.some((t) => t.name === name);
  applyThemes(upsert(state.customThemes, { name, css, source, updated: Date.now() }));
  const using = state.info.frontMatter?.data.theme === name;
  themeMessage(`${existed ? 'Updated' : 'Added'} “${name}”.${using ? '' : ` To use it, pick it from the Theme menu or set “theme: ${name}” in the front matter.`}`, 'ok');
  return name;
}

async function addFromUrl(url) {
  url = (url || '').trim();
  if (!url) return themeMessage('Paste the address of a .css file first.', 'error');
  themeMessage('Downloading…');
  try {
    const { css, source } = await fetchTheme(url);
    storeTheme(css, source);
    ui.themeUrl.value = '';
  } catch (err) {
    themeMessage(err.message, 'error');
  }
}

$('#theme-add-url').addEventListener('click', () => addFromUrl(ui.themeUrl.value));
ui.themeUrl.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addFromUrl(ui.themeUrl.value); } });
$('#theme-add-css').addEventListener('click', () => {
  try {
    storeTheme(ui.themeCss.value, '');
    ui.themeCss.value = '';
  } catch (err) {
    themeMessage(err.message, 'error');
  }
});
$('#themes-close').addEventListener('click', () => { ui.themesPanel.hidden = true; });

// ---------------------------------------------------------------- pictures

function pickPictures() {
  if (state.locked) return toast('This note is locked.');
  ui.pictureInput.value = '';
  ui.pictureInput.click();
}

ui.pictureInput.addEventListener('change', () => addPictureFiles([...ui.pictureInput.files]));

// paste a picture straight into the editor
ui.editor.addEventListener('paste', (e) => {
  const files = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/'));
  if (!files.length) return;
  e.preventDefault();
  addPictureFiles(files);
});

// or drop picture files onto it
ui.editor.addEventListener('dragover', (e) => {
  if ([...(e.dataTransfer?.items || [])].some((i) => i.kind === 'file')) {
    e.preventDefault();
    ui.editor.classList.add('drop');
  }
});
ui.editor.addEventListener('dragleave', () => ui.editor.classList.remove('drop'));
ui.editor.addEventListener('drop', (e) => {
  const files = [...(e.dataTransfer?.files || [])].filter((f) => f.type.startsWith('image/'));
  ui.editor.classList.remove('drop');
  if (!files.length) return;
  e.preventDefault();
  addPictureFiles(files);
});

async function addPictureFiles(files) {
  if (state.locked) return toast('This note is locked.');
  if (!files.length) return;
  toast(files.length === 1 ? 'Adding the picture…' : `Adding ${files.length} pictures…`);
  const added = [];
  for (const file of files) {
    try {
      const pic = await fileToPicture(file);
      const name = nextName(state.pictures);
      state.pictures = [...state.pictures, { name, url: pic.url }];
      added.push({ name, bytes: bytesOf(pic.url) });
    } catch (err) {
      toast(err.message);
    }
  }
  if (!added.length) return;
  // insert a reference for each picture at the cursor; the first keyword is
  // selected so it can be typed over (bg, bg right:40%, w:600 …)
  const text = added.map((a) => `![w:800][${a.name}]`).join('\n\n');
  const s = ui.editor.selectionStart;
  const e = ui.editor.selectionEnd;
  const before = ui.editor.value.slice(0, s);
  const lead = s > 0 && !before.endsWith('\n') ? '\n\n' : '';
  replaceRange(s, e, lead + text + '\n', lead.length + 2, lead.length + 7);
  if (!ui.picturesPanel.hidden) drawPictures();
  const total = added.reduce((n, a) => n + a.bytes, 0);
  toast(`Added ${added.length === 1 ? 'the picture' : added.length + ' pictures'} (${formatBytes(total)}). Replace “w:800” with bg, bg right:40% or another size.`);
}

function removePicture(name) {
  state.pictures = state.pictures.filter((p) => p.name !== name);
  scheduleRender(0);
  saveSoon();
  if (!ui.picturesPanel.hidden) drawPictures();
}

function openPictures() {
  ui.picturesPanel.hidden = false;
  ui.checks.hidden = true;
  ui.help.hidden = true;
  ui.themesPanel.hidden = true;
  drawPictures();
}

function drawPictures() {
  const used = usedNames(state.text);
  const total = state.pictures.reduce((n, p) => n + bytesOf(p.url), 0);
  $('#pictures-total').textContent = state.pictures.length
    ? `${state.pictures.length} picture${state.pictures.length === 1 ? '' : 's'} · ${formatBytes(total)} in this note`
    : '';
  ui.picturesList.innerHTML = '';
  if (!state.pictures.length) {
    ui.picturesList.innerHTML = '<li class="none">No pictures in this note yet.</li>';
    return;
  }
  for (const p of state.pictures) {
    const li = document.createElement('li');
    const inUse = used.has(p.name.toLowerCase());
    li.innerHTML = '<img alt=""><div class="pic-main"><code class="pic-name"></code><span class="pic-meta"></span></div><div class="pic-actions"></div>';
    li.querySelector('img').src = p.url;
    li.querySelector('.pic-name').textContent = `[${p.name}]`;
    li.querySelector('.pic-meta').textContent = `${formatBytes(bytesOf(p.url))} · ${inUse ? 'used' : 'not used on any slide'}`;
    if (!inUse) li.classList.add('unused');
    const actions = li.querySelector('.pic-actions');
    const btn = (label, fn) => { const b = document.createElement('button'); b.className = 'tool'; b.textContent = label; b.addEventListener('click', fn); actions.appendChild(b); };
    btn('Insert', () => {
      const s = ui.editor.selectionStart;
      replaceRange(s, ui.editor.selectionEnd, `![w:800][${p.name}]`, 2, 7);
      drawPictures();
    });
    btn('Remove', () => {
      if (inUse && !confirmRemove(p.name)) return;
      removePicture(p.name);
    });
    ui.picturesList.appendChild(li);
  }
}

function confirmRemove(name) {
  try { return window.confirm(`[${name}] is used on a slide. Remove it anyway? That slide will show a broken picture.`); } catch { return true; }
}

ui.picturesBtn.addEventListener('click', () => {
  if (ui.picturesPanel.hidden) openPictures(); else ui.picturesPanel.hidden = true;
});
$('#pictures-add').addEventListener('click', pickPictures);
$('#pictures-close').addEventListener('click', () => { ui.picturesPanel.hidden = true; });

// ---------------------------------------------------------------- presenting
// Presenting runs the same player as an exported deck, in a frame over the
// editor: presenter view, swap and the second window all come with it.

function present(n = state.current) {
  if (!state.rendered.slides.length) return;
  const html = buildHtmlDeck({ title: deckTitle(), ...state.rendered, start: n, embedded: true });
  const frame = document.createElement('iframe');
  frame.id = 'present-frame';
  frame.title = 'Presentation';
  frame.setAttribute('allow', 'fullscreen');
  frame.srcdoc = html;
  ui.present.replaceChildren(frame);
  ui.present.hidden = false;
  ui.app.classList.add('presenting');
  state.presenting = n;
  frame.addEventListener('load', () => {
    // a private channel to the player (see runtime.js)
    const channel = new MessageChannel();
    channel.port1.onmessage = (e) => onPlayerMessage(e.data);
    frame.contentWindow.postMessage({ 'marp-slides': true, type: 'port' }, '*', [channel.port2]);
    try { frame.contentWindow.focus(); } catch { frame.focus(); }
  });
}

function endPresent(n = state.presenting) {
  ui.present.hidden = true;
  ui.present.replaceChildren();
  ui.app.classList.remove('presenting');
  state.presenting = -1;
  if (n >= 0 && ui.panes.dataset.mode !== 'preview') goToLine(firstContentLine(state.info.slideStarts[n] ?? 0));
}

function onPlayerMessage(m) {
  if (!m || m['marp-slides'] !== true) return;
  if (m.type === 'slide') state.presenting = m.n;
  if (m.type === 'exit') endPresent(m.n);
  if (m.type === 'want-window') {
    const html = buildHtmlDeck({ title: deckTitle(), ...state.rendered, start: m.n });
    download(fileName(deckTitle(), 'html'), 'text/html', html,
      'Saved the deck as an HTML file. Open it in your browser and press p for a second window. Inside Standard Notes there\u2019s room for one view at a time: press s to swap.');
  }
}

$('#present-btn').addEventListener('click', () => present(state.current));

// ---------------------------------------------------------------- export

function deckTitle() {
  const t = state.info.frontMatter?.data.title;
  if (t) return t;
  return previewText(state.text, 200).replace(/ · \d+ slides?$/, '') || 'Slides';
}

function download(name, type, content, message) {
  try {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    toast(message || `Saving ${name}. If no file appears, use one of the Copy options instead.`);
  } catch {
    toast('Downloads are blocked here. Use one of the Copy options instead.');
  }
}

async function copy(text, what) {
  try {
    await navigator.clipboard.writeText(text);
    toast(`${what} copied.`);
  } catch {
    // clipboard API refused (common in embedded frames): fall back to a selection copy
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    toast(ok ? `${what} copied.` : `Couldn't copy: this window doesn't allow it.`);
  }
}

function htmlDeck() {
  return buildHtmlDeck({ title: deckTitle(), ...state.rendered });
}

ui.exportSel.addEventListener('change', () => {
  const v = ui.exportSel.value;
  ui.exportSel.value = '';
  const title = deckTitle();
  if (v === 'md') download(fileName(title, 'md'), 'text/markdown', fullText());
  else if (v === 'html') download(fileName(title, 'html'), 'text/html', htmlDeck());
  else if (v === 'copy-md') copy(fullText(), 'Markdown');
  else if (v === 'copy-html') copy(htmlDeck(), 'HTML deck');
  else if (v === 'print') printDeck();
});

function printDeck() {
  const w = window.open('', '_blank');
  if (!w) return toast('Pop-ups are blocked here. Export › HTML deck, open it in a browser and print from there.');
  w.document.open();
  w.document.write(htmlDeck());
  w.document.close();
  setTimeout(() => { try { w.print(); } catch { /* user can print from the menu */ } }, 600);
}

// ---------------------------------------------------------------- misc

let toastTimer = 0;
function toast(msg) {
  ui.toast.textContent = msg;
  ui.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { ui.toast.hidden = true; }, 7000);
}

function escape(s) {
  return String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
}

if (window.matchMedia('(max-width: 640px)').matches) ui.app.classList.add('narrow');
