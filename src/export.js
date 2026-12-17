// Build a self-contained HTML deck: Marp's CSS, every slide, the speaker
// notes, and the small player from runtime.js. It opens in any browser with
// no internet connection (unless the slides link to online images).

/* global __EXPORT_RUNTIME__ */
const RUNTIME = typeof __EXPORT_RUNTIME__ !== 'undefined' ? __EXPORT_RUNTIME__ : '';

const PLAYER_CSS = `
html, body { margin: 0; height: 100%; background: #000; overflow: hidden; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; }
.deck { position: fixed; inset: 0; }
.deck > .marpit { position: absolute; inset: 0; display: none; }
.deck > .marpit.on { display: block; }
.deck > .marpit > svg { display: block; width: 100%; height: 100%; }

#bar { position: fixed; left: 50%; bottom: 14px; transform: translateX(-50%); display: flex; gap: 4px; align-items: center;
  background: rgba(20,20,20,.78); color: #fff; border-radius: 999px; padding: 5px 10px; opacity: 0; transition: opacity .2s;
  z-index: 10; white-space: nowrap; }
body.audience:hover #bar, #bar:focus-within { opacity: 1; }
#bar button { background: none; border: 0; color: #fff; font: inherit; font-size: 13px; padding: 5px 9px; border-radius: 6px; cursor: pointer; }
#bar button:hover { background: rgba(255,255,255,.18); }
#bar button[hidden] { display: none; }
#counter { font-size: 13px; padding: 0 6px; font-variant-numeric: tabular-nums; }

#notes { display: none; position: fixed; left: 0; right: 0; bottom: 0; max-height: 34%; overflow: auto; box-sizing: border-box;
  background: rgba(10,10,10,.92); color: #eee; font-size: 18px; line-height: 1.5; padding: 16px 24px 60px; white-space: pre-wrap; z-index: 5; }
body.audience.show-notes #notes { display: block; }
#pbar, #next-box { display: none; }

/* presenter view */
body.presenter { background: #15171a; color: #e8e8e8; }
body.presenter #pbar { display: flex; position: fixed; top: 0; left: 0; right: 0; height: 52px; align-items: center; gap: 18px;
  padding: 0 18px; box-sizing: border-box; border-bottom: 1px solid #2a2d33; font-size: 15px; }
#pbar .grow { flex: 1; }
#timer { font-size: 26px; font-weight: 600; font-variant-numeric: tabular-nums; cursor: pointer; background: none; border: 0; color: inherit; padding: 0; }
#timer.paused { color: #e8a33a; }
#clock { font-variant-numeric: tabular-nums; color: #aaa; }
#pbar button.small { background: #2a2d33; border: 0; color: #ddd; font: inherit; font-size: 12px; padding: 4px 10px; border-radius: 6px; cursor: pointer; }
body.presenter .deck { top: 66px; left: 16px; bottom: 70px; right: auto; width: calc(62% - 24px); }
body.presenter #next-box { display: flex; flex-direction: column; position: fixed; top: 66px; right: 16px; width: calc(38% - 24px);
  height: calc((38vw - 24px) * 9 / 16 + 26px); cursor: pointer; }
#next-box .label, #notes-label { font-size: 12px; text-transform: uppercase; letter-spacing: .06em; color: #9aa0a6; margin: 0 0 6px; }
#next-slide { flex: 1; position: relative; min-height: 0; }
#next-slide > svg { display: block; width: 100%; height: 100%; }
#next-slide .end { display: flex; height: 100%; align-items: center; justify-content: center; border: 1px dashed #444; color: #888; }
#notes-label { display: none; }
body.presenter #notes-label { display: block; position: fixed; right: 16px; width: calc(38% - 24px);
  top: calc(66px + (38vw - 24px) * 9 / 16 + 44px); }
body.presenter #notes { display: block; left: auto; right: 16px; width: calc(38% - 24px); top: calc(66px + (38vw - 24px) * 9 / 16 + 66px);
  bottom: 70px; max-height: none; background: #1d2024; border-radius: 8px; font-size: 20px; padding: 14px 16px; }
body.presenter #bar { opacity: 1; bottom: 16px; }

body.overview { overflow: auto; background: #222; }
body.overview .deck { position: static; display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 14px; padding: 16px; width: auto; }
body.overview .deck > .marpit { position: relative; display: block; cursor: pointer; outline: 2px solid transparent; aspect-ratio: 16 / 9; }
body.overview .deck > .marpit.on { outline-color: #e8833a; }
body.overview #bar { opacity: 1; }
body.overview #next-box, body.overview #notes, body.overview #notes-label { display: none !important; }

#toast { position: fixed; left: 50%; top: 18px; transform: translateX(-50%); max-width: 80%; z-index: 20; background: #222; color: #fff;
  padding: 10px 16px; border-radius: 8px; box-shadow: 0 6px 20px rgba(0,0,0,.4); line-height: 1.4; font-size: 14px; }
#toast[hidden] { display: none; }

@media print {
  html, body { overflow: visible; height: auto; background: #fff; }
  #bar, #notes, #pbar, #next-box, #notes-label, #toast { display: none !important; }
  .deck { position: static; }
  .deck > .marpit { position: relative; display: block; aspect-ratio: 16 / 9; page-break-after: always; break-after: page; }
}
`;

export function buildHtmlDeck({ title, css, slides, comments, start = null, embedded = false }) {
  const body = slides.map((s) => `<div class="marpit">${s}</div>`).join('\n');
  const json = (v) => JSON.stringify(v).replace(/</g, '\\u003c');
  const config = { start, embedded };
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>${css}</style>
<style>${PLAYER_CSS}</style>
</head>
<body class="audience">
<div id="pbar">
  <span id="p-counter"></span>
  <span class="grow"></span>
  <button id="timer" title="Click to pause or resume">00:00</button>
  <button id="btn-reset" class="small" title="Restart the timer (t)">Restart timer</button>
  <span id="clock"></span>
</div>
<div class="deck">
${body}
</div>
<div id="next-box" title="Click for the next slide"><div class="label">Next</div><div id="next-slide"></div></div>
<div id="notes-label">Notes</div>
<div id="notes" aria-live="polite"></div>
<div id="bar" role="toolbar" aria-label="Slide controls">
  <button id="btn-prev" title="Previous (←)">◀</button>
  <span id="counter"></span>
  <button id="btn-next" title="Next (→)">▶</button>
  <button id="btn-over" title="All slides (o)">▦</button>
  <button id="btn-notes" title="Speaker notes (n)">Notes</button>
  <button id="btn-window">Second window</button>
  <button id="btn-swap">Swap</button>
  <button id="btn-full" title="Fullscreen (f)">⛶</button>
  <button id="btn-exit" title="Stop presenting (Esc)">Done</button>
</div>
<div id="toast" role="status" hidden></div>
<script type="application/json" id="deck-notes">${json(comments || [])}</script>
<script type="application/json" id="deck-config">${json(config)}</script>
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
