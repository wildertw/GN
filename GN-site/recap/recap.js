/* Greenville Natives — 2026 Season Recap magazine shell.
   Reads pages.json, builds a stable page list, lazily loads section fragments,
   and shows the same pages as page-turn spreads or as a scrolling stack. */
(function () {
  'use strict';

  var PW = 850, PH = 1100, MODE_KEY = 'recap-mode', GAP = 24;
  var $ = function (s) { return document.querySelector(s); };
  var stage = $('#stage'), book = $('#book'), scrollEl = $('#scroll'), toc = $('#toc'),
      live = $('#live'), jump = $('#jump'), root = document.documentElement;

  var sections = [], secById = {}, pages = [], total = 0;
  var frags = {}, mode = 'page', cur = 1, single = false, renderTok = 0;
  var io = null, scrollTick = false, announceT = 0, ready = false;

  var reduced = function () { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; };
  var clamp = function (n) { return Math.max(1, Math.min(total, n)); };

  /* ---------- manifest ---------- */
  function build(manifest) {
    var n = 0;
    manifest.sections.forEach(function (s) {
      s.start = n + 1; secById[s.id] = s; sections.push(s);
      for (var i = 0; i < s.count; i++) { n++; pages.push({ n: n, sectionId: s.id, sectionTitle: s.title, idx: i }); }
    });
    total = n;
    $('#totalPages').textContent = total;
  }

  /* ---------- fragments and pages ---------- */
  function loadFrag(sec) {
    if (!sec.file) return Promise.resolve([]);
    if (!frags[sec.id]) {
      frags[sec.id] = fetch(sec.file).then(function (r) {
        if (!r.ok) throw new Error(r.status);
        return r.text();
      }).then(function (t) {
        var d = new DOMParser().parseFromString(t, 'text/html');
        return [].slice.call(d.querySelectorAll('article.page'));
      }).catch(function () { return []; });
    }
    return frags[sec.id];
  }

  function adPage(sec) {
    var el = document.createElement('article');
    el.className = 'page tpl-ad no-folio';
    el.style.background = sec.bg || '#111';
    var img = document.createElement('img');
    img.src = sec.img;
    img.alt = 'Advertisement. ' + (sec.alt || '');
    if (sec.w) { img.width = sec.w; img.height = sec.h; }
    img.decoding = 'async';
    el.appendChild(img);
    return el;
  }

  function placeholder(p, sec) {
    if (sec.ad && sec.img) return adPage(sec);
    var el = document.createElement('article');
    el.className = 'page tpl-placeholder' + (sec.ad ? ' no-folio' : '');
    el.innerHTML = '<div class="page-body"><p class="ph-kicker"></p><h2 class="ph-hed">Coming soon</h2><p class="ph-sub"></p></div>';
    el.querySelector('.ph-kicker').textContent = sec.ad ? 'Advertisement' : sec.title;
    el.querySelector('.ph-sub').textContent = sec.ad ? 'This page is reserved for a custom ad.' : 'This page is on its way.';
    return el;
  }

  function contentsHTML() {
    var h = '<ol class="toc-list">', last = null;
    sections.forEach(function (s) {
      if (s.ad || s.id === 'front' || s.id === 'back') return;
      if (s.group && s.group !== last) { h += '<li class="toc-group">' + s.group + '</li>'; last = s.group; }
      h += '<li><a href="#/' + s.id + '"><span class="t">' + s.title + '</span><span class="p">' + s.start + '</span></a></li>';
    });
    return h + '</ol>';
  }

  function makePage(n) {
    var p = pages[n - 1], sec = secById[p.sectionId];
    return loadFrag(sec).then(function (els) {
      var el = els[p.idx] ? els[p.idx].cloneNode(true) : placeholder(p, sec);
      el.classList.add('page');
      el.dataset.n = n;
      el.dataset.parity = n % 2 ? 'odd' : 'even';
      [].forEach.call(el.querySelectorAll('[data-fill="contents"]'), function (f) { f.innerHTML = contentsHTML(); });
      if (!el.classList.contains('no-folio') && n !== 1 && n !== total) {
        var f = document.createElement('div');
        f.className = 'folio';
        f.innerHTML = '<span class="f-n"></span><span class="f-t"></span><span class="f-b">Greenville Natives &middot; 2026</span>';
        f.querySelector('.f-n').textContent = n;
        f.querySelector('.f-t').textContent = sec.title;
        el.appendChild(f);
      }
      return el;
    });
  }

  function slotFor(n, cls) {
    var s = document.createElement('div');
    s.className = 'slot' + (cls ? ' ' + cls : '');
    s.dataset.slot = n;
    return s;
  }

  /* ---------- layout ---------- */
  function layout() {
    var w = window.innerWidth;
    single = w < 1000;
    document.body.classList.toggle('single', single);
    var s;
    if (mode === 'page') {
      var aw = stage.clientWidth - (single ? 24 : 120), ah = stage.clientHeight - 28;
      s = Math.min(aw / (PW * (single ? 1 : 2)), ah / PH, 1.15);
    } else {
      s = Math.min(1, (w - 24) / PW);
    }
    root.style.setProperty('--s', Math.max(0.2, s).toFixed(4));
  }

  function spreadFor(n) {
    n = clamp(n);
    if (single || n === 1 || n === total) return [n];  // covers always sit alone
    var left = n % 2 === 0 ? n : n - 1;
    return left + 1 < total ? [left, left + 1] : [left];
  }

  /* ---------- state + announcing ---------- */
  function setHash(n, push) {
    var h = '#/page/' + n;
    if (location.hash === h) return;
    try { (push ? history.pushState : history.replaceState).call(history, null, '', h); } catch (e) { /* ignore */ }
  }

  function announce() {
    clearTimeout(announceT);
    announceT = setTimeout(function () {
      var nums = mode === 'page' ? spreadFor(cur) : [cur];
      var label = nums.length > 1 ? 'Page ' + nums[0] + '–' + nums[1] : 'Page ' + nums[0];
      live.textContent = label + ' of ' + total + ' · ' + pages[nums[0] - 1].sectionTitle;
    }, 60);
    jump.value = cur;
    $('#prevBtn').disabled = $('#edgePrev').disabled = cur <= 1;
    var last = mode === 'page' ? spreadFor(cur).slice(-1)[0] : cur;
    $('#nextBtn').disabled = $('#edgeNext').disabled = last >= total;
  }

  /* ---------- page mode ---------- */
  function renderSpread(dir) {
    var nums = spreadFor(cur), tok = ++renderTok;
    Promise.all(nums.map(makePage)).then(function (els) {
      if (tok !== renderTok || mode !== 'page') return;
      var frag = document.createDocumentFragment();
      els.forEach(function (el, i) {
        var s = slotFor(nums[i], nums.length === 2 ? (i ? 'right' : 'left') : 'solo');
        s.appendChild(el); frag.appendChild(s);
      });
      book.replaceChildren(frag);
      book.classList.remove('turn-next', 'turn-prev');
      if (dir && !reduced()) {
        void book.offsetWidth;
        book.classList.add('turn-' + dir);
      }
    });
  }

  /* ---------- scroll mode ---------- */
  function buildScroll() {
    if (scrollEl.childElementCount) return;
    var frag = document.createDocumentFragment();
    for (var n = 1; n <= total; n++) frag.appendChild(slotFor(n, 'solo'));
    scrollEl.appendChild(frag);
    io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        var slot = e.target;
        if (e.isIntersecting) {
          if (slot.firstChild || slot._busy) return;
          slot._busy = true;
          makePage(+slot.dataset.slot).then(function (el) {
            slot._busy = false;
            if (slot._on && !slot.firstChild) slot.appendChild(el);
          });
          slot._on = true;
        } else {
          slot._on = false;
          if (slot.firstChild) slot.replaceChildren();
        }
      });
    }, { rootMargin: '150% 0px' });
    [].forEach.call(scrollEl.children, function (s) { io.observe(s); });
  }

  function scrollToPage(n, smooth) {
    var slot = scrollEl.children[n - 1];
    if (!slot) return;
    var top = slot.getBoundingClientRect().top + window.scrollY - $('#bar').offsetHeight - 8;
    window.scrollTo({ top: top, behavior: smooth && !reduced() ? 'smooth' : 'auto' });
  }

  function onScroll() {
    if (mode !== 'scroll' || scrollTick) return;
    scrollTick = true;
    requestAnimationFrame(function () {
      scrollTick = false;
      var first = scrollEl.children[0];
      if (!first) return;
      var h = first.offsetHeight + GAP, top0 = first.getBoundingClientRect().top + window.scrollY;
      var probe = window.scrollY + $('#bar').offsetHeight + window.innerHeight * 0.3;
      var n = clamp(Math.floor((probe - top0) / h) + 1);
      if (n !== cur) { cur = n; setHash(n); announce(); }
    });
  }

  /* ---------- navigation ---------- */
  function goTo(n, opts) {
    opts = opts || {};
    n = clamp(Math.round(+n) || 1);
    var dir = opts.dir;
    cur = mode === 'page' ? spreadFor(n)[0] : n;
    setHash(cur, opts.push);
    announce();
    if (mode === 'page') renderSpread(dir);
    else scrollToPage(cur, opts.smooth);
  }

  function step(delta) {
    if (mode === 'scroll') return goTo(cur + delta, { smooth: true });
    if (delta > 0) {
      var last = spreadFor(cur).slice(-1)[0];
      if (last < total) goTo(last + 1, { dir: 'next' });
    } else if (cur > 1) {
      goTo(spreadFor(cur - 1)[0], { dir: 'prev' });
    }
  }

  function parseHash() {
    var h = location.hash.replace(/^#\/?/, ''), m;
    if ((m = h.match(/^page\/(\d+)$/))) { var n = +m[1]; return n >= 1 && n <= total ? n : 1; }
    if (secById[h]) return secById[h].start;
    return 1;
  }

  function setMode(m) {
    if (m !== 'page' && m !== 'scroll') return;
    mode = m;
    try { localStorage.setItem(MODE_KEY, m); } catch (e) { /* ignore */ }
    document.body.className = 'mode-' + m;
    stage.hidden = m !== 'page';
    scrollEl.hidden = m !== 'scroll';
    $('#modeBtn').textContent = m === 'page' ? 'Scroll view' : 'Page view';
    renderTok++;
    layout();
    if (m === 'scroll') { buildScroll(); book.replaceChildren(); }
    else {
      [].forEach.call(scrollEl.querySelectorAll('.slot'), function (s) { s._on = false; if (s.firstChild) s.replaceChildren(); });
    }
    goTo(cur);
  }

  /* ---------- contents drawer ---------- */
  function toggleToc(open) {
    var willOpen = typeof open === 'boolean' ? open : toc.hidden;
    toc.hidden = !willOpen;
    $('#tocBtn').setAttribute('aria-expanded', String(willOpen));
  }

  /* ---------- picture viewer (Texts of the week thumbnails) ---------- */
  var zoom = null, zoomFrom = null;
  function openZoom(a) {
    if (!zoom) {
      zoom = document.createElement('dialog');
      zoom.className = 'zoom';
      zoom.innerHTML = '<button type="button" class="zoom-close" aria-label="Close picture">&times;</button><img alt="">';
      zoom.addEventListener('click', function (e) { if (e.target !== zoom.querySelector('img')) zoom.close(); });
      zoom.addEventListener('close', function () { if (zoomFrom) zoomFrom.focus(); });
      document.body.appendChild(zoom);
    }
    var src = a.querySelector('img');
    var img = zoom.querySelector('img');
    img.src = a.getAttribute('href');
    img.alt = src ? src.alt : '';
    zoomFrom = a;
    zoom.showModal();
  }

  /* ---------- events ---------- */
  function bind() {
    $('#prevBtn').onclick = $('#edgePrev').onclick = function () { step(-1); };
    $('#nextBtn').onclick = $('#edgeNext').onclick = function () { step(1); };
    $('#modeBtn').onclick = function () { setMode(mode === 'page' ? 'scroll' : 'page'); };
    $('#tocBtn').onclick = function () { toggleToc(); };
    toc.addEventListener('click', function (e) { if (e.target.closest('a')) toggleToc(false); });
    $('#jumpForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var v = parseInt(jump.value, 10);
      if (isNaN(v)) { jump.value = cur; return; }
      goTo(v, { push: true });
    });
    jump.addEventListener('focus', function () { jump.select(); });
    document.addEventListener('click', function (e) {
      var a = e.target.closest('a.tw-zoom');
      if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      openZoom(a);
    });
    document.addEventListener('keydown', function (e) {
      if (zoom && zoom.open) return;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Escape') return toggleToc(false);
      if (e.key === 'Home') { e.preventDefault(); return goTo(1); }
      if (e.key === 'End') { e.preventDefault(); return goTo(total); }
      if (mode !== 'page') return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); step(1); }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); step(-1); }
    });
    var tx = 0, ty = 0;
    stage.addEventListener('touchstart', function (e) { var t = e.changedTouches[0]; tx = t.clientX; ty = t.clientY; }, { passive: true });
    stage.addEventListener('touchend', function (e) {
      var t = e.changedTouches[0], dx = t.clientX - tx, dy = t.clientY - ty;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
    }, { passive: true });
    book.addEventListener('animationend', function () { book.classList.remove('turn-next', 'turn-prev'); });
    window.addEventListener('hashchange', function () { goTo(parseHash()); });
    window.addEventListener('scroll', onScroll, { passive: true });
    var rt = 0;
    window.addEventListener('resize', function () {
      clearTimeout(rt);
      rt = setTimeout(function () { layout(); if (mode === 'page') goTo(cur); else scrollToPage(cur); }, 120);
    });
  }

  /* ---------- test hook: mount a page off-screen at design size ---------- */
  function mountForTest(n) {
    var probe = document.getElementById('probe');
    if (!probe) {
      probe = document.createElement('div');
      probe.id = 'probe';
      probe.style.cssText = 'position:absolute;left:-12000px;top:0;width:' + PW + 'px;height:' + PH + 'px;--s:1';
      document.body.appendChild(probe);
    }
    return makePage(n).then(function (el) { probe.replaceChildren(el); return el; });
  }

  /* ---------- boot ---------- */
  fetch('pages.json').then(function (r) { return r.json(); }).then(function (m) {
    build(m);
    var saved = 'page';
    try { saved = localStorage.getItem(MODE_KEY) || 'page'; } catch (e) { /* ignore */ }
    toc.innerHTML = '<h2>Contents</h2>' + contentsHTML();
    bind();
    cur = parseHash();
    mode = saved === 'scroll' ? 'scroll' : 'page';
    window.Recap = {
      pages: pages, total: total, ready: false,
      goTo: function (n) { goTo(n, { push: true }); },
      current: function () { return cur; },
      mode: function () { return mode; },
      setMode: setMode, mountForTest: mountForTest
    };
    setMode(mode);
    window.Recap.ready = ready = true;
  });
})();
