/*
 * Greenville Natives: Trophy Case engine.
 *
 *   window.GNTrophyCase.open(slug)          pop-up cabinet for one manager
 *   window.GNTrophyCase.renderRoom(el)      Trophy Room: every current cabinet
 *
 * A cabinet is one background image with award images layered on top,
 * placed by percent of the cabinet's size, so it scales from a phone to a
 * desktop without any per-size art.
 *
 * Content lives in data files, never in this code:
 *   data/awards.json   the award library (id, name, img, defaultWidth, auto, plate)
 *   data/lockers.json  hand-placed items per manager (shelf, x, w, story, link)
 *   data/cabinet.json  where the shelves sit on the cabinet art (optional)
 *
 * Automatic awards (titles, 2nd, 3rd, best record, points leader, last place,
 * weekly highs) are worked out from the Sheet data the page already loaded
 * (DATA.*). Any of them without a lockers.json entry is placed by the engine.
 *
 * Art: when a PNG named in awards.json / lockers.json exists it is used;
 * until then a built-in SVG placeholder is drawn in its place.
 */
(function () {
  'use strict';

  var CABINET_PNG = 'img/trophy-case/awards/cabinet.png';

  // Shelf geometry of the built-in placeholder cabinet (800 x 1000).
  // data/cabinet.json can override any of it; its "png" block is used once
  // cabinet.png exists, so shelves can be lined up with the real art there.
  var DEFAULT_LAYOUT = {
    aspect: 0.8,                       // width / height (PNG: read from the image)
    inner: { left: 8, right: 92 },     // usable shelf span, % of width
    gap: 1.5,                          // space between items, % of width
    shelves: [                         // % of height: top = ceiling, base = shelf surface
      { top: 8.0, base: 23.8 },
      { top: 25.2, base: 41.0 },
      { top: 42.4, base: 58.2 },
      { top: 59.6, base: 75.4 },
      { top: 76.8, base: 92.6 }
    ],
    namePlate: { left: 37.5, top: 2.2, width: 25, height: 3.4 },
    // Where the blank year plate sits on an award, % of the award's own box.
    plates: {
      'default': { left: 28, width: 44, bottom: 7, height: 13 }
    }
  };

  // Which automatic awards the engine places, in order, and where.
  // dir: +1 fills downward from the shelf, -1 fills upward (shame items).
  var AUTO_GROUPS = [
    { autos: ['champion'], shelf: 0, dir: 1 },
    { autos: ['runnerUp', 'third'], shelf: 1, dir: 1 },
    { autos: ['regSeasonBest', 'pointsLeader', 'weeklyHigh'], shelf: 2, dir: 1 },
    { autos: ['lastPlace'], shelf: -1, dir: -1 }   // -1 = bottom shelf
  ];

  var AUTO_LABEL = {
    champion: 'League Champion', runnerUp: 'Runner-up', third: 'Third Place',
    regSeasonBest: 'Best Regular Season', pointsLeader: 'Points Leader',
    lastPlace: 'Last Place', weeklyHigh: 'Weekly High Scores'
  };

  // ---------------------------------------------------------------------------
  // Placeholder art (inline SVG). Thick dark outline, flat shading, like the
  // art spec, so the layout reads right before the real PNGs arrive.
  // ---------------------------------------------------------------------------
  var OL = 'stroke="#1b1208" stroke-width="6" stroke-linejoin="round"';
  var BASE = '<rect x="30" y="150" width="100" height="44" rx="5" fill="#4a2c17" ' + OL + '/>' +
             '<rect x="45" y="160" width="70" height="26" rx="2" fill="#b89a5a" stroke="#1b1208" stroke-width="3"/>';

  function cupSvg(fill, shade) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 200">' +
      '<path d="M32 34 C6 34 6 78 40 86" fill="none" ' + OL.replace('6"', '9"') + '/>' +
      '<path d="M32 34 C6 34 6 78 40 86" fill="none" stroke="' + fill + '" stroke-width="4"/>' +
      '<path d="M128 34 C154 34 154 78 120 86" fill="none" ' + OL.replace('6"', '9"') + '/>' +
      '<path d="M128 34 C154 34 154 78 120 86" fill="none" stroke="' + fill + '" stroke-width="4"/>' +
      '<path d="M30 18 H130 V58 C130 98 106 118 80 118 C54 118 30 98 30 58 Z" fill="' + fill + '" ' + OL + '/>' +
      '<path d="M100 26 V60 C100 90 92 104 80 110 C104 104 120 88 120 58 V26 Z" fill="' + shade + '"/>' +
      '<rect x="70" y="118" width="20" height="22" fill="' + shade + '" ' + OL + '/>' +
      '<rect x="52" y="138" width="56" height="13" rx="3" fill="' + fill + '" ' + OL + '/>' +
      BASE + '</svg>';
  }

  var PLACEHOLDERS = {
    cabinet:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000">' +
      '<defs><linearGradient id="w" x1="0" x2="1"><stop offset="0" stop-color="#5b3419"/><stop offset=".5" stop-color="#7a4823"/><stop offset="1" stop-color="#5b3419"/></linearGradient>' +
      '<radialGradient id="l" cx=".5" cy="0" r=".9"><stop offset="0" stop-color="#2f6b46"/><stop offset="1" stop-color="#0d2a1a"/></radialGradient>' +
      '<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".10"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>' +
      '<rect x="5" y="5" width="790" height="990" rx="18" fill="url(#w)" stroke="#1b1208" stroke-width="10"/>' +
      '<rect x="50" y="80" width="700" height="860" fill="#0d2a1a" stroke="#1b1208" stroke-width="6"/>' +
      [80, 252, 424, 596, 768].map(function (t) {
        return '<rect x="53" y="' + t + '" width="694" height="158" fill="url(#l)"/>' +
          '<rect x="44" y="' + (t + 158) + '" width="712" height="16" fill="#9a6535" stroke="#1b1208" stroke-width="5"/>' +
          '<rect x="47" y="' + (t + 160) + '" width="706" height="4" fill="#c38a52"/>';
      }).join('') +
      '<rect x="295" y="18" width="210" height="40" rx="6" fill="#c9a24a" stroke="#1b1208" stroke-width="5"/>' +
      '<polygon points="60,85 230,85 60,520" fill="url(#g)"/><polygon points="560,85 740,85 740,700 690,700" fill="url(#g)" opacity=".6"/>' +
      '<rect x="20" y="960" width="40" height="30" fill="#3d2311"/><rect x="740" y="960" width="40" height="30" fill="#3d2311"/>' +
      '</svg>',
    champion: cupSvg('#F2C14E', '#C8932B'),
    'runner-up': cupSvg('#D3D8DF', '#8E96A3'),
    third: cupSvg('#D99257', '#9A5B2C'),
    crown:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 200">' +
      '<path d="M26 128 L18 52 L52 86 L80 40 L108 86 L142 52 L134 128 Z" fill="#F2C14E" ' + OL + '/>' +
      '<path d="M108 86 L142 52 L134 128 L110 128 Z" fill="#C8932B"/>' +
      '<circle cx="18" cy="50" r="8" fill="#F2C14E" ' + OL.replace('6"', '4"') + '/><circle cx="80" cy="38" r="8" fill="#F2C14E" ' + OL.replace('6"', '4"') + '/><circle cx="142" cy="50" r="8" fill="#F2C14E" ' + OL.replace('6"', '4"') + '/>' +
      '<circle cx="80" cy="104" r="9" fill="#c0392b" stroke="#1b1208" stroke-width="4"/>' +
      '<rect x="24" y="126" width="112" height="16" rx="4" fill="#7a1f2b" ' + OL + '/>' + BASE + '</svg>',
    'golden-football':
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 200">' +
      '<ellipse cx="80" cy="74" rx="62" ry="38" transform="rotate(-18 80 74)" fill="#F2C14E" ' + OL + '/>' +
      '<path d="M48 62 L112 86" stroke="#fff6d8" stroke-width="5"/>' +
      '<path d="M62 60 L58 72 M74 64 L70 76 M86 68 L82 80 M98 72 L94 84" stroke="#fff6d8" stroke-width="4"/>' +
      '<rect x="72" y="108" width="16" height="32" fill="#C8932B" ' + OL + '/>' +
      '<rect x="52" y="138" width="56" height="13" rx="3" fill="#F2C14E" ' + OL + '/>' + BASE + '</svg>',
    'toilet-bowl':
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 200">' +
      '<rect x="88" y="14" width="46" height="62" rx="6" fill="#e9edf1" ' + OL + '/>' +
      '<rect x="96" y="22" width="12" height="6" rx="2" fill="#9aa3ad"/>' +
      '<path d="M22 76 H138 C138 108 116 124 98 126 L104 150 H56 L62 126 C44 124 22 108 22 76 Z" fill="#e9edf1" ' + OL + '/>' +
      '<ellipse cx="80" cy="78" rx="52" ry="9" fill="#9fd3e8" stroke="#1b1208" stroke-width="4"/>' +
      '<path d="M96 96 C112 100 124 92 130 82 L130 92 C124 108 110 116 96 118 Z" fill="#b9c2cb"/>' +
      BASE + '</svg>',
    'weekly-high':
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 200">' +
      [[44, 112, '#C9CED6'], [116, 112, '#D99257'], [80, 128, '#F2C14E']].map(function (m) {
        var x = m[0], y = m[1];
        return '<path d="M' + (x - 18) + ' ' + (y - 96) + ' L' + (x - 6) + ' ' + (y - 34) + ' L' + (x + 6) + ' ' + (y - 34) + ' L' + (x + 18) + ' ' + (y - 96) + ' Z" fill="#0B6836" stroke="#1b1208" stroke-width="4"/>' +
          '<circle cx="' + x + '" cy="' + y + '" r="34" fill="' + m[2] + '" ' + OL + '/>' +
          '<path d="M' + x + ' ' + (y - 18) + ' l5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1z" fill="#fff" opacity=".85"/>';
      }).join('') + '</svg>',
    'draft-steal': medalSvg('#F2C14E', '$'),
    'medal-qb': medalSvg('#F2C14E', 'QB'),
    'medal-rb': medalSvg('#F2C14E', 'RB'),
    'medal-wr': medalSvg('#F2C14E', 'WR'),
    'medal-te': medalSvg('#F2C14E', 'TE'),
    rivalry:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">' +
      '<path d="M40 30 C4 30 4 92 54 96 M160 30 C196 30 196 92 146 96" fill="none" stroke="#1b1208" stroke-width="10"/>' +
      '<path d="M40 30 C4 30 4 92 54 96 M160 30 C196 30 196 92 146 96" fill="none" stroke="#C9CED6" stroke-width="5"/>' +
      '<path d="M36 16 H164 V58 C164 100 132 122 100 122 C68 122 36 100 36 58 Z" fill="#C9CED6" ' + OL + '/>' +
      '<text x="100" y="78" font-family="Oswald,Impact,sans-serif" font-size="36" font-weight="700" text-anchor="middle" fill="#1b1208">VS</text>' +
      '<rect x="88" y="122" width="24" height="22" fill="#8E96A3" ' + OL + '/>' +
      '<rect x="40" y="142" width="120" height="52" rx="5" fill="#4a2c17" ' + OL + '/></svg>',
    'caddy-bowl':
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 200">' +
      '<path d="M92 6 V60" stroke="#1b1208" stroke-width="6"/><path d="M95 8 L128 20 L95 32 Z" fill="#c0392b" stroke="#1b1208" stroke-width="4"/>' +
      '<path d="M34 54 H126 V74 C126 104 104 120 80 120 C56 120 34 104 34 74 Z" fill="#F2C14E" ' + OL + '/>' +
      '<circle cx="62" cy="46" r="14" fill="#fff" stroke="#1b1208" stroke-width="5"/>' +
      '<rect x="70" y="118" width="20" height="22" fill="#C8932B" ' + OL + '/>' +
      '<rect x="52" y="138" width="56" height="13" rx="3" fill="#F2C14E" ' + OL + '/>' + BASE + '</svg>',
    frame:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 150">' +
      '<rect x="6" y="6" width="168" height="130" rx="4" fill="#9a6535" ' + OL + '/>' +
      '<rect x="22" y="22" width="136" height="98" fill="#9fd3e8" stroke="#1b1208" stroke-width="4"/>' +
      '<path d="M22 120 L70 66 L100 98 L120 80 L158 120 Z" fill="#0B6836" stroke="#1b1208" stroke-width="4"/>' +
      '<circle cx="128" cy="46" r="10" fill="#F2C14E"/>' +
      '<path d="M60 136 L50 146 M120 136 L130 146" stroke="#1b1208" stroke-width="6"/></svg>',
    gavel:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 140">' +
      '<rect x="20" y="104" width="120" height="26" rx="6" fill="#4a2c17" ' + OL + '/>' +
      '<rect x="40" y="96" width="80" height="12" rx="3" fill="#7a4823" ' + OL + '/>' +
      '<g transform="rotate(-28 110 60)"><rect x="96" y="54" width="96" height="14" rx="6" fill="#9a6535" ' + OL + '/>' +
      '<rect x="60" y="24" width="44" height="72" rx="8" fill="#7a4823" ' + OL + '/>' +
      '<rect x="56" y="34" width="52" height="10" fill="#c9a24a" stroke="#1b1208" stroke-width="3"/><rect x="56" y="76" width="52" height="10" fill="#c9a24a" stroke="#1b1208" stroke-width="3"/></g></svg>',
    generic:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 200">' +
      '<rect x="26" y="20" width="108" height="130" rx="8" fill="#7a4823" ' + OL + '/>' +
      '<rect x="40" y="34" width="80" height="102" rx="4" fill="#c9a24a" stroke="#1b1208" stroke-width="4"/>' +
      '<path d="M80 52 l9 19 21 2-16 14 5 21-19-11-19 11 5-21-16-14 21-2z" fill="#fff6d8" stroke="#1b1208" stroke-width="3"/>' +
      BASE + '</svg>'
  };

  function medalSvg(fill, text) {
    var size = text.length > 1 ? 30 : 40;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 180">' +
      '<path d="M30 4 L52 92 H68 L90 4 Z" fill="#0B6836" stroke="#1b1208" stroke-width="5" stroke-linejoin="round"/>' +
      '<path d="M50 4 L60 60 L70 4 Z" fill="#EDEDEE"/>' +
      '<circle cx="60" cy="124" r="46" fill="' + fill + '" ' + OL + '/>' +
      '<circle cx="60" cy="124" r="34" fill="none" stroke="#C8932B" stroke-width="4"/>' +
      '<text x="60" y="' + (124 + size * 0.36) + '" font-family="Oswald,Impact,sans-serif" font-size="' + size + '" font-weight="700" text-anchor="middle" fill="#1b1208">' + text + '</text></svg>';
  }

  function svgUri(svg) { return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); }
  function svgAspect(svg) {
    var m = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg);
    return m ? parseFloat(m[1]) / parseFloat(m[2]) : 1;
  }

  // Which placeholder stands in for an image path that has no PNG yet.
  function placeholderFor(path, awardId) {
    if (awardId && PLACEHOLDERS[awardId]) return PLACEHOLDERS[awardId];
    var stem = String(path || '').split('/').pop().replace(/\.[a-z0-9]+$/i, '').toLowerCase();
    if (PLACEHOLDERS[stem]) return PLACEHOLDERS[stem];
    var keys = Object.keys(PLACEHOLDERS);
    for (var i = 0; i < keys.length; i++) {
      if (keys[i] !== 'cabinet' && stem.indexOf(keys[i]) !== -1) return PLACEHOLDERS[keys[i]];
    }
    return PLACEHOLDERS.generic;
  }

  // ---------------------------------------------------------------------------
  // Small helpers
  // ---------------------------------------------------------------------------
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function low(s) { return String(s == null ? '' : s).trim().toLowerCase(); }
  function num(v) { var n = parseFloat(v); return isFinite(n) ? n : null; }
  function fmtPts(v) { var n = num(v); return n == null ? '' : (Math.round(n * 10) / 10).toString(); }
  function titleCase(s) { return String(s).replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); }); }

  function siteData() { return (typeof DATA !== 'undefined' && DATA) ? DATA : null; }
  function avatarMap() { return (typeof MANAGER_AVATARS !== 'undefined' && MANAGER_AVATARS) ? MANAGER_AVATARS : {}; }
  function slugForName(name) {
    if (typeof managerAvatar === 'function') return managerAvatar(name);
    return avatarMap()[low(name)] || null;
  }
  function dataReady() { var d = siteData(); return !!(d && d.champs && d.champs.length); }

  // The 10 current managers: slug, display name, palette.
  function currentManagers() {
    var map = avatarMap();
    var names = (typeof CURRENT_MEMBERS !== 'undefined') ? CURRENT_MEMBERS : Object.keys(map);
    var out = [];
    names.forEach(function (n) {
      var slug = slugForName(n);
      if (slug) out.push({ slug: slug, name: titleCase(n), key: n });
    });
    return out;
  }
  function managerBySlug(slugOrName) {
    var s = low(slugOrName);
    var list = currentManagers();
    for (var i = 0; i < list.length; i++) if (list[i].slug === s) return list[i];
    var bySlug = slugForName(slugOrName);
    if (bySlug) for (var j = 0; j < list.length; j++) if (list[j].slug === bySlug) return list[j];
    // A manager with an avatar who is not in CURRENT_MEMBERS.
    var map = avatarMap();
    for (var k in map) if (map[k] === s) return { slug: s, name: titleCase(k), key: k };
    return null;
  }
  function palette(m) {
    if (typeof MEMBER_PALETTES === 'undefined' || !m) return null;
    var keys = Object.keys(MEMBER_PALETTES);
    for (var i = 0; i < keys.length; i++) if (low(keys[i]) === low(m.key)) return MEMBER_PALETTES[keys[i]];
    return null;
  }

  // ---------------------------------------------------------------------------
  // Loading: data files, image probes, the page's own data
  // ---------------------------------------------------------------------------
  var filesPromise = null;
  function getJson(path, fallback) {
    return fetch(path, { cache: 'no-cache' })
      .then(function (r) { if (!r.ok) throw new Error(path + ' ' + r.status); return r.json(); })
      .catch(function (err) { console.warn('Trophy case: ' + path + ' not loaded.', err); return fallback; });
  }
  function loadFiles() {
    if (!filesPromise) {
      filesPromise = Promise.all([
        getJson('data/awards.json', []),
        getJson('data/lockers.json', {}),
        getJson('data/cabinet.json', {})
      ]).then(function (r) {
        var byId = {}, byAuto = {};
        (Array.isArray(r[0]) ? r[0] : []).forEach(function (a) {
          if (!a || !a.id) return;
          byId[a.id] = a;
          if (a.auto && !byAuto[a.auto]) byAuto[a.auto] = a;
        });
        return { awards: byId, awardByAuto: byAuto, lockers: r[1] || {}, cabinet: r[2] || {} };
      });
    }
    return filesPromise;
  }

  var probes = {};
  // Resolves to { src, aspect, real } for an image path: the PNG when it
  // loads, otherwise the matching placeholder.
  function resolveImage(path, awardId) {
    var key = path + '|' + (awardId || '');
    if (!probes[key]) {
      probes[key] = new Promise(function (resolve) {
        var fallback = function () {
          var svg = awardId === 'cabinet' ? PLACEHOLDERS.cabinet : placeholderFor(path, awardId);
          resolve({ src: svgUri(svg), aspect: svgAspect(svg), real: false });
        };
        if (!path) return fallback();
        var im = new Image();
        im.onload = function () {
          if (im.naturalWidth && im.naturalHeight) resolve({ src: path, aspect: im.naturalWidth / im.naturalHeight, real: true });
          else fallback();
        };
        im.onerror = fallback;
        im.src = path;
      });
    }
    return probes[key];
  }

  function whenDataReady() {
    return new Promise(function (resolve) {
      if (dataReady()) return resolve();
      var waited = 0;
      var t = setInterval(function () {
        waited += 200;
        if (dataReady() || waited > 60000) { clearInterval(t); resolve(); }
      }, 200);
    });
  }

  function layoutFor(files, cabinetImg) {
    var cfg = files.cabinet || {};
    var over = cabinetImg.real ? (cfg.png || cfg.placeholder || {}) : (cfg.placeholder || {});
    var L = JSON.parse(JSON.stringify(DEFAULT_LAYOUT));
    ['inner', 'namePlate'].forEach(function (k) { if (over[k]) L[k] = Object.assign({}, L[k], over[k]); });
    if (over.namePlate === null) L.namePlate = null;   // the art has no name plaque
    if (Array.isArray(over.shelves) && over.shelves.length) L.shelves = over.shelves;
    if (typeof over.gap === 'number') L.gap = over.gap;
    if (over.plates) L.plates = Object.assign({}, L.plates, over.plates);
    L.aspect = cabinetImg.real ? cabinetImg.aspect : (over.aspect || L.aspect);
    return L;
  }

  // ---------------------------------------------------------------------------
  // Automatic awards from DATA
  // ---------------------------------------------------------------------------
  var autoCache = null, autoCacheKey = '';

  function computeAutoAwards() {
    var D = siteData();
    if (!D) return {};
    var key = (D.champs || []).length + '|' + (D.yby || []).length + '|' + (D.regularSeason || []).length;
    if (autoCache && key === autoCacheKey) return autoCache;

    var out = {};
    function add(name, entry) {
      var slug = slugForName(name);
      if (!slug) return;
      (out[slug] = out[slug] || []).push(entry);
    }
    function playoffGame(year, round, name) {
      var games = D.playoffs || [];
      for (var i = 0; i < games.length; i++) {
        var g = games[i];
        if (parseInt(g.year, 10) === year && String(g.round || '').toUpperCase() === round && low(g.team) === low(name)) return g;
      }
      return null;
    }
    function teamName(year, name) {
      if (typeof CHAMP_EXTRAS === 'undefined') return '';
      var ex = CHAMP_EXTRAS[year];
      return ex && low(ex.owner) === low(name) ? ex.team : '';
    }

    var completed = {};
    (D.champs || []).forEach(function (c) {
      var y = parseInt(c.year, 10);
      if (!y) return;
      completed[y] = true;
      if (c.first) {
        var g = playoffGame(y, 'CHAMP', c.first);
        var tn = teamName(y, c.first);
        add(c.first, {
          auto: 'champion', year: y,
          story: 'Won the ' + y + ' title' + (tn ? ' as \u201c' + tn + '\u201d' : '') +
            (g && g.opponent ? ', beating ' + g.opponent + ' ' + fmtPts(g.score) + '\u2013' + fmtPts(g.pa) + ' in the final.' : '.')
        });
      }
      if (c.second) {
        var g2 = playoffGame(y, 'CHAMP', c.second);
        add(c.second, {
          auto: 'runnerUp', year: y,
          story: 'Reached the ' + y + ' final' +
            (g2 && g2.opponent ? ' and lost to ' + g2.opponent + ' ' + fmtPts(g2.score) + '\u2013' + fmtPts(g2.pa) + '.' : '.')
        });
      }
      if (c.third) {
        var g3 = playoffGame(y, 'THIRD', c.third);
        add(c.third, {
          auto: 'third', year: y,
          story: 'Took third place in ' + y +
            (g3 && g3.opponent ? ', beating ' + g3.opponent + ' ' + fmtPts(g3.score) + '\u2013' + fmtPts(g3.pa) + '.' : '.')
        });
      }
      if (c.last) add(c.last, { auto: 'lastPlace', year: y, story: 'Finished last in ' + y + '.' });
    });

    // Best regular-season record and most points, per completed season.
    var byYear = {};
    (D.yby || []).forEach(function (r) {
      var y = parseInt(r.year, 10);
      if (completed[y]) (byYear[y] = byYear[y] || []).push(r);
    });
    Object.keys(byYear).forEach(function (y) {
      var rows = byYear[y];
      var w = function (r) { var v = num(r.rsWins); return v == null ? (num(r.wins) || 0) : v; };
      var l = function (r) { var v = num(r.rsLosses); return v == null ? (num(r.losses) || 0) : v; };
      var best = rows.slice().sort(function (a, b) { return w(b) - w(a) || l(a) - l(b) || (num(b.pf) || 0) - (num(a.pf) || 0); })[0];
      if (best) add(best.team, {
        auto: 'regSeasonBest', year: +y,
        story: 'Best regular-season record in ' + y + ': ' + w(best) + '\u2013' + l(best) + ', ' + fmtPts(best.pf) + ' points.'
      });
      var top = rows.slice().sort(function (a, b) { return (num(b.pf) || 0) - (num(a.pf) || 0); })[0];
      if (top && num(top.pf)) add(top.team, {
        auto: 'pointsLeader', year: +y,
        story: 'Scored the most regular-season points in ' + y + ': ' + fmtPts(top.pf) + '.'
      });
    });

    // Weekly high scores: one medal stack with a count.
    var weeks = {};
    (D.regularSeason || []).forEach(function (r) {
      if (!r.year || !r.week || num(r.pointsFor) == null) return;
      (weeks[r.year + '|' + r.week] = weeks[r.year + '|' + r.week] || []).push(r);
    });
    var highs = {};
    Object.keys(weeks).forEach(function (k) {
      var rows = weeks[k];
      var max = Math.max.apply(null, rows.map(function (r) { return num(r.pointsFor); }));
      if (!(max > 0)) return;
      rows.forEach(function (r) {
        if (num(r.pointsFor) !== max) return;
        var slug = slugForName(r.team);
        if (!slug) return;
        var h = highs[slug] = highs[slug] || { count: 0, best: null, name: r.team };
        h.count++;
        if (!h.best || max > h.best.pts) h.best = { pts: max, year: r.year, week: r.week };
      });
    });
    Object.keys(highs).forEach(function (slug) {
      var h = highs[slug];
      (out[slug] = out[slug] || []).push({
        auto: 'weeklyHigh', year: null, count: h.count,
        story: 'Top score of the week ' + h.count + ' time' + (h.count === 1 ? '' : 's') + ' in the regular season.' +
          (h.best ? ' Best: ' + fmtPts(h.best.pts) + ' in week ' + h.best.week + ', ' + h.best.year + '.' : '')
      });
    });

    autoCache = out;
    autoCacheKey = key;
    return out;
  }

  // ---------------------------------------------------------------------------
  // Building one cabinet: items, sizes, positions
  // ---------------------------------------------------------------------------
  function buildCabinet(slug, files) {
    var autos = (computeAutoAwards()[slug] || []).slice();
    var locker = (files.lockers && files.lockers[slug] && files.lockers[slug].items) || [];
    var claimed = {};
    var items = [];

    locker.forEach(function (it, i) {
      if (!it) return;
      var award = it.award ? files.awards[it.award] : null;
      if (it.award && !award) { console.warn('Trophy case: unknown award "' + it.award + '" for ' + slug); return; }
      var autoType = award && award.auto;
      var year = it.year != null ? parseInt(it.year, 10) : null;
      var earned = null;
      if (autoType) {
        var ck = autoType + '|' + (autoType === 'weeklyHigh' ? '' : year);
        claimed[ck] = true;
        earned = autos.filter(function (a) { return a.auto + '|' + (a.auto === 'weeklyHigh' ? '' : a.year) === ck; })[0] || null;
      }
      items.push({
        key: 'l' + i,
        awardId: award ? award.id : null,
        img: it.custom || (award && award.img) || '',
        name: it.label || (award && award.name) || 'Keepsake',
        year: year,
        count: autoType === 'weeklyHigh' ? (earned ? earned.count : it.count || null) : (it.count || null),
        story: it.story || (earned && earned.story) || '',
        link: it.link || '',
        plate: !!(award && award.plate && year),
        shelf: it.shelf, x: it.x, w: it.w || (award && award.defaultWidth) || 12, z: it.z,
        placed: typeof it.shelf === 'number' && typeof it.x === 'number'
      });
    });

    autos.forEach(function (a) {
      var ck = a.auto + '|' + (a.auto === 'weeklyHigh' ? '' : a.year);
      if (claimed[ck]) return;
      var award = files.awardByAuto[a.auto];
      items.push({
        key: 'a-' + a.auto + '-' + (a.year || ''),
        auto: a.auto,
        awardId: award ? award.id : null,
        img: award ? award.img : '',
        name: (award && award.name) || AUTO_LABEL[a.auto],
        year: a.year, count: a.count || null,
        story: a.story, link: '',
        plate: !!(award && award.plate && a.year),
        w: (award && award.defaultWidth) || 12,
        placed: false
      });
    });
    return items;
  }

  // Fits item sizes to the shelves and gives the unplaced ones a spot.
  function placeItems(items, L, images) {
    var nS = L.shelves.length;
    var clear = function (s) { var sh = L.shelves[s]; return sh.base - sh.top; };
    // Height in % of cabinet height for a width in % of cabinet width.
    var hOf = function (w, ar) { return (w / ar) * L.aspect; };
    var fit = function (it, s) {
      var ar = images[it.key].aspect || 1;
      var maxW = clear(s) * 0.96 * ar / L.aspect;
      if (it.w > maxW) it.w = maxW;
      it.h = hOf(it.w, ar);
    };

    var occupied = [];
    for (var s = 0; s < nS; s++) occupied.push([]);
    items.forEach(function (it) {
      if (!it.placed) return;
      it.shelf = Math.max(0, Math.min(nS - 1, it.shelf));
      fit(it, it.shelf);
      occupied[it.shelf].push([it.x, it.x + it.w]);
    });

    function freeSpot(s, w) {
      var spans = occupied[s].slice().sort(function (a, b) { return a[0] - b[0]; });
      var cursor = L.inner.left;
      for (var i = 0; i <= spans.length; i++) {
        var end = i < spans.length ? spans[i][0] - L.gap : L.inner.right;
        if (end - cursor >= w - 0.01) return cursor;
        if (i < spans.length) cursor = Math.max(cursor, spans[i][1] + L.gap);
      }
      return null;
    }
    function shelfOrder(start, dir) {
      var order = [];
      for (var k = 0; k < nS; k++) order.push(((start + dir * k) % nS + nS) % nS);
      return order;
    }

    var autoOnShelf = [];
    for (var s2 = 0; s2 < nS; s2++) autoOnShelf.push([]);

    AUTO_GROUPS.forEach(function (g) {
      var start = g.shelf < 0 ? nS - 1 : Math.min(g.shelf, nS - 1);
      var group = items.filter(function (it) { return !it.placed && it.auto && g.autos.indexOf(it.auto) !== -1; });
      group.sort(function (a, b) {
        return g.autos.indexOf(a.auto) - g.autos.indexOf(b.auto) || (a.year || 0) - (b.year || 0);
      });
      if (!group.length) return;

      // Keep a group on its own shelf when shrinking it a little makes it fit.
      group.forEach(function (it) { fit(it, start); });
      var free = L.inner.right - L.inner.left - occupied[start].reduce(function (t, sp) { return t + (sp[1] - sp[0]) + L.gap; }, 0);
      var need = group.reduce(function (t, it) { return t + it.w; }, 0) + L.gap * (group.length - 1);
      var gaps = L.gap * (group.length - 1);
      if (need > free && free > gaps && need * 0.72 <= free) {
        var k = (free - gaps) / (need - gaps) * 0.995;
        group.forEach(function (it) { it.w *= k; it.h *= k; });
      }

      group.forEach(function (it) {
        var order = shelfOrder(start, g.dir);
        for (var tries = 0; tries < 3 && !it.placed; tries++) {
          for (var i = 0; i < order.length; i++) {
            var sh = order[i];
            fit(it, sh);
            var x = freeSpot(sh, it.w);
            if (x != null) {
              it.shelf = sh; it.x = x; it.placed = true;
              occupied[sh].push([x, x + it.w]);
              autoOnShelf[sh].push(it);
              break;
            }
          }
          if (!it.placed) { it.w *= 0.8; }
        }
        if (!it.placed) {          // full cabinet: overlap at the front of the start shelf
          it.shelf = start; it.x = L.inner.left; it.placed = true; it.z = 30;
          fit(it, start);
        }
      });
    });

    // Center engine-placed rows on shelves that have no hand-placed items.
    for (var s3 = 0; s3 < nS; s3++) {
      var row = autoOnShelf[s3];
      if (!row.length || row.length !== occupied[s3].length) continue;
      var minX = Math.min.apply(null, row.map(function (it) { return it.x; }));
      var maxX = Math.max.apply(null, row.map(function (it) { return it.x + it.w; }));
      var shift = (L.inner.left + L.inner.right) / 2 - (minX + maxX) / 2;
      row.forEach(function (it) { it.x += shift; });
    }
    return items;
  }

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------
  var CSS = [
    '.gntc-stage{position:relative;width:100%;container-type:inline-size;user-select:none;-webkit-user-select:none}',
    '.gntc-stage>.gntc-bg{position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none}',
    '.gntc-item{position:absolute;padding:0;margin:0;border:0;background:none;cursor:pointer;border-radius:4px;transition:transform .15s ease,filter .15s ease;transform-origin:50% 100%}',
    '.gntc-item>img{display:block;width:100%;height:100%;object-fit:contain;object-position:50% 100%;pointer-events:none;filter:drop-shadow(0 .6cqw .5cqw rgba(0,0,0,.45))}',
    '.gntc-item:hover,.gntc-item.is-active{transform:translateY(-1.5%) scale(1.04);filter:brightness(1.08)}',
    '.gntc-item:focus-visible{outline:3px solid #F2C14E;outline-offset:2px}',
    '.gntc-mini .gntc-item{cursor:inherit;pointer-events:none}',
    '.gntc-plate{position:absolute;display:flex;align-items:center;justify-content:center;font-family:Oswald,sans-serif;font-weight:700;letter-spacing:.04em;color:#2b1a08;line-height:1;pointer-events:none;text-shadow:0 1px 0 rgba(255,255,255,.35)}',
    '.gntc-count{position:absolute;top:-4%;right:-6%;min-width:42%;aspect-ratio:1;border-radius:999px;background:#c0392b;color:#fff;border:.25cqw solid #1b1208;display:flex;align-items:center;justify-content:center;font-family:Oswald,sans-serif;font-weight:700;line-height:1;pointer-events:none}',
    '.gntc-name{position:absolute;display:flex;align-items:center;justify-content:center;font-family:Oswald,sans-serif;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#2b1a08;font-size:2.1cqw;white-space:nowrap;overflow:hidden;pointer-events:none}',
    '.gntc-card{position:absolute;z-index:60;width:min(17rem,calc(100% - 8px));padding:.75rem .9rem;border-radius:.75rem;background:rgba(0,26,13,.97);border:1px solid #F2C14E;box-shadow:0 10px 30px rgba(0,0,0,.55);color:#fff;font-size:.85rem;line-height:1.35}',
    '.gntc-card[hidden]{display:none}',
    '.gntc-overlay{position:fixed;inset:0;z-index:3000;display:flex;align-items:flex-start;justify-content:center;overflow-y:auto;background:rgba(0,0,0,.82);padding:1rem .75rem;overscroll-behavior:contain}',
    '@media (min-width:768px){.gntc-overlay{align-items:center;padding:2rem}}',
    '.gntc-dialog{animation:gntcIn .18s ease-out}',
    '@keyframes gntcIn{from{opacity:0;transform:translateY(10px) scale(.98)}to{opacity:1;transform:none}}',
    '@media (prefers-reduced-motion:reduce){.gntc-dialog{animation:none}.gntc-item{transition:none}.gntc-item:hover,.gntc-item.is-active{transform:none}}',
    '.gntc-room-card:hover .gntc-stage,.gntc-room-card:focus-visible .gntc-stage{filter:brightness(1.07)}'
  ].join('\n');

  function injectCss() {
    if (document.getElementById('gntc-css')) return;
    var st = document.createElement('style');
    st.id = 'gntc-css';
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  // Resolves to everything needed to draw one cabinet.
  function prepare(slug) {
    return Promise.all([loadFiles(), whenDataReady()]).then(function (r) {
      var files = r[0];
      var items = buildCabinet(slug, files);
      return Promise.all([resolveImage(CABINET_PNG, 'cabinet')].concat(items.map(function (it) {
        return resolveImage(it.img, it.awardId);
      }))).then(function (imgs) {
        var cab = imgs[0];
        var L = layoutFor(files, cab);
        var images = {};
        items.forEach(function (it, i) { images[it.key] = imgs[i + 1]; });
        placeItems(items, L, images);
        return { slug: slug, files: files, items: items, images: images, layout: L, cabinet: cab };
      });
    });
  }

  function itemLabel(it) {
    return (it.year ? it.year + ' ' : '') + it.name + (it.count ? ' \u00d7' + it.count : '');
  }

  function stageHtml(model, opts) {
    var L = model.layout, m = managerBySlug(model.slug);
    var html = '<div class="gntc-stage' + (opts.mini ? ' gntc-mini' : '') + '" style="aspect-ratio:' + L.aspect + '">' +
      '<img class="gntc-bg" src="' + esc(model.cabinet.src) + '" alt="" draggable="false">';
    if (L.namePlate && m) {
      var np = L.namePlate;
      html += '<div class="gntc-name" aria-hidden="true" style="left:' + np.left + '%;top:' + np.top + '%;width:' + np.width + '%;height:' + np.height + '%">' + esc(m.name) + '</div>';
    }
    model.items.slice().sort(function (a, b) { return a.shelf - b.shelf || a.x - b.x; }).forEach(function (it) {
      var sh = L.shelves[it.shelf];
      var img = model.images[it.key];
      var style = 'left:' + it.x.toFixed(2) + '%;width:' + it.w.toFixed(2) + '%;bottom:' + (100 - sh.base).toFixed(2) +
        '%;height:' + it.h.toFixed(2) + '%;z-index:' + (it.z != null ? it.z : 10 + it.shelf);
      var tag = opts.mini ? 'div' : 'button';
      html += '<' + tag + ' class="gntc-item" data-key="' + esc(it.key) + '" style="' + style + '"' +
        (opts.mini ? ' aria-hidden="true"' : ' type="button" aria-label="' + esc(itemLabel(it)) + '"') + '>' +
        '<img src="' + esc(img.src) + '" alt="" draggable="false" loading="lazy" decoding="async">';
      if (it.plate && it.year) {
        var p = L.plates[it.awardId] || L.plates['default'];
        html += '<span class="gntc-plate" style="left:' + p.left + '%;width:' + p.width + '%;bottom:' + p.bottom + '%;height:' + p.height +
          '%;font-size:' + (it.w * 0.15).toFixed(2) + 'cqw">' + it.year + '</span>';
      }
      if (it.count) {
        html += '<span class="gntc-count" style="font-size:' + (it.w * 0.17).toFixed(2) + 'cqw">\u00d7' + it.count + '</span>';
      }
      html += '</' + tag + '>';
    });
    if (!opts.mini) html += '<div class="gntc-card" role="tooltip" id="gntc-card" hidden></div>';
    return html + '</div>';
  }

  function summary(model) {
    var counts = {};
    model.items.forEach(function (it) {
      var k = it.auto || (it.awardId && model.files.awards[it.awardId] && model.files.awards[it.awardId].auto);
      if (k) counts[k] = (counts[k] || 0) + (k === 'weeklyHigh' ? (it.count || 0) : 1);
    });
    return counts;
  }

  function avatarHtml(slug, size) {
    return '<img src="img/avatars/' + esc(slug) + '.webp" alt="" width="' + size + '" height="' + size +
      '" class="shrink-0 rounded-full border-2 border-[var(--accent)] object-cover" style="width:' + size + 'px;height:' + size + 'px" onerror="this.style.visibility=\'hidden\'">';
  }

  function countsLine(c) {
    var parts = [];
    if (c.champion) parts.push('\ud83c\udfc6 ' + c.champion + ' title' + (c.champion > 1 ? 's' : ''));
    if (c.runnerUp) parts.push('\ud83e\udd48 ' + c.runnerUp);
    if (c.third) parts.push('\ud83e\udd49 ' + c.third);
    if (c.weeklyHigh) parts.push('\ud83c\udf96\ufe0f ' + c.weeklyHigh + ' weekly highs');
    return parts.join(' \u00b7 ') || 'Still building the shelf';
  }

  // ---- Hover / tap card ----------------------------------------------------
  function wireCard(stage, model) {
    var card = stage.querySelector('.gntc-card');
    if (!card) return;
    var byKey = {};
    model.items.forEach(function (it) { byKey[it.key] = it; });
    var active = null, hideTimer = null;

    function show(btn) {
      clearTimeout(hideTimer);
      var it = byKey[btn.getAttribute('data-key')];
      if (!it) return;
      if (active && active !== btn) { active.classList.remove('is-active'); active.removeAttribute('aria-describedby'); }
      active = btn;
      btn.classList.add('is-active');
      btn.setAttribute('aria-describedby', 'gntc-card');
      var meta = [];
      if (it.year) meta.push(it.year);
      if (it.count) meta.push(it.count + ' time' + (it.count === 1 ? '' : 's'));
      card.innerHTML =
        '<div class="font-[Oswald] text-base font-semibold uppercase tracking-wide text-[#F2C14E]">' + esc(it.name) + '</div>' +
        (meta.length ? '<div class="mb-1 text-xs uppercase tracking-wider text-[var(--text-muted)]">' + esc(meta.join(' \u00b7 ')) + '</div>' : '') +
        (it.story ? '<p class="m-0">' + esc(it.story) + '</p>' : '') +
        (it.link ? '<a class="mt-2 inline-block font-semibold text-[#F2C14E] underline" href="' + esc(it.link) + '" target="_blank" rel="noopener">Read the recap \u2192</a>' : '');
      card.hidden = false;
      // Above the item when there is room, otherwise below; kept inside the stage.
      var sr = stage.getBoundingClientRect(), br = btn.getBoundingClientRect();
      var cw = card.offsetWidth, ch = card.offsetHeight;
      var left = br.left - sr.left + br.width / 2 - cw / 2;
      left = Math.max(4, Math.min(sr.width - cw - 4, left));
      var top = br.top - sr.top - ch - 8;
      if (top < 4) top = br.bottom - sr.top + 8;
      if (top + ch > sr.height - 4) top = Math.max(4, sr.height - ch - 4);
      card.style.left = left + 'px';
      card.style.top = top + 'px';
    }
    function hide(now) {
      clearTimeout(hideTimer);
      var go = function () {
        card.hidden = true;
        if (active) { active.classList.remove('is-active'); active.removeAttribute('aria-describedby'); }
        active = null;
      };
      if (now) go(); else hideTimer = setTimeout(go, 160);
    }

    var lastPointer = 'mouse';
    stage.addEventListener('pointerdown', function (e) { lastPointer = e.pointerType || 'mouse'; });
    stage.querySelectorAll('.gntc-item').forEach(function (btn) {
      btn.addEventListener('mouseenter', function () { if (lastPointer === 'mouse') show(btn); });
      btn.addEventListener('mouseleave', function () { if (lastPointer === 'mouse') hide(); });
      btn.addEventListener('focus', function () { show(btn); });
      btn.addEventListener('blur', function (e) { if (!card.contains(e.relatedTarget)) hide(); });
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        if (active === btn && !card.hidden && lastPointer !== 'mouse') hide(true); else show(btn);
      });
    });
    card.addEventListener('mouseenter', function () { clearTimeout(hideTimer); });
    card.addEventListener('mouseleave', function () { hide(); });
    card.addEventListener('click', function (e) { e.stopPropagation(); });
    stage.addEventListener('click', function () { hide(true); });
  }

  // ---- Pop-up --------------------------------------------------------------
  var openState = null;
  var FOCUSABLE = 'a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])';

  function open(slugOrName) {
    injectCss();
    var m = managerBySlug(slugOrName);
    if (!m) { console.warn('Trophy case: no manager "' + slugOrName + '"'); return; }
    if (openState) close();

    var pal = palette(m) || { primary: '#005A2B', secondary: '#0B6836' };
    var overlay = document.createElement('div');
    overlay.className = 'gntc-overlay';
    overlay.innerHTML =
      '<div class="gntc-dialog w-full max-w-3xl overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="gntc-title">' +
        '<div class="flex items-center gap-3 px-4 py-3 md:px-6" style="background:linear-gradient(135deg,' + esc(pal.primary) + ',' + esc(pal.secondary) + ')">' +
          avatarHtml(m.slug, 48) +
          '<div class="min-w-0 flex-1">' +
            '<h2 id="gntc-title" class="m-0 truncate text-xl font-bold text-white md:text-2xl">' + esc(m.name) + '</h2>' +
            '<div class="gntc-sub truncate text-xs uppercase tracking-wider text-white/80">Trophy Case</div>' +
          '</div>' +
          '<button type="button" class="gntc-exit rounded-lg border-2 border-white/80 bg-black/30 px-3 py-1.5 font-[Oswald] text-sm font-semibold uppercase tracking-widest text-white hover:bg-black/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2C14E]">Exit</button>' +
        '</div>' +
        '<div class="gntc-body p-3 md:p-5"><div class="mx-auto flex aspect-[4/5] w-full max-w-md items-center justify-center text-sm text-[var(--text-muted)]">Opening the cabinet\u2026</div></div>' +
        '<p class="m-0 px-4 pb-4 text-center text-xs text-[var(--text-muted)]">Hover or tap an item for its story. Esc or Exit closes.</p>' +
      '</div>';

    var prevFocus = document.activeElement;
    var html = document.documentElement, body = document.body;
    var prev = { htmlOverflow: html.style.overflow, bodyOverflow: body.style.overflow, bodyPad: body.style.paddingRight };
    var sbw = window.innerWidth - html.clientWidth;
    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    if (sbw > 0) body.style.paddingRight = sbw + 'px';
    document.body.appendChild(overlay);

    var dialog = overlay.querySelector('[role="dialog"]');
    var exitBtn = overlay.querySelector('.gntc-exit');
    exitBtn.addEventListener('click', close);
    overlay.addEventListener('mousedown', function (e) { overlay._downOnBackdrop = e.target === overlay; });
    overlay.addEventListener('click', function (e) { if (e.target === overlay && overlay._downOnBackdrop) close(); });

    function onKey(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
        return;
      }
      if (e.key !== 'Tab') return;
      var f = Array.prototype.filter.call(dialog.querySelectorAll(FOCUSABLE), function (el) {
        return el.offsetParent !== null || el === document.activeElement;
      });
      if (!f.length) { e.preventDefault(); return; }
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
    }
    document.addEventListener('keydown', onKey, true);

    openState = { overlay: overlay, onKey: onKey, prevFocus: prevFocus, prev: prev };
    exitBtn.focus();

    var token = openState;
    prepare(m.slug).then(function (model) {
      if (openState !== token) return;
      var bodyEl = overlay.querySelector('.gntc-body');
      var c = summary(model);
      overlay.querySelector('.gntc-sub').textContent = 'Trophy Case \u00b7 ' + countsLine(c);
      // As wide as the dialog, but never taller than the screen.
      bodyEl.innerHTML = '<div class="mx-auto" style="width:min(100%,calc((100dvh - 13rem) * ' + model.layout.aspect + '));min-width:min(100%,280px)">' +
        stageHtml(model, { mini: false }) + '</div>';
      wireCard(bodyEl.querySelector('.gntc-stage'), model);
    }).catch(function (err) {
      console.error('Trophy case failed to open', err);
      var bodyEl = overlay.querySelector('.gntc-body');
      if (bodyEl) bodyEl.innerHTML = '<p class="p-6 text-center text-[var(--danger)]">Could not open this cabinet. Please refresh.</p>';
    });
  }

  function close() {
    if (!openState) return;
    var s = openState;
    openState = null;
    document.removeEventListener('keydown', s.onKey, true);
    s.overlay.remove();
    var html = document.documentElement, body = document.body;
    html.style.overflow = s.prev.htmlOverflow;
    body.style.overflow = s.prev.bodyOverflow;
    body.style.paddingRight = s.prev.bodyPad;
    if (s.prevFocus && typeof s.prevFocus.focus === 'function' && document.contains(s.prevFocus)) s.prevFocus.focus();
    // A cabinet opened from #trophyroom/<slug> should not reopen on refresh.
    if (/^#\/?trophyroom\/./.test(location.hash || '')) history.replaceState(null, '', '#trophyroom');
  }

  // ---- Trophy Room ---------------------------------------------------------
  var roomToken = 0;
  function renderRoom(containerEl) {
    if (!containerEl) return;
    injectCss();
    var token = ++roomToken;
    var managers = currentManagers();
    containerEl.innerHTML =
      '<h2 class="mb-2 border-l-4 border-[var(--accent)] pl-4 text-2xl font-bold text-white">Trophy Room</h2>' +
      '<p class="mb-6 ml-5 text-sm text-[var(--text-muted)]">Every current manager\u2019s cabinet. Open one to read the story behind each piece.</p>' +
      '<div class="gntc-room grid gap-6 md:grid-cols-2">' +
      managers.map(function () { return '<div class="skeleton aspect-[4/5] rounded-2xl"></div>'; }).join('') + '</div>';

    Promise.all(managers.map(function (m) { return prepare(m.slug); })).then(function (models) {
      if (token !== roomToken) return;
      var rows = models.map(function (model, i) { return { m: managers[i], model: model, c: summary(model) }; });
      rows.sort(function (a, b) {
        return (b.c.champion || 0) - (a.c.champion || 0) || (b.c.runnerUp || 0) - (a.c.runnerUp || 0) ||
          (b.c.third || 0) - (a.c.third || 0) || a.m.name.localeCompare(b.m.name);
      });
      containerEl.querySelector('.gntc-room').innerHTML = rows.map(function (r) {
        var pal = palette(r.m) || { primary: '#005A2B', secondary: '#0B6836' };
        return '<button type="button" class="gntc-room-card group block w-full overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] p-0 text-left transition-colors hover:border-[var(--accent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F2C14E]" data-slug="' + esc(r.m.slug) + '" aria-label="Open ' + esc(r.m.name) + '\u2019s trophy case">' +
          '<div class="flex items-center gap-3 px-4 py-3" style="background:linear-gradient(135deg,' + esc(pal.primary) + ',' + esc(pal.secondary) + ')">' +
            avatarHtml(r.m.slug, 40) +
            '<div class="min-w-0 flex-1"><div class="truncate font-[Oswald] text-lg font-semibold uppercase tracking-wide text-white">' + esc(r.m.name) + '</div>' +
            '<div class="truncate text-xs text-white/85">' + esc(countsLine(r.c)) + '</div></div>' +
            '<span class="shrink-0 rounded-md bg-black/30 px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-white group-hover:bg-black/50">Open</span>' +
          '</div>' +
          '<div class="p-3">' + stageHtml(r.model, { mini: true }) + '</div>' +
        '</button>';
      }).join('');
      containerEl.querySelectorAll('.gntc-room-card').forEach(function (btn) {
        btn.addEventListener('click', function () { open(btn.getAttribute('data-slug')); });
      });
      // #trophyroom/<slug> opens that cabinet straight away.
      var m = /^#\/?trophyroom\/([a-z]+)/.exec(location.hash || '');
      if (m && managerBySlug(m[1]) && !openState) open(m[1]);
    }).catch(function (err) {
      console.error('Trophy Room failed to render', err);
    });
  }

  window.GNTrophyCase = { open: open, close: close, renderRoom: renderRoom };
})();
