// The slide player: used inside exported HTML decks and for presenting
// inside the editor. Bundled separately and embedded as a string (build.mjs).
//
// Two views of the same deck:
//   audience   the slide, full window
//   presenter  current slide, next slide, speaker notes, timer and clock
// `p` opens the other view in a second window (for a second screen); the two
// windows stay on the same slide. `s` swaps the views: with two windows both
// switch, so the audience view can be moved to whichever screen is which.
//
// Keys: → ↓ Space PageDown next · ← ↑ PageUp previous · Home/End
//       p second window · s swap views · n notes (audience) · o overview
//       f fullscreen · t restart timer · Esc close overview / stop presenting
import { browser } from '@marp-team/marp-core/browser';

(function () {
  // The page as it arrived, to write into a second window.
  const SOURCE = '<!DOCTYPE html>\n' + document.documentElement.outerHTML;
  const TAG = 'marp-slides';

  const $ = (id) => document.getElementById(id);
  const config = JSON.parse($('deck-config')?.textContent || '{}');
  const notes = JSON.parse($('deck-notes')?.textContent || '[]');
  const deck = document.querySelector('.deck');
  const slides = [...deck.querySelectorAll(':scope > .marpit')];
  const embedded = window.parent !== window;

  let current = 0;
  let role = /:presenter$/.test(window.name) ? 'presenter' : (config.role === 'presenter' ? 'presenter' : 'audience');
  let partner = window.opener && window.name.startsWith(TAG + ':') ? window.opener : null;

  try { browser(deck); } catch { /* fitting helpers unavailable */ }

  // ------------------------------------------------------------ messaging

  function send(win, msg) {
    try { win?.postMessage({ [TAG]: true, ...msg }, '*'); } catch { /* window gone */ }
  }

  // When presenting inside the editor, the editor hands over a private
  // MessageChannel port; talking to it over window.postMessage would also
  // reach the Standard Notes relay, which can't handle these messages.
  let editorPort = null;
  function toEditor(msg) {
    try { editorPort?.postMessage({ [TAG]: true, ...msg }); } catch { /* closed */ }
  }

  window.addEventListener('message', (e) => {
    const m = e.data;
    if (!m || m[TAG] !== true) return;
    if (m.type === 'port' && embedded && e.source === window.parent && e.ports[0]) {
      editorPort = e.ports[0];
      toEditor({ type: 'slide', n: current });
      return;
    }
    if (m.type === 'hello') {
      partner = e.source;
      send(partner, { type: 'goto', n: current });
      updatePartnerUi();
    } else if (e.source !== partner) {
      return;
    } else if (m.type === 'goto') {
      show(m.n, { quiet: true });
    } else if (m.type === 'swap') {
      setRole(role === 'audience' ? 'presenter' : 'audience');
    } else if (m.type === 'bye') {
      partner = null;
      updatePartnerUi();
    }
  });

  window.addEventListener('beforeunload', () => send(partner, { type: 'bye' }));
  if (partner) send(partner, { type: 'hello' });

  // ------------------------------------------------------------ slides

  function show(n, { quiet = false } = {}) {
    current = Math.max(0, Math.min(slides.length - 1, n));
    slides.forEach((s, i) => s.classList.toggle('on', i === current));
    $('counter').textContent = `${current + 1} / ${slides.length}`;
    $('p-counter').textContent = `Slide ${current + 1} of ${slides.length}`;
    $('notes').textContent = (notes[current] || []).join('\n\n') || 'No notes for this slide.';
    const next = slides[current + 1];
    $('next-slide').innerHTML = next ? next.innerHTML : '<div class="end">End of the deck</div>';
    if (!embedded && location.protocol !== 'about:') {
      try { history.replaceState(null, '', `#${current + 1}`); } catch { /* sandboxed */ }
    }
    if (!quiet) send(partner, { type: 'goto', n: current });
    if (embedded) toEditor({ type: 'slide', n: current });
    startTimer();
  }

  function setRole(r) {
    role = r;
    document.body.classList.toggle('presenter', r === 'presenter');
    document.body.classList.toggle('audience', r !== 'presenter');
    $('btn-swap').title = r === 'presenter' ? 'Show the audience view here (s)' : 'Show the presenter view here (s)';
  }

  function swap() {
    setRole(role === 'audience' ? 'presenter' : 'audience');
    send(partner, { type: 'swap' });
  }

  function updatePartnerUi() {
    const open = !!partner && !partner.closed;
    $('btn-window').textContent = open ? 'Second window ✓' : 'Second window';
    $('btn-window').title = open ? 'The second window is open (p to bring it forward)' : 'Open the other view in a new window, for a second screen (p)';
  }

  // ------------------------------------------------------------ second window

  function openPartner() {
    if (partner && !partner.closed) { try { partner.focus(); } catch { /* ignore */ } return; }
    if (embedded) {
      // Inside the editor, the app's sandbox stops a second window from being
      // set up, so ask the editor to save this deck as a file to open in a browser.
      toEditor({ type: 'want-window', n: current });
      return;
    }
    const other = role === 'audience' ? 'presenter' : 'audience';
    let w = null;
    try { w = window.open('', `${TAG}:${other}`, 'popup,width=1200,height=760'); } catch { w = null; }
    if (!w) {
      toast(embedded
        ? 'This app doesn’t allow a second window. Use Export › HTML deck, open the file in your browser, then press p.'
        : 'Your browser blocked the new window. Allow pop-ups for this page, then press p again.');
      return;
    }
    try {
      w.document.open();
      w.document.write(SOURCE);
      w.document.close();
    } catch {
      try { w.close(); } catch { /* ignore */ }
      toast('Couldn’t set up the second window here. Use Export › HTML deck and open it in your browser.');
      return;
    }
    partner = w;
    updatePartnerUi();
    toast(other === 'presenter'
      ? 'Presenter view opened in a new window. Keep this one on the projector; press s in either window to swap.'
      : 'Audience view opened in a new window. Drag it to the projector and press f there; press s to swap.');
  }

  // ------------------------------------------------------------ timer and clock

  let started = 0;
  let pausedAt = 0;
  function startTimer() { if (!started) started = Date.now(); }
  function resetTimer() { started = Date.now(); pausedAt = 0; tick(); }
  function togglePause() {
    if (!started) { startTimer(); return; }
    if (pausedAt) { started += Date.now() - pausedAt; pausedAt = 0; }
    else pausedAt = Date.now();
    tick();
  }
  function tick() {
    const now = pausedAt || Date.now();
    const s = started ? Math.floor((now - started) / 1000) : 0;
    const hh = Math.floor(s / 3600);
    const mm = String(Math.floor(s / 60) % 60).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    $('timer').textContent = hh ? `${hh}:${mm}:${ss}` : `${mm}:${ss}`;
    $('timer').classList.toggle('paused', !!pausedAt);
    $('clock').textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  setInterval(tick, 1000);

  // ------------------------------------------------------------ controls

  function overview(on) { document.body.classList.toggle('overview', on); }

  function fullscreen() {
    if (document.fullscreenElement) { document.exitFullscreen().catch(() => {}); return; }
    const p = document.documentElement.requestFullscreen?.();
    if (!p) return toast('Fullscreen isn’t available here.');
    p.catch(() => toast(embedded
      ? 'Fullscreen isn’t allowed inside the app. Use Export › HTML deck and open it in your browser.'
      : 'Fullscreen was refused by the browser.'));
  }

  function exit() {
    if (embedded) toEditor({ type: 'exit', n: current });
  }

  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    if (document.body.classList.contains('overview')) {
      if (k === 'Escape' || k === 'o') { overview(false); e.preventDefault(); }
      return;
    }
    if (['ArrowRight', 'ArrowDown', ' ', 'PageDown', 'Enter'].includes(k)) show(current + 1);
    else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(k)) show(current - 1);
    else if (k === 'Home') show(0);
    else if (k === 'End') show(slides.length - 1);
    else if (k === 'f') fullscreen();
    else if (k === 'n') document.body.classList.toggle('show-notes');
    else if (k === 'o') overview(true);
    else if (k === 'p') openPartner();
    else if (k === 's') swap();
    else if (k === 't') resetTimer();
    else if (k === 'Escape') { if (!document.fullscreenElement) exit(); else return; }
    else return;
    e.preventDefault();
  });

  deck.addEventListener('click', (e) => {
    if (document.body.classList.contains('overview')) {
      const s = e.target.closest('.marpit');
      if (s) { show(slides.indexOf(s)); overview(false); }
      return;
    }
    if (e.target.closest('a')) return;
    const r = deck.getBoundingClientRect();
    show(current + (e.clientX < r.left + r.width / 3 ? -1 : 1));
  });
  $('next-box').addEventListener('click', () => show(current + 1));

  const on = (id, fn) => $(id).addEventListener('click', fn);
  on('btn-prev', () => show(current - 1));
  on('btn-next', () => show(current + 1));
  on('btn-notes', () => document.body.classList.toggle('show-notes'));
  on('btn-full', fullscreen);
  on('btn-over', () => overview(!document.body.classList.contains('overview')));
  on('btn-window', openPartner);
  on('btn-swap', swap);
  on('btn-exit', exit);
  on('timer', togglePause);
  on('btn-reset', resetTimer);
  if (!embedded) $('btn-exit').hidden = true;

  let toastTimer = 0;
  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 6000);
  }

  // ------------------------------------------------------------ start

  setRole(role);
  updatePartnerUi();
  tick();
  const fromHash = parseInt(location.hash.slice(1), 10);
  const start = Number.isFinite(config.start) ? config.start : (Number.isFinite(fromHash) ? fromHash - 1 : 0);
  show(start, { quiet: !!partner });
  started = 0; // the timer starts on the first move, not on opening
  tick();
  if (embedded) { try { window.focus(); } catch { /* ignore */ } }
})();
