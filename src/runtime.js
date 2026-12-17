// The slide player inside an exported HTML deck. Bundled separately and
// embedded as a string in the editor (see build.mjs).
//
// Keys: → ↓ Space PageDown next · ← ↑ PageUp previous · Home/End
//       f fullscreen · n speaker notes · o overview · Esc close overview
import { browser } from '@marp-team/marp-core/browser';

(function () {
  const slides = [...document.querySelectorAll('.deck > .marpit')];
  const notes = JSON.parse(document.getElementById('deck-notes')?.textContent || '[]');
  const notesBox = document.getElementById('notes');
  const counter = document.getElementById('counter');
  let current = 0;

  try { browser(document.querySelector('.deck')); } catch { /* fitting helpers unavailable */ }

  function show(n) {
    current = Math.max(0, Math.min(slides.length - 1, n));
    slides.forEach((s, i) => s.classList.toggle('on', i === current));
    counter.textContent = `${current + 1} / ${slides.length}`;
    notesBox.textContent = (notes[current] || []).join('\n\n') || 'No notes for this slide.';
    if (location.hash !== `#${current + 1}`) history.replaceState(null, '', `#${current + 1}`);
  }

  function overview(on) {
    document.body.classList.toggle('overview', on);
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
    else if (k === 'f') toggleFullscreen();
    else if (k === 'n') document.body.classList.toggle('show-notes');
    else if (k === 'o') overview(true);
    else return;
    e.preventDefault();
  });

  document.querySelector('.deck').addEventListener('click', (e) => {
    if (document.body.classList.contains('overview')) {
      const s = e.target.closest('.marpit');
      if (s) { show(slides.indexOf(s)); overview(false); }
      return;
    }
    if (e.target.closest('a')) return;
    show(current + (e.clientX < window.innerWidth / 3 ? -1 : 1));
  });

  document.getElementById('btn-prev').onclick = () => show(current - 1);
  document.getElementById('btn-next').onclick = () => show(current + 1);
  document.getElementById('btn-notes').onclick = () => document.body.classList.toggle('show-notes');
  document.getElementById('btn-full').onclick = toggleFullscreen;
  document.getElementById('btn-over').onclick = () => overview(!document.body.classList.contains('overview'));

  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.().catch(() => {});
  }

  const fromHash = parseInt(location.hash.slice(1), 10);
  show(Number.isFinite(fromHash) ? fromHash - 1 : 0);
})();
