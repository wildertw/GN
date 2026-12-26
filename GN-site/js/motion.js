// Site motion (everything outside the Trophy Room, which has its own).
//
// House rules, so the page never depends on any of this:
// - The page draws its finished state first. These functions only play on top
//   of it, and every caller checks that window.GNMotion exists.
// - Nothing here writes text or numbers. What is on screen is always the real
//   figure, and a screen reader never hears anything change.
// - Each effect plays once, only while it can be seen, and is dropped at once
//   if the visitor asks for reduced motion or prints the page.
(function () {
  'use strict';

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const EASE = 'cubic-bezier(0.2, 0, 0, 1)';
  const running = new Set(); // Animations playing now, or held at their first frame
  const waiting = new Set(); // effects waiting to be scrolled into view

  function ok() {
    return !reduce.matches && 'IntersectionObserver' in window && typeof Element.prototype.animate === 'function';
  }
  function shown(el) { return !!el && el.getClientRects().length > 0; }

  // Element.animate that cleans up after itself: nothing is left on the
  // element when it ends or is cancelled.
  function run(el, frames, opts) {
    const a = el.animate(frames, Object.assign({ easing: EASE, fill: 'backwards' }, opts));
    running.add(a);
    a.onfinish = a.oncancel = () => running.delete(a);
    return a;
  }

  // Calls play() the first time `el` is on screen. Animations passed in `held`
  // are paused on their first frame until then, so nothing flashes.
  function once(el, play, held, threshold) {
    waiting.forEach(w => { if (!w.el.isConnected) w.drop(); }); // redrawn since
    held = held || [];
    held.forEach(a => a.pause());
    const io = new IntersectionObserver(entries => {
      if (!entries.some(e => e.isIntersecting)) return;
      stop();
      if (!ok()) { held.forEach(a => a.cancel()); return; }
      held.forEach(a => a.play());
      if (play) play();
    }, { threshold: threshold || 0 });
    const stop = () => { io.disconnect(); waiting.delete(item); };
    const item = { el, drop: () => { stop(); held.forEach(a => a.cancel()); } };
    waiting.add(item);
    io.observe(el);
    return item;
  }

  // Straight to the finished page.
  function settle() {
    waiting.forEach(w => w.drop());
    running.forEach(a => a.cancel());
    document.dispatchEvent(new Event('gn:settle'));
  }
  reduce.addEventListener('change', () => { if (reduce.matches) settle(); });
  window.addEventListener('beforeprint', settle);

  const M = window.GNMotion = { ok, once, run };

  // ===== Page and tab changes =====
  // A quick settle when the content is swapped. Tabs come in from the side
  // you moved toward; whole pages come up slightly. Everything is readable
  // and clickable from the first frame.
  M.swap = function (el, dir) {
    if (!el || !ok() || !shown(el)) return;
    const page = el.closest('.page');
    if (page && page !== el && page.getAnimations({ subtree: true }).some(a => a.id === 'gn-swap')) return;
    const from = dir ? 'translateX(' + (dir > 0 ? 12 : -12) + 'px)' : 'translateY(6px)';
    run(el, [{ opacity: 0.3, transform: from }, { opacity: 1, transform: 'none' }], { duration: 180, id: 'gn-swap' });
  };
  M.page = function (page) {
    if (!page || page.id === 'page-trophyroom') return; // the Trophy Room runs its own show
    M.swap(page.firstElementChild);
  };
  // Box score pop-up: the backdrop fades while the card rises into place.
  M.modal = function (overlay) {
    if (!overlay || !ok() || !shown(overlay)) return;
    run(overlay, [{ opacity: 0 }, { opacity: 1 }], { duration: 150 });
    if (overlay.firstElementChild) run(overlay.firstElementChild, [{ transform: 'translateY(16px) scale(0.98)' }, { transform: 'none' }], { duration: 200 });
  };
  // ===== end: page and tab changes =====


  // ===== Seasons and sorts: rows move to their new place =====
  // ===== end: rows move to their new place =====


  // ===== Scoreboard: scores flip over =====
  // ===== end: scoreboard =====


  // ===== Charts: bars and lines grow when you reach them =====
  // ===== end: charts =====


  // ===== Versus: tug-of-war bar =====
  // ===== end: versus =====


  // ===== Home: light across the trophy plaque =====
  // ===== end: plaque light =====
})();
