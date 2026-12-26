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

  // Calls play() the first time `threshold` of the height of `el` is on screen,
  // or of the screen itself when that is shorter, so a small or zoomed-in window
  // always gets there. Animations passed in `held` are paused on their first
  // frame until then, so nothing flashes.
  function once(el, play, held, threshold) {
    waiting.forEach(w => { if (w.el === el || !w.el.isConnected) w.drop(); }); // redrawn since
    held = held || [];
    held.forEach(a => a.pause());
    const io = new IntersectionObserver(entries => {
      const need = b => (threshold || 0) * Math.min(b.height, window.innerHeight);
      if (!entries.some(e => e.isIntersecting && e.intersectionRect.height >= need(e.boundingClientRect))) return;
      stop();
      if (!ok()) { held.forEach(a => a.cancel()); return; }
      held.forEach(a => a.play());
      if (play) play();
    }, { threshold: Array.from({ length: 21 }, (_, i) => i / 20) });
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
  // Call before redrawing a list, then call the returned function after. Rows
  // for the same manager slide from the old spot to the new one, so you can
  // see who climbed and who fell. The new numbers are in place immediately.
  // They land from the top down, and carry a solid backing so two rows
  // passing each other stay readable.
  M.reorder = function (box, rowSel, keyOf) {
    if (!box || !ok() || !shown(box)) return function () {};
    const rows = () => [...box.querySelectorAll(rowSel)];
    const before = new Map(rows().map(r => [keyOf(r), r.getBoundingClientRect()]));
    return function () {
      const now = rows().map(r => ({ el: r, at: r.getBoundingClientRect(), was: before.get(keyOf(r)) }));
      if (!now.length) return;
      // Never start a row below the end of the list, which would make its box scroll.
      const end = Math.max(...now.map(r => r.at.bottom));
      const onScreen = b => b.bottom > 0 && b.top < window.innerHeight;
      let order = 0;
      now.forEach(({ el, at, was }) => {
        if (!was) {
          if (onScreen(at)) run(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
          return;
        }
        const dx = was.left - at.left, dy = Math.min(was.top, end - at.height) - at.top;
        if ((Math.abs(dx) < 1 && Math.abs(dy) < 1) || !(onScreen(at) || onScreen(was))) return;
        const backing = el.tagName === 'TR' ? { backgroundColor: 'var(--bg)' } : {};
        run(el, [
          { transform: 'translate(' + dx + 'px,' + dy + 'px)', ...backing },
          { transform: 'none', ...backing }
        ], { duration: 420, delay: Math.min(order++ * 18, 180), easing: 'cubic-bezier(0.3, 0, 0.1, 1)' });
      });
    };
  };
  // ===== end: rows move to their new place =====


  // ===== Scoreboard: scores flip over =====
  // Like the cards on an old manual scoreboard: each game's scores flip up
  // into place, then the week's top score is tagged. The score is the real
  // one from the start; it only turns to face you. No counting.
  // games: one element per game, holding .gn-score and maybe .gn-topscore.
  M.scoreboard = function (box, games) {
    if (!box || !ok() || !games.length) return;
    const held = [];
    const gap = Math.min(40, 200 / games.length);
    games.forEach((game, i) => {
      game.querySelectorAll('.gn-score').forEach((s, side) => {
        held.push(run(s, [
          { transform: 'perspective(240px) rotateX(-90deg)', opacity: 0 },
          { transform: 'perspective(240px) rotateX(0deg)', opacity: 1 }
        ], { duration: 260, delay: i * gap + side * 40 }));
      });
      const tag = game.querySelector('.gn-topscore');
      if (tag) held.push(run(tag, [{ opacity: 0, transform: 'scale(1.35)' }, { opacity: 1, transform: 'none' }], { duration: 200, delay: games.length * gap + 200 }));
    });
    once(box, null, held, 0.2);
  };
  // ===== end: scoreboard =====


  // ===== Charts: bars and lines grow when you reach them =====
  // Chart.js plays its grow-in as soon as a chart is made, which on this site
  // is usually off screen or on a hidden tab. Hold it until it can be seen.
  if (window.Chart) {
    // Keep every key Chart.js ships with: it only passes on the options listed
    // here, and without `type` a color change on hover throws and stops all charts.
    const grow = Object.assign({}, Chart.defaults.animation, { duration: 700 });
    const setCharts = () => { Chart.defaults.animation = reduce.matches ? false : grow; };
    setCharts();
    reduce.addEventListener('change', setCharts);

    const inView = el => {
      const r = el.getBoundingClientRect();
      return shown(el) && r.top < window.innerHeight * 0.8 && r.bottom > 0;
    };
    Chart.register({
      id: 'gnGrowInView',
      afterInit(chart) {
        const canvas = chart.canvas;
        if (!canvas || !ok() || inView(canvas)) return;
        const held = run(canvas, [{ opacity: 0 }, { opacity: 1 }], { duration: 150 });
        chart.$gnWait = once(canvas, () => {
          // Two frames, so a chart from a hidden tab has been sized first.
          requestAnimationFrame(() => requestAnimationFrame(() => {
            if (!chart.canvas) return; // replaced meanwhile
            chart.reset();
            chart.update();
          }));
        }, [held], 0.25);
      },
      afterDestroy(chart) { if (chart.$gnWait) chart.$gnWait.drop(); }
    });
  }
  // ===== end: charts =====


  // ===== Versus: tug-of-war bar =====
  // Starts level and gets pulled to the real share of wins. Both halves are
  // scaled from their outside ends, so the join always meets.
  M.tug = function (bar) {
    if (!bar || !ok() || bar.children.length !== 2) return;
    const [left, right] = bar.children;
    const share = parseFloat(left.style.width);
    if (!(share > 0 && share < 100)) return;
    const pull = (el, pct, origin) => run(el, [
      { transform: 'scaleX(' + 50 / pct + ')', transformOrigin: origin },
      { transform: 'scaleX(1)', transformOrigin: origin }
    ], { duration: 600, delay: 120 });
    once(bar, null, [pull(left, share, 'left'), pull(right, 100 - share, 'right')], 1);
  };
  // ===== end: versus =====


  // ===== Home: light across the trophy plaque =====
  // The hero photo is the engraved plate on the league trophy, darkened so the
  // title reads. Once per visit to the page, a light passes over it and picks
  // out the engraving. It is a brighter copy of the photo seen through a soft
  // round window; the window slides one way and the photo slides back.
  M.plaque = function (hero) {
    const photo = hero && hero.querySelector('.hero-bg');
    if (!photo || !ok()) return;
    const go = () => once(hero, () => {
      const light = document.createElement('div');
      light.className = 'hero-light';
      light.setAttribute('aria-hidden', 'true');
      const copy = photo.cloneNode();
      copy.removeAttribute('fetchpriority');
      light.appendChild(copy);
      photo.after(light);
      const w = hero.clientWidth, size = light.offsetWidth;
      const from = w * 0.3 - size / 2, to = w * 0.62 - size / 2; // the plate, not the wall beside it
      copy.style.width = w + 'px';
      const opts = { duration: 2200, delay: 300, easing: 'cubic-bezier(0.45, 0, 0.55, 1)', fill: 'both' };
      const slide = run(light, [{ transform: 'translateX(' + from + 'px)' }, { transform: 'translateX(' + to + 'px)' }], opts);
      run(light, [{ opacity: 0 }, { opacity: 1, offset: 0.35 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }], opts);
      run(copy, [{ transform: 'translateX(' + -from + 'px)' }, { transform: 'translateX(' + -to + 'px)' }], opts);
      const done = () => light.remove();
      slide.addEventListener('finish', done);
      slide.addEventListener('cancel', done);
    }, null, 0.5);
    if (photo.complete) go(); else photo.addEventListener('load', go, { once: true });
  };
  M.plaque(document.querySelector('.hero-trophy'));
  // ===== end: plaque light =====
})();
