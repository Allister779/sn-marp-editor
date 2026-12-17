// Build a self-contained HTML deck: Marp's CSS, every slide, the speaker
// notes, and the small player from runtime.js. It opens in any browser with
// no internet connection (unless the slides link to online images).

/* global __EXPORT_RUNTIME__ */
const RUNTIME = typeof __EXPORT_RUNTIME__ !== 'undefined' ? __EXPORT_RUNTIME__ : '';

const PLAYER_CSS = `
html, body { margin: 0; height: 100%; background: #000; overflow: hidden; font-family: system-ui, sans-serif; }
.deck > .marpit { position: fixed; inset: 0; display: none; }
.deck > .marpit.on { display: block; }
.deck > .marpit > svg { display: block; width: 100%; height: 100%; }
#bar { position: fixed; left: 50%; bottom: 14px; transform: translateX(-50%); display: flex; gap: 6px; align-items: center;
  background: rgba(20,20,20,.72); color: #fff; border-radius: 999px; padding: 6px 10px; opacity: 0; transition: opacity .2s; z-index: 5; }
body:hover #bar, #bar:focus-within { opacity: 1; }
#bar button { background: none; border: 0; color: #fff; font: inherit; font-size: 14px; padding: 4px 8px; border-radius: 6px; cursor: pointer; }
#bar button:hover { background: rgba(255,255,255,.18); }
#counter { font-size: 13px; padding: 0 6px; font-variant-numeric: tabular-nums; }
#notes { display: none; position: fixed; left: 0; right: 0; bottom: 0; max-height: 34%; overflow: auto; box-sizing: border-box;
  background: rgba(10,10,10,.9); color: #eee; font-size: 18px; line-height: 1.5; padding: 16px 24px 56px; white-space: pre-wrap; z-index: 4; }
body.show-notes #notes { display: block; }
body.overview { overflow: auto; background: #222; }
body.overview .deck { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 14px; padding: 16px; }
body.overview .deck > .marpit { position: static; display: block; cursor: pointer; outline: 2px solid transparent; }
body.overview .deck > .marpit.on { outline-color: #e8833a; }
body.overview .deck > .marpit > svg { height: auto; }
body.overview #bar { opacity: 1; }
@media print {
  html, body { overflow: visible; height: auto; background: #fff; }
  #bar, #notes { display: none !important; }
  .deck > .marpit { position: static; display: block; page-break-after: always; break-after: page; }
}
`;

export function buildHtmlDeck({ title, css, slides, comments }) {
  const body = slides.map((s) => `<div class="marpit">${s}</div>`).join('\n');
  const notes = JSON.stringify(comments || []).replace(/</g, '\\u003c');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>${css}</style>
<style>${PLAYER_CSS}</style>
</head>
<body>
<div class="deck">
${body}
</div>
<div id="notes" aria-live="polite"></div>
<div id="bar" role="toolbar" aria-label="Slide controls">
  <button id="btn-prev" title="Previous (←)">◀</button>
  <span id="counter"></span>
  <button id="btn-next" title="Next (→)">▶</button>
  <button id="btn-over" title="All slides (o)">▦</button>
  <button id="btn-notes" title="Speaker notes (n)">Notes</button>
  <button id="btn-full" title="Fullscreen (f)">⛶</button>
</div>
<script type="application/json" id="deck-notes">${notes}</script>
<script>${RUNTIME.replace(/<\/script/gi, '<\\/script')}</script>
</body>
</html>
`;
}

export function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function fileName(title, ext) {
  const base = (title || 'slides').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'slides';
  return `${base}.${ext}`;
}
