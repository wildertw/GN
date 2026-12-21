/*
 * Greenville Natives: Trophy Case layout editor.
 *
 * Open the site with ?edit=1 (or visit trophy-editor.html), go to the Trophy
 * Room and click any cabinet. Every piece can be:
 *   - dragged   (sideways = x, up/down = jumps to the nearest shelf)
 *   - resized   (drag the round handle on the selected piece, or the Width box)
 *   - layered   (Z box, "Bring to front" / "Send to back")
 *   - switched between standing / back row / hanging
 * Auto trophies, pennants, jerseys and everything else are all editable.
 * Then "Download lockers.json" (or Copy) and drop the file over
 * GN-site/data/lockers.json. Only shelf / x / w / z / place are written.
 *
 * It uses the engine's own placement maths (GNTrophyCase._internals), so what
 * you see here is what visitors see.
 *
 * With ?v2=1 the editor also edits the manager's own shelving: drag shelf boards (blue dot, left edge)
 * up or down, drag their right end (green dot), add / remove shelves, hooks and dividers, hang a piece from
 * a hook, tilt a piece. That is saved as data/layouts/<slug>.json instead of lockers.json.
 *
 * Keys, with a piece selected: arrows = nudge / change shelf (Shift = bigger
 * steps, Alt+Up/Down = raise off the shelf), + / - = size, [ / ] = layer,
 * Ctrl+Z = undo, Esc = deselect / close.
 */
(function () {
  'use strict';
  var TC = window.GNTrophyCase;
  if (!TC || !TC._internals) return;
  var I = TC._internals;
  var esc = I.esc;

  var CSS = [
    '.gnte-overlay{position:fixed;inset:0;z-index:3000;display:flex;flex-direction:column;background:#07110b;color:#e8efe9;font:14px/1.35 Roboto,system-ui,sans-serif}',
    '.gnte-bar{display:flex;flex-wrap:wrap;align-items:center;gap:.5rem .75rem;padding:.5rem .75rem;background:#0b1f14;border-bottom:1px solid #1f4a30}',
    '.gnte-bar h2{margin:0;font:600 1.05rem Oswald,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#F2C14E}',
    '.gnte-main{flex:1;min-height:0;display:flex;flex-direction:column;overflow:auto}',
    '@media (min-width:900px){.gnte-main{flex-direction:row;overflow:hidden}}',
    '.gnte-stagewrap{flex:1;min-width:0;display:flex;align-items:flex-start;justify-content:center;padding:.75rem;overflow:auto}',
    '.gnte-panel{flex:0 0 auto;width:100%;padding:.75rem;background:#0b1f14;border-top:1px solid #1f4a30;overflow:auto}',
    '@media (min-width:900px){.gnte-panel{width:340px;border-top:0;border-left:1px solid #1f4a30}}',
    '.gnte-panel h3{margin:.9rem 0 .35rem;font:600 .8rem Oswald,sans-serif;letter-spacing:.1em;text-transform:uppercase;color:#9fd0b0}',
    '.gnte-panel h3:first-child{margin-top:0}',
    '.gnte-btn{appearance:none;border:1px solid #2f6b46;background:#12301f;color:#e8efe9;border-radius:6px;padding:.3rem .6rem;font:inherit;cursor:pointer}',
    '.gnte-btn:hover{background:#1b4a2f}.gnte-btn:disabled{opacity:.4;cursor:default}',
    '.gnte-btn.is-primary{background:#F2C14E;border-color:#F2C14E;color:#1b1208;font-weight:600}',
    '.gnte-btn.is-primary:hover{background:#ffd56e}',
    '.gnte-row{display:flex;flex-wrap:wrap;gap:.4rem;align-items:center;margin:.3rem 0}',
    '.gnte-field{display:flex;flex-direction:column;gap:2px;font-size:.7rem;text-transform:uppercase;letter-spacing:.06em;color:#9fd0b0;flex:1 1 4.5rem}',
    '.gnte-field input,.gnte-field select,.gnte-bar select{width:100%;box-sizing:border-box;background:#06120b;color:#fff;border:1px solid #2f6b46;border-radius:6px;padding:.3rem .4rem;font:inherit;font-size:.9rem;text-transform:none;letter-spacing:0}',
    '.gnte-bar select{width:auto}',
    '.gnte-list{max-height:14rem;overflow:auto;border:1px solid #1f4a30;border-radius:6px}',
    '.gnte-list button{display:flex;width:100%;gap:.5rem;text-align:left;border:0;border-bottom:1px solid #12301f;background:none;color:#e8efe9;padding:.25rem .5rem;font:inherit;font-size:.82rem;cursor:pointer}',
    '.gnte-list button:hover{background:#12301f}.gnte-list button.is-sel{background:#F2C14E;color:#1b1208}',
    '.gnte-list b{flex:0 0 1.6rem;color:#9fd0b0}.gnte-list button.is-sel b{color:#1b1208}',
    '.gnte-help{font-size:.78rem;color:#9fd0b0;margin:.4rem 0}',
    '.gnte-help kbd{background:#12301f;border:1px solid #2f6b46;border-radius:3px;padding:0 .25rem;font:inherit}',
    '.gnte-note{font-size:.78rem;color:#F2C14E;min-height:1.1em}',
    '.gnte-check{display:flex;gap:.4rem;align-items:center;font-size:.85rem}',
    '.gntc-ed{cursor:grab;touch-action:none}',
    '.gntc-item.gntc-ed:hover,.gntc-item.gntc-ed.is-active{transform:rotate(var(--rot,0deg));filter:none}',
    '.gntc-hang.gntc-ed:hover{transform:rotate(var(--rot,0deg))}',
    '.gntc-ed:active{cursor:grabbing}',
    '.gntc-ed:focus{outline:none}',
    '.gntc-ed.gnte-sel{outline:2px dashed #F2C14E;outline-offset:1px}',
    '.gnte-handle{position:absolute;right:-9px;bottom:-9px;width:16px;height:16px;border-radius:50%;background:#F2C14E;border:2px solid #1b1208;cursor:ew-resize;z-index:5;touch-action:none}',
    '.gntc-hang .gnte-handle{bottom:auto;top:-9px}',
    '.gnte-guides{position:absolute;inset:0;pointer-events:none;z-index:200}',
    '.gnte-guides i{position:absolute;left:0;right:0;height:0;border-top:1px solid}',
    '.gnte-guides .g-top{border-color:rgba(90,160,255,.55);border-top-style:dotted}',
    '.gnte-guides .g-base{border-color:rgba(60,255,120,.9)}',
    '.gnte-guides .g-lip{border-color:rgba(255,150,40,.8);border-top-style:dashed}',
    '.gnte-guides span{position:absolute;left:3px;font:700 10px Oswald,sans-serif;color:#9dffb8;text-shadow:0 0 3px #000,0 0 3px #000}',
    '.gnte-inner{position:absolute;top:0;bottom:0;width:0;border-left:1px dashed rgba(255,255,255,.35)}',
    '.gnte-hnds{position:absolute;inset:0;pointer-events:none;z-index:210}',
    '.gnte-hnd{position:absolute;pointer-events:auto;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;background:#58a6ff;border:2px solid #fff;cursor:grab;touch-action:none;box-shadow:0 0 4px #000}',
    '.gnte-hnd.k-shr{background:#3ddc84;cursor:ew-resize}.gnte-hnd.k-sh{cursor:ns-resize}.gnte-hnd.k-dv{background:#ff9f43;cursor:ew-resize;border-radius:3px}.gnte-hnd.k-hk{background:#e0e3e6;border-color:#121314}',
    '.gnte-hnd.is-sel{background:#F2C14E;outline:2px solid #1b1208}',
    '.gnte-toast{position:fixed;left:50%;bottom:1.2rem;transform:translateX(-50%);background:#F2C14E;color:#1b1208;padding:.45rem .9rem;border-radius:8px;font-weight:600;z-index:3100}'
  ].join('\n');

  function injectCss() {
    if (document.getElementById('gnte-css')) return;
    var st = document.createElement('style');
    st.id = 'gnte-css';
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  // ---- state ---------------------------------------------------------------
  var S = null;                 // the open editor: { overlay, slug, ... }
  var cabinets = {};            // slug -> { model, G, touched }
  var opts = { guides: true, snap: true, pinAll: true };
  var history = [];             // snapshots of the open cabinet, newest last

  function r2(n) { return Math.round(n * 100) / 100; }
  function snapOf(it) { return { shelf: it.shelf, x: it.x, reqW: it.reqW, z: it.z, place: it.place, raise: it.raise || 0, rot: it.rot || 0, hookIdx: it.hookIdx == null ? null : it.hookIdx }; }
  function applySnap(it, sn) { it.shelf = sn.shelf; it.x = sn.x; it.reqW = sn.reqW; it.z = sn.z; it.place = sn.place; it.raise = sn.raise || 0; it.rot = sn.rot || 0; it.hookIdx = sn.hookIdx; if (it.hookIdx == null) it.hookY = null; }

  function cabinetOf(slug) {
    if (cabinets[slug]) return Promise.resolve(cabinets[slug]);
    return I.prepare(slug).then(function (model) {
      var L = model.layout;
      if (I.v2) {                                   // the manager's own shelving, edited in place
        var lay = model.lay ? JSON.parse(JSON.stringify(model.lay)) : {};
        lay.shelves = lay.shelves || JSON.parse(JSON.stringify(L.shelves));
        lay.hooks = lay.hooks || []; lay.dividers = lay.dividers || []; lay.items = lay.items || {};
        L.shelves = lay.shelves; L.hooks = lay.hooks; L.dividers = lay.dividers; model.lay = lay;
      }
      var G = I.shelfGeom(L);
      model.items.forEach(function (it) {
        // Adopt the auto layout: from here every piece has an explicit spot.
        var sc = it.place === 'back' ? L.backScale : 1;
        it.reqW = r2(it.w / sc);                // 2 decimals: exactly what the file will hold
        it.x = r2(it.x);
        it.w = it.reqW * sc;
        if (it.hookIdx != null) it.hookY = (L.hooks[it.hookIdx] || {}).y;
        it.init = snapOf(it);
      });
      var cab = { slug: slug, model: model, L: L, G: G, touched: false };
      cabinets[slug] = cab;
      return cab;
    });
  }

  // Everything after a change to shelf / x / reqW / place.
  function recompute(it) {
    var cab = S.cab, L = cab.L;
    it.reqW = r2(it.reqW);                    // what the file stores
    it.x = r2(it.x);
    it.w = it.reqW * (it.place === 'back' ? L.backScale : 1);
    var hk = it.hookIdx != null ? (L.hooks || [])[it.hookIdx] : null;
    if (hk) { it.place = 'hang'; it.rows = 1; it.hookY = hk.y; it.shelf = cab.G.hookShelf(hk); }
    else it.hookY = null;
    cab.G.clampShelf(it);
    cab.G.fit(it, it.shelf);
    cab.G.vertical(it);
    if (hk) it.x = r2(hk.x - it.w / 2);
    else it.x = Math.max(0, Math.min(100 - it.w, it.x));
  }
  function recomputeAll() { S.cab.model.items.forEach(recompute); }

  // The widest an item may be on its shelf (what the engine allows).
  function maxReqW(it) {
    var L = S.cab.L;
    var scale = it.place === 'back' ? L.backScale : 1;
    return Math.min(S.cab.G.clearFor(it, it.shelf) * 0.97 * it.ar / L.aspect, L.inner.right - L.inner.left) / scale;
  }

  function byKey(key) {
    var items = S.cab.model.items;
    for (var i = 0; i < items.length; i++) if (items[i].key === key) return items[i];
    return null;
  }
  function elOf(key) { return S.stage && S.stage.querySelector('[data-key="' + (window.CSS && CSS.escape ? CSS.escape(key) : key) + '"]'); }

  function layState() {
    var lay = S.cab.model.lay;
    return lay ? JSON.stringify({ shelves: lay.shelves, hooks: lay.hooks, dividers: lay.dividers }) : null;
  }
  function setLayState(json) {
    var lay = S.cab.model.lay, st = JSON.parse(json);
    ['shelves', 'hooks', 'dividers'].forEach(function (k) { lay[k].length = 0; st[k].forEach(function (e) { lay[k].push(e); }); });
  }
  function pushHistory() {
    var h = S.cab.model.items.map(function (it) { return [it.key, snapOf(it)]; });
    h.lay = layState();
    history.push(h);
    if (history.length > 100) history.shift();
    syncButtons();
  }
  function undo() {
    var h = history.pop();
    if (!h) return;
    if (h.lay) setLayState(h.lay);
    h.forEach(function (e) { var it = byKey(e[0]); if (it) applySnap(it, e[1]); });
    recomputeAll();
    S.hsel = null;
    renderStage(); refreshPanel();
  }

  // ---- rendering -----------------------------------------------------------
  function paintItem(it) {
    var el = elOf(it.key);
    if (!el) return;
    el.style.left = it.x.toFixed(2) + '%';
    el.style.width = it.w.toFixed(2) + '%';
    el.style.height = it.h.toFixed(2) + '%';
    el.style.zIndex = it.z;
    if (it.rot) el.style.setProperty('--rot', it.rot + 'deg'); else el.style.removeProperty('--rot');
    if (it.place === 'hang') { el.style.top = it.top.toFixed(2) + '%'; el.style.bottom = ''; }
    else { el.style.bottom = it.bottom.toFixed(2) + '%'; el.style.top = ''; }
    el.classList.toggle('gntc-back', it.place === 'back');
    el.classList.toggle('gntc-hang', it.place === 'hang');
    var pl = el.querySelector('.gntc-plate'); if (pl) pl.style.fontSize = (it.w * 0.15).toFixed(2) + 'cqw';
    var ct = el.querySelector('.gntc-count'); if (ct) ct.style.fontSize = (it.w * 0.17).toFixed(2) + 'cqw';
  }

  function renderStage() {
    var model = S.cab.model, L = S.cab.L;
    S.wrap.innerHTML = I.stageHtml(model, { edit: true });
    S.stage = S.wrap.querySelector('.gntc-stage');
    S.wrap.firstChild.style.width = 'min(100%, calc((100dvh - 7.5rem) * ' + L.aspect + '))';
    drawGuides();
    drawHandles();
    if (S.sel) select(S.sel, true);
  }

  function drawGuides() {
    var old = S.stage.querySelector('.gnte-guides'); if (old) old.remove();
    if (!opts.guides) return;
    var L = S.cab.L, G = S.cab.G, h = '';
    L.shelves.forEach(function (sh, i) {
      h += '<i class="g-top" style="top:' + sh.top + '%"></i><i class="g-base" style="top:' + sh.base + '%"></i>' +
        '<span style="top:calc(' + sh.base + '% - 12px)">SHELF ' + (i + 1) + '</span>' +
        '<i class="g-lip" style="top:' + G.lipOf(i) + '%"></i>';
    });
    h += '<div class="gnte-inner" style="left:' + L.inner.left + '%"></div><div class="gnte-inner" style="left:' + L.inner.right + '%"></div>';
    var g = document.createElement('div');
    g.className = 'gnte-guides';
    g.innerHTML = h;
    S.stage.appendChild(g);
  }

  // v2: shelf boards, hooks and dividers get draggable handles.
  function drawHandles() {
    var old = S.stage.querySelector('.gnte-hnds'); if (old) old.remove();
    if (!I.v2) return;
    var lay = S.cab.model.lay, L = S.cab.L, h = '';
    var sel = S.hsel || {};
    var cls = function (t, i) { return 'gnte-hnd k-' + t + (sel.t === t && sel.i === i ? ' is-sel' : ''); };
    lay.shelves.forEach(function (sh, i) {
      if (sh.base >= 95.5) return;
      h += '<i class="' + cls('sh', i) + '" data-h="sh:' + i + '" title="Drag shelf ' + (i + 1) + ' up or down" style="left:3.2%;top:' + sh.base + '%"></i>';
      var right = sh.right != null ? sh.right : 94;
      h += '<i class="' + cls('shr', i) + '" data-h="shr:' + i + '" title="Drag to change how far shelf ' + (i + 1) + ' reaches" style="left:' + right + '%;top:' + sh.base + '%"></i>';
    });
    lay.hooks.forEach(function (hk, i) {
      h += '<i class="' + cls('hk', i) + '" data-h="hk:' + i + '" title="Hook ' + (i + 1) + '" style="left:' + hk.x + '%;top:' + hk.y + '%"></i>';
    });
    lay.dividers.forEach(function (d, i) {
      h += '<i class="' + cls('dv', i) + '" data-h="dv:' + i + '" title="Divider ' + (i + 1) + '" style="left:' + d.x + '%;top:' + ((d.top + d.bottom) / 2) + '%"></i>';
    });
    var c = document.createElement('div');
    c.className = 'gnte-hnds';
    c.innerHTML = h;
    S.stage.appendChild(c);
  }

  function select(key, quiet) {
    var prev = S.stage.querySelector('.gnte-sel');
    if (prev) { prev.classList.remove('gnte-sel'); var oh = prev.querySelector('.gnte-handle'); if (oh) oh.remove(); }
    S.sel = key || null;
    if (key) {
      S.hsel = null;
      S.stage.querySelectorAll('.gnte-hnd.is-sel').forEach(function (h) { h.classList.remove('is-sel'); });
      var el = elOf(key);
      if (el) {
        el.classList.add('gnte-sel');
        var hd = document.createElement('i');
        hd.className = 'gnte-handle'; hd.setAttribute('data-handle', '1'); hd.title = 'Drag to resize';
        el.appendChild(hd);
      }
    }
    if (!quiet) refreshPanel();
  }

  // ---- panel ---------------------------------------------------------------
  function toast(msg) {
    var t = document.createElement('div');
    t.className = 'gnte-toast'; t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 2200);
  }

  function labelOf(it) {
    var l = I.itemLabel(it);
    return l.length > 38 ? l.slice(0, 36) + '\u2026' : l;
  }

  function fileName() { if (I.v2 && S && S.slug) return S.slug + '.json'; return I.classic && I.lockersPath() === 'data/lockers.json' ? 'lockers.classic.json' : I.lockersPath().replace(/^data\//, ''); }
  function panelHtml() {
    return '' +
      '<h3>Selected piece</h3>' +
      '<div class="gnte-sel-name" style="font-weight:600;margin-bottom:.3rem"></div>' +
      '<div class="gnte-row">' +
        '<label class="gnte-field">Shelf<input type="number" data-f="shelf" min="1" step="1"></label>' +
        '<label class="gnte-field">X %<input type="number" data-f="x" step="0.25"></label>' +
        '<label class="gnte-field">Width %<input type="number" data-f="reqW" min="2" step="0.5"></label>' +
        '<label class="gnte-field">Layer (z)<input type="number" data-f="z" step="1"></label>' +
        '<label class="gnte-field" title="Lift off the shelf, % of cabinet height (wall-hung pieces)">Raise %<input type="number" data-f="raise" min="0" step="0.5"></label>' +
        '<label class="gnte-field" title="Tilt in degrees, clockwise, about the bottom centre (leaning pieces)">Tilt \u00b0<input type="number" data-f="rot" step="1"></label>' +
        (I.v2 ? '<label class="gnte-field" title="Hang from this hook (0 = none)">Hook #<input type="number" data-f="hook" min="0" step="1"></label>' : '') +
      '</div>' +
      '<div class="gnte-row"><label class="gnte-field">Position<select data-f="place">' +
        '<option value="front">Standing on shelf</option><option value="back">Back row (behind)</option><option value="hang">Hanging from shelf</option></select></label></div>' +
      '<div class="gnte-row">' +
        '<button class="gnte-btn" data-act="front">Bring to front</button>' +
        '<button class="gnte-btn" data-act="back">Send to back</button>' +
        '<button class="gnte-btn" data-act="reset-item">Reset piece</button>' +
      '</div>' +
      '<div class="gnte-note" data-note></div>' +
      '<h3>All pieces on this cabinet</h3><div class="gnte-list" data-list></div>' +
      '<p class="gnte-help">Drag a piece to move it (it snaps to the nearest shelf). Drag the gold dot to resize. ' +
        'Arrows nudge (<kbd>Alt</kbd>+up/down raises), <kbd>+</kbd>/<kbd>-</kbd> size, <kbd>[</kbd>/<kbd>]</kbd> layer, <kbd>Ctrl</kbd>+<kbd>Z</kbd> undo. ' +
        'Pieces behind others: pick them from the list.</p>' +
      (I.v2 ? '<h3>Shelving (this manager)</h3>' +
        '<p class="gnte-help">Blue dot = shelf up / down, green dot = how far it reaches, grey = hook, orange = divider. Click a dot to select it.</p>' +
        '<div class="gnte-row"><button class="gnte-btn" data-act="add-shelf">Add shelf below selected</button><button class="gnte-btn" data-act="add-hook">Add hook</button>' +
        '<button class="gnte-btn" data-act="add-divider">Add divider</button><button class="gnte-btn" data-act="del-handle">Delete selected</button></div>' : '') +
      '<h3>Layout file</h3>' +
      (I.v2 ? '' : '<label class="gnte-check"><input type="checkbox" data-o="pinAll"> Pin every piece (recommended)</label>') +
      '<label class="gnte-check"><input type="checkbox" data-o="guides"> Show shelf guides</label>' +
      '<label class="gnte-check"><input type="checkbox" data-o="snap"> Snap X to 0.5%</label>' +
      '<div class="gnte-row" style="margin-top:.5rem">' +
        '<button class="gnte-btn is-primary" data-act="download">Download ' + fileName() + '</button>' +
        '<button class="gnte-btn" data-act="copy">Copy JSON</button>' +
      '</div>' +
      '<p class="gnte-help" data-exportnote></p>';
  }

  function refreshPanel() {
    if (!S) return;
    var p = S.panel, it = S.sel ? byKey(S.sel) : null;
    var nm = p.querySelector('.gnte-sel-name');
    nm.textContent = it ? labelOf(it) + ' \u00b7 ' + (it.auto ? 'auto award' : (it.jersey ? 'jersey' : 'locker item')) : 'Nothing selected. Click a piece.';
    p.querySelectorAll('[data-f]').forEach(function (inp) {
      var f = inp.getAttribute('data-f');
      inp.disabled = !it || (f === 'place' && it.rows === 2) || (f === 'raise' && it.place === 'hang') || (f === 'hook' && it.autoHang);
      if (!it) { inp.value = ''; return; }
      var v = f === 'shelf' ? it.shelf + 1 : f === 'x' ? r2(it.x) : f === 'reqW' ? r2(it.reqW) : f === 'z' ? it.z : f === 'raise' ? r2(it.raise || 0) : f === 'rot' ? r2(it.rot || 0) : f === 'hook' ? (it.hookIdx == null ? 0 : it.hookIdx + 1) : it.place;
      if (document.activeElement !== inp) inp.value = v;
    });
    p.querySelectorAll('[data-act="front"],[data-act="back"],[data-act="reset-item"]').forEach(function (b) { b.disabled = !it; });
    var note = p.querySelector('[data-note]');
    note.textContent = it && it.reqW > maxReqW(it) + 0.01 ? 'Wider than the shelf allows: shown at ' + r2(it.w) + '%.' : '';
    // list
    var list = p.querySelector('[data-list]');
    var rows = S.cab.model.items.slice().sort(function (a, b) { return a.shelf - b.shelf || a.x - b.x; });
    list.innerHTML = rows.map(function (r) {
      return '<button type="button" data-key="' + esc(r.key) + '"' + (r.key === S.sel ? ' class="is-sel"' : '') + '><b>' + (r.shelf + 1) + '</b><span>' + esc(labelOf(r)) + '</span></button>';
    }).join('');
    p.querySelectorAll('[data-o]').forEach(function (c) { c.checked = !!opts[c.getAttribute('data-o')]; });
    syncButtons();
    var dl = p.querySelector('[data-act="download"]'); if (dl) dl.textContent = 'Download ' + fileName();
    var en = p.querySelector('[data-exportnote]');
    var n = Object.keys(cabinets).filter(function (k) { return cabinets[k].touched; }).length;
    en.textContent = n ? 'Edited so far: ' + Object.keys(cabinets).filter(function (k) { return cabinets[k].touched; }).join(', ') + '. ' + (I.v2 ? 'Save each manager\'s download as GN-site/data/layouts/<slug>.json.' : 'Replace GN-site/data/' + fileName() + ' with the download.') : 'No edits yet.';
  }
  function syncButtons() { if (S && S.undoBtn) S.undoBtn.disabled = !history.length; }

  // ---- changing things -----------------------------------------------------
  function touch() { S.cab.touched = true; window.onbeforeunload = function () { return 'You have unsaved trophy case layout edits.'; }; }

  function change(it, fn) {
    pushHistory();
    fn(it);
    recompute(it);
    touch();
    paintItem(it);
    refreshPanel();
  }

  function maxZ() { return Math.max.apply(null, S.cab.model.items.map(function (i) { return i.z || 0; })); }
  function minZ() { return Math.min.apply(null, S.cab.model.items.map(function (i) { return i.z || 0; })); }

  // Shelf whose resting edge is nearest to y (% from top).
  function nearestShelf(it, y) {
    var G = S.cab.G, best = it.shelf, bestD = 1e9;
    var maxS = it.rows === 2 || it.place === 'hang' ? G.nS - 2 : G.nS - 1;
    for (var s = 0; s <= Math.max(0, maxS); s++) {
      var t = { place: it.place, rows: it.rows, shelf: s };
      G.vertical(t);
      var edge = it.place === 'hang' ? t.top : 100 - t.bottom;
      var d = Math.abs(edge - y);
      if (d < bestD) { bestD = d; best = s; }
    }
    return best;
  }
  function edgeY(it) { return it.place === 'hang' ? it.top : 100 - it.bottom; }

  // ---- v2 shelving: handles, add / remove ------------------------------------
  function repaintKit() {
    var old = S.stage.querySelector('.gntc-kit');
    if (old) { var d = document.createElement('div'); d.innerHTML = I.kitSvg(S.cab.L, 'e' + Date.now()); old.replaceWith(d.firstChild); }
    drawGuides();
  }
  function placeHandles() {
    var lay = S.cab.model.lay;
    S.stage.querySelectorAll('.gnte-hnd').forEach(function (h) {
      var p = h.getAttribute('data-h').split(':'), i = +p[1], t = p[0];
      if (t === 'sh') h.style.top = lay.shelves[i].base + '%';
      else if (t === 'shr') { h.style.top = lay.shelves[i].base + '%'; h.style.left = (lay.shelves[i].right != null ? lay.shelves[i].right : 94) + '%'; }
      else if (t === 'hk') { h.style.left = lay.hooks[i].x + '%'; h.style.top = lay.hooks[i].y + '%'; }
      else if (t === 'dv') { h.style.left = lay.dividers[i].x + '%'; }
    });
  }
  function startHandle(e, hd) {
    var p = hd.getAttribute('data-h').split(':'), t = p[0], i = +p[1], lay = S.cab.model.lay;
    e.preventDefault();
    select(null, true);
    S.hsel = { t: t, i: i };
    S.stage.querySelectorAll('.gnte-hnd').forEach(function (h) { h.classList.toggle('is-sel', h === hd); });
    var orig = t === 'hk' ? { x: lay.hooks[i].x, y: lay.hooks[i].y } : t === 'dv' ? { x: lay.dividers[i].x } :
      { base: lay.shelves[i].base, lip: S.cab.G.lipOf(i), right: lay.shelves[i].right != null ? lay.shelves[i].right : 94 };
    S.hg = { t: t, i: i, sx: e.clientX, sy: e.clientY, orig: orig, moved: false, id: e.pointerId, rect: S.stage.getBoundingClientRect() };
    try { hd.setPointerCapture(e.pointerId); } catch (err) { /* ok */ }
    refreshPanel();
  }
  function moveHandle(e) {
    var g = S.hg;
    if (e.pointerId !== g.id) return;
    var lay = S.cab.model.lay, SH = lay.shelves;
    var dx = (e.clientX - g.sx) / g.rect.width * 100, dy = (e.clientY - g.sy) / g.rect.height * 100;
    if (!g.moved) { if (Math.abs(e.clientX - g.sx) + Math.abs(e.clientY - g.sy) < 3) return; g.moved = true; pushHistory(); }
    var q = function (n) { return Math.round(n * 4) / 4; };
    if (g.t === 'sh') {
      var sh = SH[g.i], nxt = SH[g.i + 1];
      var lo = sh.top + 8, hi = (nxt ? nxt.base - 8 : 94) - (g.orig.lip - g.orig.base);
      var nb = q(Math.max(lo, Math.min(hi, g.orig.base + dy)));
      sh.base = nb; sh.lip = q(nb + (g.orig.lip - g.orig.base));
      if (nxt) nxt.top = sh.lip;
    } else if (g.t === 'shr') {
      var r = q(Math.max(20, Math.min(94, g.orig.right + dx)));
      if (r >= 93) delete SH[g.i].right; else SH[g.i].right = r;
    } else if (g.t === 'hk') {
      lay.hooks[g.i].x = q(Math.max(8, Math.min(92, g.orig.x + dx)));
      lay.hooks[g.i].y = q(Math.max(8, Math.min(92, g.orig.y + dy)));
    } else if (g.t === 'dv') {
      lay.dividers[g.i].x = q(Math.max(10, Math.min(90, g.orig.x + dx)));
    }
    touch();
    recomputeAll();
    S.cab.model.items.forEach(paintItem);
    repaintKit();
    placeHandles();
  }
  function endHandle(e) {
    var g = S.hg;
    if (e.pointerId !== g.id) return;
    S.hg = null;
    if (g.moved) renderStage();
    refreshPanel();
  }

  function addHook() {
    pushHistory();
    var lay = S.cab.model.lay, G = S.cab.G, y = Math.min(90, G.lipOf(0) + 4);
    lay.hooks.push({ x: 50, y: y });
    S.hsel = { t: 'hk', i: lay.hooks.length - 1 };
    touch(); renderStage(); refreshPanel();
  }
  function addDivider() {
    pushHistory();
    var lay = S.cab.model.lay, it = S.sel ? byKey(S.sel) : null;
    var s = S.hsel && S.hsel.t.indexOf('sh') === 0 ? S.hsel.i : it ? it.shelf : Math.min(3, lay.shelves.length - 1);
    var sh = lay.shelves[s];
    lay.dividers.push({ x: 50, top: sh.top, bottom: sh.base });
    S.hsel = { t: 'dv', i: lay.dividers.length - 1 };
    touch(); renderStage(); refreshPanel();
  }
  function deleteHandle() {
    var h = S.hsel; if (!h) return;
    var lay = S.cab.model.lay;
    if (h.t === 'hk') {
      pushHistory();
      lay.hooks.splice(h.i, 1);
      S.cab.model.items.forEach(function (it) {
        if (it.hookIdx == null) return;
        if (it.hookIdx === h.i) { it.hookIdx = null; it.hookY = null; it.place = 'front'; }
        else if (it.hookIdx > h.i) it.hookIdx--;
      });
      Object.keys(lay.hang || {}).forEach(function (k) {
        lay.hang[k].hooks = (lay.hang[k].hooks || []).filter(function (n) { return n !== h.i; }).map(function (n) { return n > h.i ? n - 1 : n; });
      });
    } else if (h.t === 'dv') { pushHistory(); lay.dividers.splice(h.i, 1); }
    else { removeShelf(h.i); return; }
    S.hsel = null; touch(); recomputeAll(); renderStage(); refreshPanel();
  }
  function addShelf() {
    var lay = S.cab.model.lay, SH = lay.shelves, G = S.cab.G;
    var i = S.hsel && S.hsel.t.indexOf('sh') === 0 ? S.hsel.i : Math.max(0, SH.length - 2);
    if (i >= SH.length - 1) { toast('Pick a shelf above the floor first'); return; }
    pushHistory();
    var bayTop = G.lipOf(i), bayBottom = SH[i + 1].base;            // the open bay under shelf i
    if (bayBottom - bayTop < 16) { toast('Not enough room: make the bay taller first'); history.pop(); syncButtons(); return; }
    var base = Math.round((bayTop + (bayBottom - bayTop) / 2) * 4) / 4;
    var ns = { top: bayTop, base: base, lip: Math.round((base + 1.25) * 4) / 4 };
    SH.splice(i + 1, 0, ns);
    SH[i + 2].top = ns.lip;
    S.cab.model.items.forEach(function (it) { if (it.shelf > i) it.shelf++; });
    S.cab.G = I.shelfGeom(S.cab.L);
    S.hsel = { t: 'sh', i: i + 1 };
    touch(); recomputeAll(); renderStage(); refreshPanel();
  }
  function removeShelf(i) {
    var lay = S.cab.model.lay, SH = lay.shelves;
    if (i >= SH.length - 1 || SH.length < 3) { toast('The floor and the last two shelves stay'); return; }
    pushHistory();
    var newTop = i > 0 ? S.cab.G.lipOf(i - 1) : SH[i].top;
    SH.splice(i, 1);
    SH[i].top = newTop;
    S.cab.model.items.forEach(function (it) {
      if (it.shelf > i) it.shelf--;
      else if (it.shelf === i) it.shelf = Math.max(0, i - 1);
    });
    S.cab.G = I.shelfGeom(S.cab.L);
    S.hsel = null;
    touch(); recomputeAll(); renderStage(); refreshPanel();
  }

  // ---- pointer gestures ----------------------------------------------------
  function onPointerDown(e) {
    if (e.button != null && e.button !== 0) return;
    var hd = e.target.closest && e.target.closest('.gnte-hnd');
    if (hd && S.stage.contains(hd)) { startHandle(e, hd); return; }
    var el = e.target.closest && e.target.closest('.gntc-ed');
    if (!el || !S.stage.contains(el)) { if (S.sel && !e.target.closest('.gnte-handle')) { select(null); } return; }
    var it = byKey(el.getAttribute('data-key'));
    if (!it) return;
    var isHandle = !!e.target.closest('.gnte-handle');
    if (S.sel !== it.key) select(it.key);
    e.preventDefault();
    var rect = S.stage.getBoundingClientRect();
    var hk0 = it.hookIdx != null && S.cab.L.hooks[it.hookIdx] ? { x: S.cab.L.hooks[it.hookIdx].x, y: S.cab.L.hooks[it.hookIdx].y } : null;
    var g = { it: it, sx: e.clientX, sy: e.clientY, x0: it.x, y0: edgeY(it), w0: it.reqW, resize: isHandle, moved: false, id: e.pointerId, rect: rect, hk0: hk0 };
    S.gesture = g;
    try { el.setPointerCapture(e.pointerId); } catch (err) { /* ok */ }
  }

  function onPointerMove(e) {
    if (S.hg) { moveHandle(e); return; }
    var g = S.gesture;
    if (!g || e.pointerId !== g.id) return;
    var it = g.it, dx = (e.clientX - g.sx) / g.rect.width * 100, dy = (e.clientY - g.sy) / g.rect.height * 100;
    if (!g.moved) {
      if (Math.abs(e.clientX - g.sx) + Math.abs(e.clientY - g.sy) < 3) return;
      g.moved = true;
      pushHistory();
    }
    if (g.resize) {
      var scale = it.place === 'back' ? S.cab.L.backScale : 1;
      var w = g.w0 + dx / scale;
      w = Math.max(2, Math.min(maxReqW(it), w));
      it.reqW = opts.snap ? Math.round(w * 2) / 2 : w;
    } else if (g.hk0) {                                  // a hooked piece moves its hook
      var hk = S.cab.L.hooks[it.hookIdx];
      hk.x = r2(Math.max(8, Math.min(92, g.hk0.x + dx))); hk.y = r2(Math.max(8, Math.min(92, g.hk0.y + dy)));
      if (opts.snap) { hk.x = Math.round(hk.x * 2) / 2; hk.y = Math.round(hk.y * 2) / 2; }
    } else {
      var x = g.x0 + dx;
      it.x = opts.snap ? Math.round(x * 2) / 2 : x;
      it.shelf = nearestShelf(it, g.y0 + dy);
    }
    recompute(it);
    touch();
    paintItem(it);
    var hint = S.panel.querySelector('[data-note]');
    if (hint) hint.textContent = 'Shelf ' + (it.shelf + 1) + ' \u00b7 x ' + r2(it.x) + '% \u00b7 width ' + r2(it.reqW) + '%';
  }

  function onPointerUp(e) {
    if (S.hg) { endHandle(e); return; }
    var g = S.gesture;
    if (!g || e.pointerId !== g.id) return;
    S.gesture = null;
    if (g.moved) { renderStage(); }
    refreshPanel();
  }

  function onKey(e) {
    if (!S) return;
    var tag = (e.target && e.target.tagName) || '';
    var typing = /INPUT|SELECT|TEXTAREA/.test(tag);
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (typing) { e.target.blur(); } else if (S.sel) { select(null); } else { close(); } return; }
    if (typing || !S.sel) return;
    var it = byKey(S.sel); if (!it) return;
    var big = e.shiftKey, k = e.key, handled = true;
    if (k === 'ArrowLeft') change(it, function (i) { i.x -= big ? 1 : 0.25; });
    else if (k === 'ArrowRight') change(it, function (i) { i.x += big ? 1 : 0.25; });
    else if (k === 'ArrowUp' && e.altKey) change(it, function (i) { i.raise = (i.raise || 0) + (big ? 2 : 0.5); });
    else if (k === 'ArrowDown' && e.altKey) change(it, function (i) { i.raise = Math.max(0, (i.raise || 0) - (big ? 2 : 0.5)); });
    else if (k === 'ArrowUp') change(it, function (i) { i.shelf -= 1; });
    else if (k === 'ArrowDown') change(it, function (i) { i.shelf += 1; });
    else if (k === '+' || k === '=') change(it, function (i) { i.reqW = Math.min(maxReqW(i), i.reqW + (big ? 2 : 0.5)); });
    else if (k === '-' || k === '_') change(it, function (i) { i.reqW = Math.max(2, i.reqW - (big ? 2 : 0.5)); });
    else if (k === ']') change(it, function (i) { i.z = (i.z || 0) + 1; });
    else if (k === '[') change(it, function (i) { i.z = Math.max(1, (i.z || 0) - 1); });
    else handled = false;
    if (handled) { e.preventDefault(); renderStage(); }
  }

  function onPanelInput(e) {
    var t = e.target, f = t.getAttribute && t.getAttribute('data-f');
    if (!f || !S.sel || e.type !== 'change') return;
    var it = byKey(S.sel), v = t.value;
    change(it, function (i) {
      if (f === 'shelf') i.shelf = (parseInt(v, 10) || 1) - 1;
      else if (f === 'place') { i.place = v; }
      else if (f === 'rot') { var d = parseFloat(v); i.rot = isFinite(d) ? Math.max(-80, Math.min(80, d)) : 0; }
      else if (f === 'hook') {
        var hn = parseInt(v, 10) || 0;
        if (hn > 0 && hn <= S.cab.L.hooks.length) { i.hookIdx = hn - 1; }
        else { if (i.hookIdx != null) { i.place = 'front'; i.hookY = null; } i.hookIdx = null; }
      }
      else { var n = parseFloat(v); if (isFinite(n)) i[f] = f === 'reqW' ? Math.max(2, Math.min(maxReqW(i), n)) : f === 'raise' ? Math.max(0, n) : n; }
    });
    renderStage();
  }

  function onPanelClick(e) {
    var o = e.target.closest && e.target.closest('[data-o]');
    if (o) { opts[o.getAttribute('data-o')] = o.checked; if (o.getAttribute('data-o') === 'guides') drawGuides(); return; }
    var li = e.target.closest && e.target.closest('[data-list] button');
    if (li) { select(li.getAttribute('data-key')); var el = elOf(S.sel); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' }); return; }
    var b = e.target.closest && e.target.closest('[data-act]');
    if (!b) return;
    var act = b.getAttribute('data-act'), it = S.sel ? byKey(S.sel) : null;
    if (act === 'front' && it) { change(it, function (i) { i.z = maxZ() + 1; }); renderStage(); }
    else if (act === 'back' && it) { change(it, function (i) { i.z = Math.max(1, minZ() - 1); }); renderStage(); }
    else if (act === 'reset-item' && it) { change(it, function (i) { applySnap(i, i.init); }); renderStage(); }
    else if (act === 'add-hook') addHook();
    else if (act === 'add-divider') addDivider();
    else if (act === 'add-shelf') addShelf();
    else if (act === 'del-handle') deleteHandle();
    else if (act === 'download') download();
    else if (act === 'copy') copy();
  }

  // ---- export --------------------------------------------------------------
  // v2: the manager's own shelving and arrangement, saved as data/layouts/<slug>.json.
  function buildLayoutJson(slug) {
    var cab = cabinets[slug], lay = JSON.parse(JSON.stringify(cab.model.lay));
    var prev = lay.items || {}, items = {};
    Object.keys(prev).forEach(function (k) { if (prev[k].hide) items[k] = prev[k]; });         // pieces folded into piles
    cab.model.items.forEach(function (it) {
      if (it.autoHang) return;                                                                 // placed by the "hang" rules
      var o = {};
      if (it.hookIdx != null) { o.hook = it.hookIdx; o.w = r2(it.reqW); o.z = it.z; }
      else {
        o.shelf = it.shelf; o.x = r2(it.x); o.w = r2(it.reqW); o.z = it.z; o.rows = it.rows;
        if (it.place !== 'front' || (prev[it.key] && prev[it.key].place === 'front')) o.place = it.place;   // keep an explicit 'front' that overrides a 'back' default
        if (it.raise) o.raise = r2(it.raise);
      }
      if (it.rot) o.rotate = r2(it.rot);
      if (prev[it.key] && prev[it.key].pile) o.pile = prev[it.key].pile;
      items[it.key] = o;
    });
    lay.items = items;
    return Promise.resolve(JSON.stringify(lay, null, 2) + '\n');
  }

  function buildJson() {
    if (I.v2 && S && S.slug) return buildLayoutJson(S.slug);
    var files = null;
    return I.loadFiles().then(function (f) {
      files = f;
      var out = JSON.parse(JSON.stringify(f.lockers || {}));
      Object.keys(cabinets).forEach(function (slug) {
        var cab = cabinets[slug];
        if (!cab.touched) return;                  // untouched cabinets stay exactly as they are
        var entry = out[slug] = out[slug] || { items: [] };
        entry.items = entry.items || [];
        cab.model.items.forEach(function (it) {
          var m = /^l(\d+)$/.exec(it.key), e;
          var pinned = opts.pinAll || !sameAs(it.init, it);
          if (!pinned) return;
          if (m) {
            e = entry.items[+m[1]];
            if (!e) return;
          } else {
            if (!it.awardId) { console.warn('Trophy editor: no award for ' + it.key + ', not saved.'); return; }
            e = { award: it.awardId };
            if (it.year) e.year = it.year;
            entry.items.push(e);
          }
          e.shelf = it.shelf;
          e.x = r2(it.x);
          e.w = r2(it.reqW);
          e.z = it.z;
          if (it.raise) e.raise = r2(it.raise); else delete e.raise;
          var award = it.awardId && files.awards[it.awardId];
          var dflt = (award && award.place) || 'front';
          if (it.rows !== 2) {
            if (it.place !== 'front') e.place = it.place;
            else if (e.place || dflt !== 'front') e.place = 'front';
            else delete e.place;
          }
        });
      });
      return JSON.stringify(out, null, 2) + '\n';
    });
  }
  function sameAs(a, it) { return a && a.shelf === it.shelf && a.x === it.x && a.reqW === it.reqW && a.z === it.z && a.place === it.place && (a.raise || 0) === (it.raise || 0); }

  function download() {
    buildJson().then(function (json) {
      var blob = new Blob([json], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = fileName();
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
      window.onbeforeunload = null;
      toast('Downloaded ' + fileName());
    });
  }
  function copy() {
    buildJson().then(function (json) {
      var done = function () { toast('Copied ' + fileName() + ' to the clipboard'); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(json).then(done, fallback);
      else fallback();
      function fallback() {
        var ta = document.createElement('textarea');
        ta.value = json; ta.style.cssText = 'position:fixed;opacity:0';
        document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); done(); } catch (err) { toast('Copy failed: use Download'); }
        ta.remove();
      }
    });
  }

  // ---- open / close --------------------------------------------------------
  function open(slug) {
    injectCss();
    I.injectCss();
    var mgrs = I.currentManagers();
    var first = I.managerBySlug(slug);
    if (!first) return;
    close();
    var overlay = document.createElement('div');
    overlay.className = 'gnte-overlay';
    overlay.innerHTML =
      '<div class="gnte-bar"><h2>Trophy case editor</h2>' +
        '<select aria-label="Manager">' + mgrs.map(function (m) { return '<option value="' + esc(m.slug) + '">' + esc(m.name) + '</option>'; }).join('') + '</select>' +
        '<button class="gnte-btn" data-act="undo">Undo</button>' +
        '<span style="flex:1"></span>' +
        '<button class="gnte-btn" data-act="exit">Exit editor</button></div>' +
      '<div class="gnte-main"><div class="gnte-stagewrap"><div data-wrap style="width:100%;display:flex;justify-content:center"></div></div>' +
      '<div class="gnte-panel">' + panelHtml() + '</div></div>';
    document.body.appendChild(overlay);
    document.documentElement.style.overflow = 'hidden';
    S = { overlay: overlay, wrap: overlay.querySelector('[data-wrap]'), panel: overlay.querySelector('.gnte-panel'),
          sel: null, stage: null, cab: null, gesture: null, undoBtn: overlay.querySelector('[data-act="undo"]') };
    var select_ = overlay.querySelector('select');
    select_.value = first.slug;
    select_.addEventListener('change', function () { load(select_.value); });
    overlay.querySelector('[data-act="undo"]').addEventListener('click', undo);
    overlay.querySelector('[data-act="exit"]').addEventListener('click', close);
    S.panel.addEventListener('click', onPanelClick);
    S.panel.addEventListener('change', onPanelInput);
    S.wrap.addEventListener('pointerdown', onPointerDown);
    S.wrap.addEventListener('pointermove', onPointerMove);
    S.wrap.addEventListener('pointerup', onPointerUp);
    S.wrap.addEventListener('pointercancel', onPointerUp);
    S.wrap.addEventListener('focusin', function (e) {
      var el = e.target.closest && e.target.closest('.gntc-ed');
      if (el && !S.gesture && S.sel !== el.getAttribute('data-key')) select(el.getAttribute('data-key'));
    });
    document.addEventListener('keydown', onKey, true);
    load(first.slug);
  }

  function load(slug) {
    S.wrap.innerHTML = '<p style="padding:3rem;color:#9fd0b0">Opening the cabinet\u2026</p>';
    history = [];
    S.sel = null;
    cabinetOf(slug).then(function (cab) {
      if (!S) return;
      S.slug = slug; S.cab = cab;
      var sel = S.overlay.querySelector('select'); if (sel) sel.value = slug;
      renderStage();
      refreshPanel();
    }).catch(function (err) {
      console.error('Trophy editor', err);
      if (S) S.wrap.innerHTML = '<p style="padding:3rem;color:#ff8a80">Could not open this cabinet.</p>';
    });
  }

  function close() {
    if (!S) return;
    document.removeEventListener('keydown', onKey, true);
    S.overlay.remove();
    document.documentElement.style.overflow = '';
    S = null;
  }

  window.GNTrophyEditor = { open: open, close: close, exportJson: buildJson, _cabinets: cabinets };
})();
