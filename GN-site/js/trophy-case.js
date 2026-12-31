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

  var CABINET_PNG = 'img/trophy-case/awards/cabinet.webp';
  // The default cabinet is the tall gray-wall "440" layout (img/trophy-case/awards/cabinet-440.webp,
  // "variants.440" in data/cabinet.json). ?cabinet=classic shows the original wooden cabinet
  // (cabinet.webp); the hand-placed layout for it is then data/lockers.classic.json if it exists.
  var CABINET_NAME = (/[?&]cabinet=([a-z0-9]+)/.exec(location.search || '') || [])[1] || '440';
  var CLASSIC = CABINET_NAME === 'classic';
  var VARIANT = CLASSIC ? '' : CABINET_NAME;
  // ?v2=1 (work in progress): the 440 cabinet's boards, ledges, dividers and hooks are drawn by the engine from
  // data/layouts/<slug>.json (per-manager shelving), over a frame-and-wall image that has no shelves baked in.
  var V2 = !CLASSIC && VARIANT === '440' && /[?&]v2=1(&|$)/.test(location.search || '');
  var CABINET_SRC = VARIANT ? 'img/trophy-case/awards/cabinet-' + VARIANT + (V2 ? '-bare' : '') + '.webp' : CABINET_PNG;

  // Shelf geometry of the built-in placeholder cabinet (800 x 1000).
  // data/cabinet.json can override any of it; its "png" block is used once
  // cabinet.webp exists, so shelves can be lined up with the real art there.
  var DEFAULT_LAYOUT = {
    aspect: 0.8,                       // width / height (PNG: read from the image)
    inner: { left: 6.5, right: 93.5 }, // usable shelf span, % of width
    gap: 1.2,                          // space between hand-placed items, % of width
    overlap: 0.15,                     // automatic trophies may tuck under each other this much
    minScale: 0.7,                     // ...and shrink this far before spilling to another shelf
    backScale: 0.85,                   // back-row items: size, and how far up the shelf they sit
    backRaise: 3,
    hangDrop: 0.75,                    // a hanging item may use this share of the space below the lip
    inchesToW: 1.1,                    // one scale for real-world items: % of cabinet width per inch
    awardScale: 1,                     // multiplies the award sizes in awards.json (narrower cabinets use > 1)
    shelves: [                         // % of height: top = ceiling, base = shelf surface,
      { top: 8.0, base: 23.0, lip: 25.2 },   // lip = bottom edge of the shelf's front lip
      { top: 25.2, base: 40.2, lip: 42.4 },
      { top: 42.4, base: 57.4, lip: 59.6 },
      { top: 59.6, base: 74.6, lip: 76.8 },
      { top: 76.8, base: 91.8, lip: 94.0 }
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
      '<linearGradient id="p" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b07440"/><stop offset="1" stop-color="#7d4a22"/></linearGradient>' +
      '<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".10"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>' +
      '<rect x="5" y="5" width="790" height="990" rx="18" fill="url(#w)" stroke="#1b1208" stroke-width="10"/>' +
      '<rect x="40" y="80" width="720" height="860" fill="#0d2a1a" stroke="#1b1208" stroke-width="6"/>' +
      [80, 252, 424, 596, 768].map(function (t) {
        var b = t + 150;                         // shelf surface; front lip runs b .. b+22
        return '<rect x="43" y="' + t + '" width="714" height="150" fill="url(#l)"/>' +
          '<polygon points="43,' + (b - 8) + ' 757,' + (b - 8) + ' 766,' + b + ' 34,' + b + '" fill="#c38a52" stroke="#1b1208" stroke-width="3"/>' +
          '<rect x="34" y="' + b + '" width="732" height="22" rx="2" fill="url(#p)" stroke="#1b1208" stroke-width="5"/>' +
          '<rect x="38" y="' + (b + 3) + '" width="724" height="3" fill="#d9a06a" opacity=".8"/>';
      }).join('') +
      '<rect x="295" y="18" width="210" height="40" rx="6" fill="#c9a24a" stroke="#1b1208" stroke-width="5"/>' +
      '<polygon points="50,85 220,85 50,520" fill="url(#g)"/><polygon points="570,85 750,85 750,700 700,700" fill="url(#g)" opacity=".6"/>' +
      '<rect x="20" y="962" width="40" height="28" fill="#3d2311"/><rect x="740" y="962" width="40" height="28" fill="#3d2311"/>' +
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
    'red-dragon': cupSvg('#C8202C', '#7E1019'),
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
    jersey:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 280">' +
      '<rect x="6" y="6" width="168" height="268" rx="6" fill="#3d2311" ' + OL + '/>' +
      '<rect x="20" y="20" width="140" height="240" fill="#e9edf1" stroke="#1b1208" stroke-width="4"/>' +
      '<path d="M62 46 L40 58 L28 100 L48 108 L52 92 L52 232 L128 232 L128 92 L132 108 L152 100 L140 58 L118 46 C110 60 70 60 62 46 Z" fill="#005A2B" ' + OL + '/>' +
      '<path d="M66 46 C74 56 106 56 114 46" fill="none" stroke="#EDEDEE" stroke-width="5"/>' +
      '<text x="90" y="168" font-family="Oswald,Impact,sans-serif" font-size="64" font-weight="700" text-anchor="middle" fill="#EDEDEE" stroke="#1b1208" stroke-width="2">09</text></svg>',
    banner:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 280">' +
      '<rect x="6" y="6" width="128" height="12" rx="4" fill="#9a6535" stroke="#1b1208" stroke-width="5"/>' +
      '<path d="M16 18 H124 V250 L70 222 L16 250 Z" fill="#005A2B" ' + OL + '/>' +
      '<path d="M70 70 l9 19 21 2-16 14 5 21-19-11-19 11 5-21-16-14 21-2z" fill="#F2C14E" stroke="#1b1208" stroke-width="3"/>' +
      '<rect x="34" y="150" width="72" height="10" fill="#EDEDEE"/><rect x="34" y="170" width="72" height="10" fill="#EDEDEE"/></svg>',
    can:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 110">' +
      '<rect x="6" y="8" width="48" height="96" rx="8" fill="#c0392b" stroke="#1b1208" stroke-width="5"/>' +
      '<rect x="6" y="8" width="48" height="12" rx="5" fill="#d3d8df" stroke="#1b1208" stroke-width="4"/>' +
      '<rect x="14" y="40" width="32" height="34" rx="3" fill="#EDEDEE"/><rect x="40" y="24" width="7" height="74" fill="#fff" opacity=".25"/></svg>',
    book:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 150">' +
      '<rect x="5" y="5" width="34" height="140" rx="3" fill="#0B6836" stroke="#1b1208" stroke-width="5"/>' +
      '<rect x="5" y="24" width="34" height="6" fill="#F2C14E"/><rect x="5" y="118" width="34" height="6" fill="#F2C14E"/></svg>',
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
    var alias = { poster: 'frame', photo: 'frame', pennant: 'banner', beer: 'can', ribbon: 'medal-qb', medal: 'medal-qb' };
    for (var a in alias) {
      if (stem.indexOf(a) !== -1) return PLACEHOLDERS[alias[a]];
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
  // ?lockers=demo loads data/lockers.demo.json instead, to try layouts without
  // touching the real file.
  function lockersPath() {
    var m = /[?&]lockers=([a-z0-9-]+)/.exec(location.search || '');
    return m ? 'data/lockers.' + m[1] + '.json' : 'data/lockers.json';
  }
  function loadFiles() {
    if (!filesPromise) {
      // The classic cabinet may have its own hand-placed layout (data/lockers.classic.json),
      // since positions are only meaningful for one cabinet's shelves.
      var lockP = lockersPath() === 'data/lockers.json' && CLASSIC
        ? getJson('data/lockers.classic.json', null).then(function (r) { return r || getJson('data/lockers.json', {}); })
        : getJson(lockersPath(), {});
      filesPromise = Promise.all([
        getJson('data/awards.json', []),
        lockP,
        getJson('data/cabinet.json', {}),
        getJson('data/plates.json', {})
      ]).then(function (r) {
        var byId = {}, byAuto = {};
        (Array.isArray(r[0]) ? r[0] : []).forEach(function (a) {
          if (!a || !a.id) return;
          byId[a.id] = a;
          if (a.auto && !byAuto[a.auto]) byAuto[a.auto] = a;
        });
        return { awards: byId, awardByAuto: byAuto, lockers: r[1] || {}, cabinet: r[2] || {}, platesData: r[3] || {} };
      });
    }
    return filesPromise;
  }

  var probes = {};
  // Resolves to { src, aspect, real } for an image path: the PNG when it
  // loads, otherwise the matching placeholder.
  function resolveImage(path, awardId, fallbackSvg) {
    var key = path + '|' + (awardId || '') + '|' + (fallbackSvg ? fallbackSvg.length : '');
    if (!probes[key]) {
      probes[key] = new Promise(function (resolve) {
        var fallback = function () {
          var svg = fallbackSvg || (awardId === 'cabinet' ? PLACEHOLDERS.cabinet : placeholderFor(path, awardId));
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

  function layoutFor(files, cabinetImg, lay) {
    var cfg = files.cabinet || {};
    var over = cabinetImg.real ? (cfg.png || cfg.placeholder || {}) : (cfg.placeholder || {});
    var vr = VARIANT && cfg.variants && cfg.variants[VARIANT];
    if (vr && cabinetImg.real) {                      // the variant's values sit on top of the standard art's
      over = Object.assign({}, over, vr, { plates: Object.assign({}, over.plates || {}, vr.plates || {}) });
    }
    var L = JSON.parse(JSON.stringify(DEFAULT_LAYOUT));
    ['inner', 'namePlate'].forEach(function (k) { if (over[k]) L[k] = Object.assign({}, L[k], over[k]); });
    if (over.namePlate === null) L.namePlate = null;   // the art has no name plaque
    if (Array.isArray(over.shelves) && over.shelves.length) L.shelves = over.shelves;
    ['gap', 'overlap', 'minScale', 'backScale', 'backRaise', 'hangDrop', 'inchesToW', 'awardScale'].forEach(function (k) {
      if (typeof over[k] === 'number') L[k] = over[k];
      else if (typeof cfg[k] === 'number') L[k] = cfg[k];     // top-level value applies to both cabinets
    });
    if (V2 && lay) {                                   // a manager's own shelving sits on top of the cabinet's
      if (Array.isArray(lay.shelves) && lay.shelves.length) L.shelves = lay.shelves;
      ['gap', 'overlap', 'minScale', 'backScale', 'backRaise', 'hangDrop'].forEach(function (k) { if (typeof lay[k] === 'number') L[k] = lay[k]; });
      over = Object.assign({}, over, { autoShelves: lay.autoShelves || over.autoShelves, awardRows: lay.awardRows != null ? lay.awardRows : over.awardRows });
    }
    L.kit = V2;                                         // draw the boards ourselves
    L.hooks = (V2 && lay && lay.hooks) || [];           // [{x, y}] wall hooks, % of the cabinet
    L.dividers = (V2 && lay && lay.dividers) || [];     // [{x, top, bottom}] vertical boards, % of the cabinet
    L.allowEmpty = (V2 && lay && lay.allowEmpty) || [];   // shelf indexes allowed to stand empty
    L.hang = (V2 && lay && lay.hang) || null;           // { autoType: { style, color, hooks:[...] } } hanging awards
    if (over.plates) L.plates = Object.assign({}, L.plates, over.plates);
    L.awardRows = over.awardRows === 1 ? 1 : 0;           // 1: awards stand on one shelf even if awards.json says rows 2
    L.autoShelves = over.autoShelves || null;               // shelf (0-based) per automatic award type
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
      // Regular season only. If a row lacks the Reg Season columns, take the
      // playoff games off YearByYear's total rather than show the total.
      var w = function (r) { var v = num(r.rsWins); return v == null ? (num(r.wins) || 0) - (num(r.pWins) || 0) : v; };
      var l = function (r) { var v = num(r.rsLosses); return v == null ? (num(r.losses) || 0) - (num(r.pLosses) || 0) : v; };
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
  // The BIG TAYLOR #1 belt: T Wood or Taylor Hardee, whoever won the last game between them (regular season or
  // playoffs). It changes lockers by itself once the Sheet has the result.
  // Returns { slug, name, story }, or null when the data has no such game.
  // ---------------------------------------------------------------------------
  function taylorBeltHolder() {
    var D = siteData(), last = null;
    function look(games, playoff) {
      (games || []).forEach(function (g) {
        if (String(g.wl || '').trim().toUpperCase() !== 'W') return;
        var slug = slugForName(g.team), foe = slugForName(g.opponent);
        if (!(slug === 'twood' && foe === 'taylor') && !(slug === 'taylor' && foe === 'twood')) return;
        var year = parseInt(g.year, 10) || 0, order = year * 100 + (playoff ? 99 : parseInt(g.week, 10) || 0);
        if (last && last.order >= order) return;
        last = { order: order, slug: slug, team: g.team, opponent: g.opponent, pf: playoff ? g.score : g.pointsFor, pa: g.pa,
          when: playoff ? 'in the ' + year + ' playoffs' : 'in week ' + g.week + ', ' + year };
      });
    }
    look(D && D.regularSeason, false);
    look(D && D.playoffs, true);
    return last && {
      slug: last.slug, name: 'BIG TAYLOR #1 belt',
      story: titleCase(last.team) + ' won the last Taylor Bowl, beating ' + titleCase(last.opponent) + ' ' + fmtPts(last.pf) + '\u2013' + fmtPts(last.pa) + ' ' + last.when + '.'
    };
  }

  // ---------------------------------------------------------------------------
  // Framed jerseys ("kind": "jersey"), drawn here as inline SVG: back view so
  // the name and number read, inside a shadow-box frame.
  // ---------------------------------------------------------------------------
  var uidSeq = 0;
  function hexOk(c, d) { return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(c || '')) ? c : d; }
  function shade(hex, amt) {             // amt -1 (black) .. 1 (white)
    var h = hex.replace('#', '');
    if (h.length === 3) h = h.split('').map(function (x) { return x + x; }).join('');
    var n = parseInt(h, 16);
    return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(function (v) {
      v = Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt);
      return ('0' + v.toString(16)).slice(-2);
    }).join('');
  }
  // A <text> that never runs past maxW: shrinks, then squeezes.
  function fitText(text, x, y, maxW, size, minSize, fill, extra) {
    var len = Math.max(1, text.length), ls = size * 0.04;
    var est = function (s) { return len * s * 0.58 + (len - 1) * s * 0.04; };
    if (est(size) > maxW) size = Math.max(minSize, maxW / (len * 0.58 + (len - 1) * 0.04));
    ls = size * 0.04;
    var squeeze = est(size) > maxW ? ' textLength="' + maxW + '" lengthAdjust="spacingAndGlyphs"' : '';
    return '<text x="' + x + '" y="' + y + '" text-anchor="middle" font-family="Oswald,Impact,\'Arial Narrow\',sans-serif" font-weight="700" font-size="' +
      size.toFixed(1) + '" letter-spacing="' + ls.toFixed(1) + '" fill="' + fill + '" stroke="#1b1208" stroke-width="' + (size * 0.09).toFixed(1) +
      '" stroke-linejoin="round" paint-order="stroke"' + squeeze + (extra || '') + '>' + esc(text) + '</text>';
  }

  // Jersey shapes in a 240 x 320 box (back view).
  var JERSEY = {
    football: {
      body: 'M70 8 Q120 20 170 8 L212 26 L236 92 L204 104 L196 80 L196 300 Q120 310 44 300 L44 80 L36 104 L4 92 L28 26 Z',
      trim: function (c) {
        return '<path d="M70 8 Q120 20 170 8" fill="none" stroke="' + c + '" stroke-width="7"/>' +
          // sleeve caps and two shoulder stripes on each sleeve
          '<polygon points="4,92 36,104 40,93 8,80" fill="' + c + '"/><polygon points="236,92 204,104 200,93 232,80" fill="' + c + '"/>' +
          '<path d="M10 66 L44 79 M14 55 L44 66 M230 66 L196 79 M226 55 L196 66" stroke="' + c + '" stroke-width="5"/>';
      },
      name: { y: 66, w: 132, size: 26 }, num: { y: 214, w: 140, size: 118 }
    },
    basketball: {
      body: 'M80 6 L98 6 Q120 26 142 6 L160 6 Q166 62 204 86 L204 302 Q120 312 36 302 L36 86 Q74 62 80 6 Z',
      trim: function (c) {
        return '<path d="M98 6 Q120 26 142 6 M160 6 Q166 62 204 86 M80 6 Q74 62 36 86" fill="none" stroke="' + c + '" stroke-width="10"/>';
      },
      name: { y: 108, w: 140, size: 24 }, num: { y: 238, w: 140, size: 108 }
    },
    baseball: {
      body: 'M72 10 Q120 22 168 10 L210 30 L234 100 L204 110 L196 92 L196 300 Q120 308 44 300 L44 92 L36 110 L6 100 L30 30 Z',
      trim: function (c) {
        // piping on the collar, the raglan seams and the sleeve ends
        return '<path d="M72 10 Q120 22 168 10" fill="none" stroke="' + c + '" stroke-width="5"/>' +
          '<path d="M72 10 L44 92 M168 10 L196 92 M6 100 L36 110 M234 100 L204 110" fill="none" stroke="' + c + '" stroke-width="4"/>' +
          '<path d="M44 300 Q120 308 196 300" fill="none" stroke="' + c + '" stroke-width="4"/>';
      },
      name: { y: 76, w: 128, size: 24 }, num: { y: 206, w: 136, size: 104 }
    }
  };

  function jerseySvg(j, uid) {
    var sport = JERSEY[j.sport] ? j.sport : 'football';
    var T = JERSEY[sport];
    var p = hexOk(j.primary, '#005A2B'), s = hexOk(j.secondary, '#EDEDEE');
    var name = String(j.player || '').toUpperCase().slice(0, 28);
    var num = String(j.number == null ? '' : j.number).slice(0, 3);
    var id = 'gnj' + uid;
    return '<svg class="gntc-svg" viewBox="0 0 300 400" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<defs><clipPath id="' + id + 'c"><path d="' + T.body + '"/></clipPath>' +
      '<linearGradient id="' + id + 's" x1="0" x2="1"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".28"/></linearGradient></defs>' +
      // shadow-box frame with a white backing
      '<rect x="4" y="4" width="292" height="392" rx="10" fill="#2a1a0e" stroke="#1b1208" stroke-width="8"/>' +
      '<rect x="16" y="16" width="268" height="368" fill="#4a2c17" stroke="#1b1208" stroke-width="3"/>' +
      '<rect x="26" y="26" width="248" height="348" fill="#fff"/>' +
      '<rect x="26" y="26" width="248" height="348" fill="none" stroke="#1b1208" stroke-opacity=".28" stroke-width="10"/>' +
      '<g transform="translate(30 44)">' +
        '<path d="' + T.body + '" fill="#000" opacity=".3" transform="translate(5 7)"/>' +
        '<path d="' + T.body + '" fill="' + p + '"/>' +
        '<g clip-path="url(#' + id + 'c)">' + T.trim(s) +
          '<path d="M118 20 C98 120 112 210 92 320 L112 320 C130 210 116 120 138 20 Z" fill="#fff" opacity=".13"/>' +
          '<rect x="0" y="0" width="240" height="320" fill="url(#' + id + 's)"/>' +
        '</g>' +
        '<path d="' + T.body + '" fill="none" stroke="#1b1208" stroke-width="6" stroke-linejoin="round"/>' +
        (name ? fitText(name, 120, T.name.y, T.name.w, T.name.size, 15, s) : '') +
        (num ? fitText(num, 120, T.num.y, T.num.w, T.num.size, 60, s) : '') +
        (j.signed ? '<path d="M58 262 c8 -18 16 6 24 -6 s10 -16 18 0 s8 10 20 -8 c6 -8 10 4 16 2 s14 -10 30 -4" fill="none" stroke="#1b1208" stroke-opacity=".6" stroke-width="3" stroke-linecap="round"/>' : '') +
      '</g>' +
      // glass glare
      '<polygon points="26,26 130,26 26,190" fill="#fff" opacity=".10"/><polygon points="150,26 172,26 26,250 26,216" fill="#fff" opacity=".07"/>' +
      '</svg>';
  }

  // ---------------------------------------------------------------------------
  // Animated items ("anim": "<type>"). Each type has a stand-in drawing (used
  // until its base PNG exists) and an animated layer drawn over the image's
  // "screen" rectangle, in % of the image. CSS animation only; paused when the
  // cabinet is off screen or the tab is hidden; a still frame when the device
  // asks for reduced motion.
  // ---------------------------------------------------------------------------
  function tvSvg(w, h, extra) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h + '">' +
      '<rect x="40" y="148" width="14" height="14" fill="#1b1208"/><rect x="146" y="148" width="14" height="14" fill="#1b1208"/>' +
      '<rect x="8" y="8" width="184" height="144" rx="16" fill="#8a8f98" ' + OL + '/>' +
      '<rect x="22" y="22" width="124" height="104" rx="16" fill="#1b1208"/>' +
      '<circle cx="170" cy="46" r="9" fill="#555b63" stroke="#1b1208" stroke-width="4"/><circle cx="170" cy="76" r="9" fill="#555b63" stroke="#1b1208" stroke-width="4"/>' +
      '<rect x="160" y="100" width="20" height="5" fill="#1b1208"/><rect x="160" y="110" width="20" height="5" fill="#1b1208"/>' +
      (extra || '') + '</svg>';
  }
  var ANIMS = {
    'crt-game': { w: 18, svg: tvSvg(200, 165), screen: { left: 14, top: 17, width: 56, height: 53.3 } },
    'n64-tv': {
      w: 18,
      svg: tvSvg(200, 205, '<rect x="52" y="166" width="96" height="32" rx="6" fill="#4a4f57" ' + OL + '/><rect x="80" y="170" width="40" height="8" rx="2" fill="#1b1208"/>' +
        '<circle cx="64" cy="186" r="4" fill="#c0392b"/>'),
      screen: { left: 14, top: 13.7, width: 56, height: 42.9 }
    },
    computer: {
      w: 18,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">' +
        '<rect x="70" y="138" width="60" height="22" fill="#cfc6a8" ' + OL + '/>' +
        '<rect x="18" y="8" width="164" height="134" rx="10" fill="#e3dbbf" ' + OL + '/>' +
        '<rect x="32" y="20" width="136" height="102" rx="8" fill="#1b1208"/>' +
        '<rect x="150" y="128" width="16" height="6" fill="#4caf50"/>' +
        '<rect x="14" y="164" width="172" height="28" rx="5" fill="#d8cfb2" ' + OL + '/>' +
        '<path d="M26 174 H174 M26 182 H174" stroke="#9e957a" stroke-width="3"/></svg>',
      screen: { left: 19, top: 12.5, width: 62, height: 46 }
    },
    'dvd-bounce': {
      w: 22,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 175">' +
        '<rect x="96" y="132" width="28" height="14" fill="#1b1208"/>' +
        '<rect x="6" y="6" width="208" height="128" rx="8" fill="#2c2f35" ' + OL + '/>' +
        '<rect x="16" y="16" width="188" height="108" fill="#05070a"/>' +
        '<rect x="56" y="146" width="108" height="22" rx="4" fill="#3d4148" ' + OL + '/><rect x="70" y="154" width="50" height="5" fill="#1b1208"/>' +
        '<circle cx="146" cy="157" r="3" fill="#4caf50"/></svg>',
      screen: { left: 7.3, top: 9.1, width: 85.4, height: 61.7 }
    },
    'lava-lamp': {
      w: 7,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 220">' +
        '<path d="M30 6 H50 L58 40 H22 Z" fill="#b0b6bf" ' + OL + '/>' +
        '<path d="M22 40 H58 Q70 110 60 170 H20 Q10 110 22 40 Z" fill="#2b0f45" ' + OL + '/>' +
        '<path d="M20 170 H60 L72 214 H8 Z" fill="#b0b6bf" ' + OL + '/></svg>',
      screen: { left: 20, top: 19, width: 60, height: 57.5 }
    },
    'record-player': {
      w: 18,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 190">' +
        '<rect x="6" y="6" width="208" height="178" rx="10" fill="#7a4823" ' + OL + '/>' +
        '<circle cx="92" cy="95" r="76" fill="#3a3f45" stroke="#1b1208" stroke-width="5"/>' +
        '<circle cx="186" cy="34" r="12" fill="#b0b6bf" stroke="#1b1208" stroke-width="4"/>' +
        '<path d="M186 34 L182 120 L150 146" fill="none" stroke="#1b1208" stroke-width="9" stroke-linecap="round"/>' +
        '<path d="M186 34 L182 120 L150 146" fill="none" stroke="#d3d8df" stroke-width="4" stroke-linecap="round"/>' +
        '<rect x="160" y="160" width="40" height="10" rx="3" fill="#1b1208"/></svg>',
      screen: { left: 9.5, top: 13.2, width: 64.5, height: 74.7 }
    },
    boombox: {
      w: 22,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 150">' +
        '<path d="M60 34 V14 H180 V34" fill="none" stroke="#1b1208" stroke-width="10"/><path d="M60 34 V14 H180 V34" fill="none" stroke="#8a8f98" stroke-width="4"/>' +
        '<rect x="6" y="32" width="228" height="112" rx="12" fill="#8a8f98" ' + OL + '/>' +
        '<circle cx="60" cy="94" r="38" fill="#2c2f35" stroke="#1b1208" stroke-width="5"/><circle cx="180" cy="94" r="38" fill="#2c2f35" stroke="#1b1208" stroke-width="5"/>' +
        '<rect x="100" y="70" width="40" height="34" rx="3" fill="#1b1208"/><circle cx="111" cy="87" r="6" fill="#8a8f98"/><circle cx="129" cy="87" r="6" fill="#8a8f98"/>' +
        '<rect x="96" y="44" width="48" height="12" rx="2" fill="#9fd3e8" stroke="#1b1208" stroke-width="3"/></svg>',
      screen: { left: 7.5, top: 37.3, width: 85, height: 51.3 }
    },
    'xmas-lights': {
      w: 40, place: 'hang',
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 60">' +
        '<path d="M4 8 Q120 60 236 8" fill="none" stroke="#1b4d2b" stroke-width="4"/></svg>',
      screen: { left: 0, top: 0, width: 100, height: 100 }
    },
    ouija: {
      w: 20,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 150">' +
        '<rect x="6" y="6" width="208" height="138" rx="14" fill="#d9b77a" ' + OL + '/>' +
        '<path d="M34 70 Q110 22 186 70" fill="none" stroke="#5a3a14" stroke-width="3" stroke-dasharray="7 6"/>' +
        '<path d="M44 98 Q110 62 176 98" fill="none" stroke="#5a3a14" stroke-width="3" stroke-dasharray="7 6"/>' +
        '<text x="30" y="34" font-family="Georgia,serif" font-size="16" font-weight="700" fill="#5a3a14">YES</text>' +
        '<text x="160" y="34" font-family="Georgia,serif" font-size="16" font-weight="700" fill="#5a3a14">NO</text>' +
        '<text x="110" y="132" text-anchor="middle" font-family="Georgia,serif" font-size="14" font-weight="700" fill="#5a3a14">GOOD BYE</text></svg>',
      screen: { left: 3, top: 4, width: 94, height: 92 }
    },
    rotisserie: {
      w: 18,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 160">' +
        '<rect x="6" y="6" width="188" height="140" rx="10" fill="#c9ced6" ' + OL + '/>' +
        '<rect x="26" y="26" width="148" height="96" rx="6" fill="#3a1a08" stroke="#1b1208" stroke-width="5"/>' +
        '<circle cx="40" cy="134" r="5" fill="#1b1208"/><circle cx="160" cy="134" r="5" fill="#1b1208"/><rect x="80" y="130" width="40" height="8" rx="2" fill="#555b63"/></svg>',
      screen: { left: 14.5, top: 18, width: 71, height: 57.5 }
    },
    arcade: {
      w: 13, rows: 2,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 260">' +
        '<path d="M14 6 H126 V250 H14 Z" fill="#1d1160" ' + OL + '/>' +
        '<rect x="14" y="6" width="112" height="36" fill="#F2C14E" stroke="#1b1208" stroke-width="5"/>' +
        '<rect x="22" y="56" width="96" height="84" rx="6" fill="#1b1208"/>' +
        '<path d="M14 148 H126 L134 178 H6 Z" fill="#2b1d80" ' + OL + '/>' +
        '<circle cx="44" cy="164" r="7" fill="#c0392b" stroke="#1b1208" stroke-width="3"/><circle cx="84" cy="162" r="5" fill="#F2C14E"/><circle cx="100" cy="162" r="5" fill="#4caf50"/>' +
        '<rect x="56" y="196" width="28" height="20" rx="2" fill="#1b1208"/><rect x="66" y="200" width="8" height="12" fill="#c0392b"/></svg>',
      screen: { left: 18.5, top: 23, width: 63, height: 30.5 }
    },
    'neon-sign': {
      w: 22,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 110">' +
        '<path d="M60 4 L40 20 M160 4 L180 20" stroke="#1b1208" stroke-width="3"/>' +
        '<rect x="6" y="18" width="208" height="86" rx="12" fill="#12161c" ' + OL + '/></svg>',
      screen: { left: 6, top: 18, width: 88, height: 74 }
    },
    laptop: {
      w: 18,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 150">' +
        '<rect x="38" y="6" width="144" height="98" rx="8" fill="#3d4148" ' + OL + '/>' +
        '<rect x="48" y="15" width="124" height="80" rx="3" fill="#0b1220"/>' +
        '<path d="M30 104 H190 L216 140 H4 Z" fill="#8a8f98" ' + OL + '/>' +
        '<path d="M48 114 H172 M42 122 H178" stroke="#5a5f67" stroke-width="4"/><rect x="90" y="128" width="40" height="6" rx="2" fill="#5a5f67"/></svg>',
      screen: { left: 21.8, top: 10, width: 56.4, height: 53.3 }
    },
    'tv-infomercial': { w: 18, svg: tvSvg(200, 165), screen: { left: 14, top: 17, width: 56, height: 53.3 } },
    chainsaw: {
      w: 24,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 110">' +
        '<rect x="108" y="40" width="148" height="30" rx="15" fill="#b0b6bf" ' + OL + '/>' +
        '<path d="M44 30 Q44 6 72 6 H98 Q114 6 114 24" fill="none" stroke="#1b1208" stroke-width="14" stroke-linecap="round"/>' +
        '<path d="M44 30 Q44 6 72 6 H98 Q114 6 114 24" fill="none" stroke="#2c2f35" stroke-width="7" stroke-linecap="round"/>' +
        '<rect x="30" y="26" width="92" height="64" rx="14" fill="#e67e22" ' + OL + '/>' +
        '<rect x="4" y="54" width="34" height="20" rx="6" fill="#2c2f35" ' + OL + '/>' +
        '<rect x="54" y="40" width="40" height="10" rx="3" fill="#1b1208"/><rect x="54" y="58" width="40" height="6" rx="3" fill="#1b1208"/>' +
        '<rect x="30" y="30" width="10" height="8" fill="#555b63" stroke="#1b1208" stroke-width="3"/></svg>',
      // the bar; the chain runs around it and the exhaust puffs out of the body
      screen: { left: 40.8, top: 34.5, width: 58.5, height: 31 }
    },
    grill: {
      w: 12,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 200">' +
        '<path d="M64 150 L42 196 M116 150 L138 196 M90 160 V196" stroke="#1b1208" stroke-width="7" stroke-linecap="round"/>' +
        '<path d="M20 102 H160 Q160 162 90 164 Q20 162 20 102 Z" fill="#2c2f35" ' + OL + '/>' +
        '<path d="M34 118 Q90 132 146 118" fill="none" stroke="#555b63" stroke-width="4"/>' +
        '<rect x="56" y="88" width="30" height="12" rx="5" fill="#7a3f17" stroke="#1b1208" stroke-width="3"/>' +
        '<rect x="96" y="88" width="30" height="12" rx="5" fill="#7a3f17" stroke="#1b1208" stroke-width="3"/>' +
        '<path d="M14 101 H166" stroke="#1b1208" stroke-width="9" stroke-linecap="round"/><path d="M16 101 H164" stroke="#8a8f98" stroke-width="4"/></svg>',
      // the air above the grate: smoke rises here, and the grate glows along its bottom edge
      screen: { left: 8, top: 0, width: 84, height: 52 }
    },
    custom: { w: 14, svg: null, screen: { left: 0, top: 0, width: 100, height: 100 } }
  };

  function animInner(it) {
    var P = it.params || {}, i;
    switch (it.anim) {
      case 'crt-game':
        var c = hexOk(P.color, '#7CFC9A');
        return '<div class="ga-pong" style="color:' + c + '"><i class="ga-pad ga-l"></i><i class="ga-pad ga-r"></i><i class="ga-ball"></i><i class="ga-net"></i></div><i class="ga-scan"></i>';
      case 'n64-tv':
        return '<div class="ga-road"><i class="ga-stripes"></i><i class="ga-kart"></i></div><i class="ga-scan"></i>';
      case 'computer':
        var cube = '';
        ['cf', 'cb', 'cl', 'cr', 'ct', 'cu'].forEach(function (f) { cube += '<i class="ga-face ga-' + f + '"></i>'; });
        return '<div class="ga-cubebox"><div class="ga-cube" style="color:' + hexOk(P.color, '#4fd1ff') + '">' + cube + '</div></div><i class="ga-scan"></i>';
      case 'dvd-bounce':
        var t = esc(String(P.text || 'DVD').slice(0, 8));
        return '<div class="ga-dvd"><svg viewBox="0 0 100 56"><text x="50" y="30" text-anchor="middle" font-family="Oswald,Impact,sans-serif" font-weight="700" font-style="italic" font-size="30" fill="currentColor">' + t +
          '</text><ellipse cx="50" cy="44" rx="40" ry="8" fill="currentColor"/><text x="50" y="47" text-anchor="middle" font-family="Oswald,sans-serif" font-size="8" font-weight="700" fill="#05070a">VIDEO</text></svg></div>';
      case 'lava-lamp':
        // params.colors: [liquid, blobs]; params.glass / params.blob still work
        var lc = Array.isArray(P.colors) ? P.colors : [];
        var liquid = hexOk(lc[0] || P.glass, '#6b2fa0');
        var blob = hexOk(lc[1] || P.blob, '#ff7a2f');
        return '<div class="ga-lava" style="background:linear-gradient(180deg,' + shade(liquid, -0.2) + ',' + liquid + ')">' +
          '<i class="ga-blob ga-b1" style="background:' + blob + '"></i><i class="ga-blob ga-b2" style="background:' + blob + '"></i><i class="ga-blob ga-b3" style="background:' + blob + '"></i></div>';
      case 'record-player':
        return '<div class="ga-vinyl"><i style="background:' + hexOk(P.color, '#c0392b') + '"></i></div>';
      case 'boombox':
        return '<i class="ga-cone ga-c1"></i><i class="ga-cone ga-c2"></i>';
      case 'xmas-lights':
        var cols = Array.isArray(P.colors) && P.colors.length ? P.colors : ['#ff3b3b', '#ffd33b', '#3bff6e', '#3bb4ff', '#ff5ce1'];
        var n = Math.max(4, Math.min(14, parseInt(P.count, 10) || 9)), out = '';
        for (i = 0; i < n; i++) {
          var x = 4 + i * (92 / (n - 1));
          var y = 10 + Math.sin(Math.PI * x / 100) * 52;
          out += '<i class="ga-bulb" style="left:' + x.toFixed(1) + '%;top:' + y.toFixed(1) + '%;background:' + hexOk(cols[i % cols.length], '#ffd33b') +
            ';animation-delay:' + (-(i * 0.37) % 2.2).toFixed(2) + 's"></i>';
        }
        return out;
      case 'ouija':
        return '<i class="ga-planchette"></i>';
      case 'rotisserie':
        return '<div class="ga-oven"><i class="ga-spit"></i><i class="ga-chicken"></i></div>';
      case 'arcade':
        return '<div class="ga-stars"></div><i class="ga-ship"></i><span class="ga-coin">INSERT COIN</span><i class="ga-scan"></i>';
      case 'laptop':
        var lines = '', widths = [62, 40, 78, 30, 55, 70, 24, 48, 66, 36];
        for (i = 0; i < 20; i++) lines += '<i style="width:' + widths[i % 10] + '%;margin-left:' + (i % 3 === 1 ? 10 : i % 3 === 2 ? 20 : 0) + '%"></i>';
        return '<div class="ga-code" style="color:' + hexOk(P.color, '#7CFC9A') + '">' + lines + '</div><i class="ga-cursor"></i>';
      case 'tv-infomercial':
        return '<div class="ga-gym"><svg class="ga-fig" viewBox="0 0 40 60"><g fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round">' +
          '<circle cx="20" cy="9" r="5" fill="#fff"/><path d="M20 15 V36 M20 36 L12 56 M20 36 L28 56"/>' +
          '<path class="ga-arm ga-arm-l" d="M20 20 L8 30"/><path class="ga-arm ga-arm-r" d="M20 20 L32 30"/></g></svg>' +
          '<span class="ga-callnow">' + esc(String(P.text || 'CALL NOW!').slice(0, 14)) + '</span>' +
          '<div class="ga-ticker"><span>' + esc(String(P.ticker || '1-800-GET-FIT · 3 EASY PAYMENTS · ORDER TODAY ·').slice(0, 60)) + '</span></div></div><i class="ga-scan"></i>';
      case 'chainsaw':
        return '<svg class="ga-chain" viewBox="0 0 100 30" preserveAspectRatio="none"><rect x="4" y="6" width="92" height="18" rx="9" fill="none" stroke="#3d4148" stroke-width="4.5" stroke-dasharray="3.5 2.5"/></svg>' +
          '<i class="ga-puff"></i><i class="ga-puff ga-puff2"></i>';
      case 'grill':
        return '<i class="ga-smoke ga-s1"></i><i class="ga-smoke ga-s2"></i><i class="ga-smoke ga-s3"></i><i class="ga-sizzle"></i>';
      case 'neon-sign':
        if (P.shape === 'hotdog') {
          var bun = hexOk(P.color, '#ffb347'), dog = hexOk(P.color2, '#ff4f6d'), mus = hexOk(P.color3, '#ffe14f');
          return '<svg class="ga-hotdog" viewBox="0 0 120 60" fill="none" stroke-linecap="round" stroke-linejoin="round" style="filter:drop-shadow(0 0 1.2cqh ' + bun + ') drop-shadow(0 0 4cqh ' + dog + ')">' +
            '<path d="M10 30 C8 50 112 50 110 30" stroke="' + bun + '" stroke-width="4"/>' +
            '<path d="M14 27 C14 12 106 12 106 27 C106 38 14 38 14 27 Z" stroke="' + dog + '" stroke-width="4"/>' +
            '<path class="ga-mustard" d="M26 25 q6 -7 12 0 t12 0 t12 0 t12 0 t12 0 t10 0" stroke="' + mus + '" stroke-width="3"/></svg>';
        }
        var nc = hexOk(P.color, '#ff4fd8');
        return '<span class="ga-neon" style="color:' + nc + ';text-shadow:0 0 .6cqh ' + nc + ',0 0 3cqh ' + nc + ',0 0 7cqh ' + nc + '">' + esc(String(P.text || 'OPEN').slice(0, 14)) + '</span>';
      // The cases below are drawn over the finished locker pictures (ART_LIVE). They add motion to what is
      // already painted instead of replacing it: a sheen on the record, a glow on the neon sign.
      case 'record-art':
        return '<i class="ga-sheen"></i><i class="ga-reclabel"></i><i class="ga-spindle"></i>';
      case 'neon-art':
        return '<i class="ga-neonglow"></i>';
      case 'chainsaw-art':
        return '<svg class="ga-chain" viewBox="0 0 100 30" preserveAspectRatio="none"><rect x="3" y="4" width="94" height="22" rx="11" fill="none" stroke="#1b1208" stroke-width="3" stroke-dasharray="3.5 2.5"/></svg>';
      case 'exhaust-art':
        return '<i class="ga-puff"></i><i class="ga-puff ga-puff2"></i><i class="ga-puff ga-puff3"></i>';
      case 'custom':
        var frames = Math.max(2, parseInt(it.frames, 10) || 2), fps = Math.max(1, Math.min(30, num(it.fps) || 8));
        return '<i class="ga-sprite" style="background-image:url(\'' + esc(it.img) + '\');background-size:' + frames * 100 + '% 100%;animation-duration:' +
          (frames / fps).toFixed(2) + 's;animation-timing-function:steps(' + frames + ',jump-none)"></i>';
    }
    return '';
  }

  var ANIM_CSS = [
    '.gntc-anim{position:absolute;overflow:hidden;pointer-events:none;container-type:size}',
    '.gntc-anim i,.gntc-anim span,.gntc-anim div{position:absolute;display:block}',
    // paused unless the cabinet is on screen; frozen when the tab is hidden or a pop-up covers the room
    '.gntc-anim,.gntc-anim *{animation-play-state:paused}',
    '.gntc-live .gntc-anim,.gntc-live .gntc-anim *{animation-play-state:running}',
    'html.gntc-tab-hidden .gntc-anim,html.gntc-tab-hidden .gntc-anim *,html.gntc-modal-open .gntc-mini .gntc-anim,html.gntc-modal-open .gntc-mini .gntc-anim *{animation-play-state:paused!important}',
    'html.gntc-reduce-motion .gntc-anim,html.gntc-reduce-motion .gntc-anim *{animation:none!important}',
    '.ga-scan{inset:0;background:repeating-linear-gradient(0deg,rgba(0,0,0,.28) 0 1px,transparent 1px 3px);animation:gaFlick 3s steps(2) infinite}',
    '@keyframes gaFlick{0%,92%{opacity:1}96%{opacity:.75}}',
    // crt-game: a little pong loop
    '.ga-pong{inset:0;background:#06140a}',
    '.ga-pad{width:4%;height:24%;background:currentColor;top:30%}.ga-l{left:6%;animation:gaPadL 1.1s linear infinite alternate}.ga-r{right:6%;animation:gaPadR 1.3s ease-in-out infinite alternate}',
    '.ga-ball{width:5%;aspect-ratio:1;background:currentColor;left:12%;top:20%;animation:gaBx 1.6s linear infinite alternate,gaBy 1.1s linear infinite alternate}',
    '.ga-net{left:49.5%;top:0;bottom:0;width:1%;background:repeating-linear-gradient(currentColor 0 6%,transparent 6% 12%);opacity:.5}',
    '@keyframes gaPadL{from{top:4%}to{top:72%}}@keyframes gaPadR{from{top:62%}to{top:10%}}',
    '@keyframes gaBx{from{left:10%}to{left:85%}}@keyframes gaBy{from{top:4%}to{top:88%}}',
    // n64-tv: a road scrolling toward the viewer
    '.ga-road{inset:0;background:linear-gradient(#7ec8ff 0 40%,#3fa34d 40%)}',
    '.ga-stripes{left:0;right:0;top:40%;bottom:0;clip-path:polygon(44% 0,56% 0,100% 100%,0 100%);background:repeating-linear-gradient(180deg,#555 0 10%,#777 10% 20%);background-size:100% 200%;animation:gaRoad .6s linear infinite}',
    '@keyframes gaRoad{from{background-position:0 0}to{background-position:0 40%}}',
    '.ga-kart{width:16%;height:16%;left:42%;bottom:8%;background:#e74c3c;border-radius:30% 30% 15% 15%;box-shadow:inset 0 -.8cqh 0 #1b1208;animation:gaKart 1.8s ease-in-out infinite alternate}',
    '@keyframes gaKart{from{left:30%}to{left:54%}}',
    // computer: spinning wireframe cube
    '.ga-cubebox{inset:0;background:#001b33;perspective:120cqmin}',
    '.ga-cube{left:50%;top:50%;width:40cqmin;height:40cqmin;margin:-20cqmin 0 0 -20cqmin;transform-style:preserve-3d;animation:gaSpin 6s linear infinite}',
    '.ga-face{inset:0;border:1.2cqmin solid currentColor;background:rgba(79,209,255,.08)}',
    '.ga-cf{transform:translateZ(20cqmin)}.ga-cb{transform:rotateY(180deg) translateZ(20cqmin)}.ga-cl{transform:rotateY(-90deg) translateZ(20cqmin)}',
    '.ga-cr{transform:rotateY(90deg) translateZ(20cqmin)}.ga-ct{transform:rotateX(90deg) translateZ(20cqmin)}.ga-cu{transform:rotateX(-90deg) translateZ(20cqmin)}',
    '@keyframes gaSpin{from{transform:rotateX(-20deg) rotateY(0)}to{transform:rotateX(-20deg) rotateY(360deg)}}',
    // dvd-bounce: the logo changes color each time it hits a wall (x every 3s, y every 2s)
    '.ga-dvd{width:30%;height:26%;left:8%;top:10%;color:#ff4fd8;animation:gaDx 3s linear infinite alternate,gaDy 2s linear infinite alternate,gaDc 6s step-end infinite}',
    '.ga-dvd svg{width:100%;height:100%;display:block}',
    '@keyframes gaDx{from{left:0}to{left:70%}}@keyframes gaDy{from{top:0}to{top:74%}}',
    '@keyframes gaDc{0%{color:#ff4fd8}33.333%{color:#4fd1ff}50%{color:#F2C14E}66.667%{color:#7CFC9A}100%{color:#ff4fd8}}',
    // lava-lamp
    '.ga-lava{inset:0;border-radius:40% 40% 30% 30%/18% 18% 10% 10%}',
    '.ga-blob{border-radius:50%;filter:blur(.6cqw)}',
    '.ga-b1{width:46%;height:16%;left:22%;top:70%;animation:gaLava 9s ease-in-out infinite alternate}',
    '.ga-b2{width:34%;height:12%;left:44%;top:40%;animation:gaLava 12s ease-in-out -4s infinite alternate-reverse}',
    '.ga-b3{width:60%;height:12%;left:20%;bottom:0;border-radius:50% 50% 0 0}',
    '@keyframes gaLava{0%{top:76%;transform:scale(1,1)}50%{transform:scale(.8,1.25)}100%{top:6%;transform:scale(1.1,.9)}}',
    // record-player
    '.ga-vinyl{inset:4%;border-radius:50%;background:repeating-radial-gradient(circle,#111 0 1.2%,#2a2a2a 1.2% 2.4%);box-shadow:0 0 0 .6cqw #000;animation:gaRot 1.8s linear infinite}',
    '.ga-vinyl i{left:35%;top:35%;width:30%;height:30%;border-radius:50%;box-shadow:inset 1.8cqw 0 0 rgba(255,255,255,.35)}',
    '@keyframes gaRot{to{transform:rotate(360deg)}}',
    // boombox: speakers pulse on the beat
    '.ga-cone{width:34%;aspect-ratio:1;top:6%;border-radius:50%;background:radial-gradient(circle,#555b63 0 18%,#1b1208 19% 24%,#3d4148 25% 60%,#1b1208 61%);animation:gaBeat .5s ease-in-out infinite alternate}',
    '.ga-c1{left:4.5%}.ga-c2{right:4.5%;animation-delay:-.25s}',
    '@keyframes gaBeat{from{transform:scale(.94)}to{transform:scale(1.06)}}',
    // xmas-lights
    '.ga-bulb{width:5%;height:22%;margin-left:-2.5%;border-radius:45% 45% 50% 50%;border:.3cqw solid #1b1208;animation:gaTwinkle 2.2s ease-in-out infinite}',
    '@keyframes gaTwinkle{0%,100%{filter:brightness(1.25);box-shadow:0 0 2cqw currentColor}50%{filter:brightness(.55)}}',
    // ouija: the planchette drifts between letters
    '.ga-planchette{width:16%;height:30%;left:42%;top:34%;background:radial-gradient(circle at 50% 42%,rgba(0,0,0,0) 0 16%,#f3e6c8 17%);border:.5cqw solid #1b1208;border-radius:50% 50% 50% 50%/60% 60% 40% 40%;animation:gaDrift 11s ease-in-out infinite}',
    '@keyframes gaDrift{0%{left:42%;top:34%}20%{left:14%;top:12%}40%{left:62%;top:30%}60%{left:72%;top:10%}80%{left:30%;top:46%}100%{left:42%;top:34%}}',
    // rotisserie
    '.ga-oven{inset:0;background:radial-gradient(ellipse at 50% 60%,#ff9a3c,#7a2a08);animation:gaGlow 2.4s ease-in-out infinite alternate}',
    '.ga-spit{left:4%;right:4%;top:48%;height:3%;background:#c9ced6}',
    '.ga-chicken{left:30%;top:24%;width:40%;height:52%;border-radius:50%;background:linear-gradient(90deg,#8a4a1c,#d9893a 45%,#8a4a1c);border:.5cqw solid #1b1208;animation:gaTurn 2.6s linear infinite}',
    '@keyframes gaTurn{0%{transform:scaleY(1);filter:brightness(1)}50%{transform:scaleY(.72);filter:brightness(.82)}100%{transform:scaleY(1);filter:brightness(1)}}',
    '@keyframes gaGlow{from{filter:brightness(.92)}to{filter:brightness(1.1)}}',
    // arcade
    '.ga-stars{inset:0;background:#05070a radial-gradient(circle,#fff 0 1px,transparent 1.5px) 0 0/22% 30%;animation:gaStars 2s linear infinite}',
    '@keyframes gaStars{to{background-position:0 30%}}',
    '.ga-ship{width:14%;height:16%;left:43%;bottom:22%;background:#4fd1ff;clip-path:polygon(50% 0,100% 100%,0 100%);animation:gaShip 2.4s ease-in-out infinite alternate}',
    '@keyframes gaShip{from{left:14%}to{left:72%}}',
    '.ga-coin{left:0;right:0;bottom:4%;text-align:center;font:700 11cqh/1 Oswald,sans-serif;color:#F2C14E;letter-spacing:.08em;animation:gaBlink 1.2s steps(2) infinite}',
    '@keyframes gaBlink{50%{opacity:0}}',
    // neon-sign flicker
    '.ga-neon{inset:0;display:flex!important;align-items:center;justify-content:center;font:700 46cqh/1 \'Brush Script MT\',\'Segoe Script\',cursive;white-space:nowrap;animation:gaNeon 5s linear infinite}',
    '@keyframes gaNeon{0%,18%,22%,25%,53%,57%,100%{opacity:1}20%,24%,55%{opacity:.35}}',
    // laptop: code scrolling up, blinking cursor
    '.ga-laptop{background:#0b1220}',
    '.ga-code{left:7%;right:7%;top:0;animation:gaCode 7s linear infinite}',
    '.gntc-anim .ga-code i{position:relative;height:4.5cqh;margin:3.5cqh 0;border-radius:1cqh;background:currentColor;opacity:.75}',
    '@keyframes gaCode{from{transform:translateY(0)}to{transform:translateY(-50%)}}',
    '.ga-cursor{width:3.5%;height:9%;right:9%;bottom:7%;background:#fff;animation:gaBlink 1s steps(2) infinite}',
    // tv-infomercial: a figure doing reps, a flashing CALL NOW and a ticker
    '.ga-gym{inset:0;background:linear-gradient(#ff7ac8,#ffb86b 70%,#5a3a8a 70%)}',
    '.ga-fig{position:absolute;left:38%;top:6%;width:24%;height:66%;overflow:visible;animation:gaReps .9s ease-in-out infinite alternate;transform-origin:50% 100%}',
    '.ga-arm{transform-box:view-box;animation:gaArms .9s ease-in-out infinite alternate}.ga-arm-l{transform-origin:20px 20px}.ga-arm-r{transform-origin:20px 20px;animation-name:gaArmsR}',
    '@keyframes gaReps{from{transform:translateY(0) scaleY(1)}to{transform:translateY(8%) scaleY(.86)}}',
    '@keyframes gaArms{from{transform:rotate(0)}to{transform:rotate(80deg)}}@keyframes gaArmsR{from{transform:rotate(0)}to{transform:rotate(-80deg)}}',
    '.ga-callnow{left:8%;top:6%;padding:0 3%;font:700 13cqh/1.3 Oswald,sans-serif;color:#fff;background:#e0182d;transform:rotate(-6deg);animation:gaCall .8s steps(2) infinite}',
    '@keyframes gaCall{50%{background:#F2C14E;color:#1b1208}}',
    '.ga-ticker{left:0;right:0;bottom:0;height:20%;background:#1b1208;overflow:hidden}',
    '.gntc-anim .ga-ticker span{left:0;top:10%;white-space:nowrap;font:700 12cqh/1.2 Oswald,sans-serif;color:#F2C14E;animation:gaTicker 9s linear infinite}',
    '@keyframes gaTicker{from{transform:translateX(100cqw)}to{transform:translateX(-100%)}}',
    // chainsaw: chain teeth run around the bar, the bar judders, exhaust puffs
    '.ga-chainsaw{overflow:visible}',
    '.ga-chain{position:absolute;inset:0;width:100%;height:100%;overflow:visible;animation:gaJudder .14s steps(2) infinite}',
    '.ga-chain rect{animation:gaTeeth .35s linear infinite}',
    '@keyframes gaTeeth{to{stroke-dashoffset:-12}}@keyframes gaJudder{50%{transform:translate(.4%,-1.5%)}}',
    '.ga-puff{left:-48%;top:-12%;width:10%;aspect-ratio:1;border-radius:50%;background:rgba(200,200,200,.75);opacity:0;animation:gaPuff 3.2s ease-out infinite}',
    '.ga-puff2{animation-delay:-1.6s;left:-46%}',
    '@keyframes gaPuff{0%,70%{opacity:0;transform:translate(0,0) scale(.4)}76%{opacity:.8}100%{opacity:0;transform:translate(-60%,-160%) scale(1.8)}}',
    // grill: smoke wisps rise and drift, the grate flickers
    '.ga-smoke{bottom:6%;width:26%;height:30%;border-radius:50%;background:radial-gradient(ellipse,rgba(225,225,225,.55),rgba(225,225,225,0) 70%);filter:blur(.5cqw);animation:gaSmoke 4.5s ease-in infinite}',
    '.ga-s1{left:18%}.ga-s2{left:42%;animation-delay:-1.5s}.ga-s3{left:62%;animation-delay:-3s}',
    '@keyframes gaSmoke{0%{transform:translate(0,0) scale(.6);opacity:0}15%{opacity:.9}50%{transform:translate(12%,-90%) scale(1)}100%{transform:translate(-10%,-200%) scale(1.5);opacity:0}}',
    '.ga-sizzle{left:6%;right:6%;bottom:0;height:9%;background:linear-gradient(rgba(255,140,40,0),rgba(255,120,30,.75));animation:gaSizzle .7s steps(3) infinite}',
    '@keyframes gaSizzle{0%{opacity:.45}33%{opacity:.9}66%{opacity:.6}}',
    // neon hot dog: the sign flickers and the mustard flashes
    '.ga-hotdog{position:absolute;left:6%;top:8%;width:88%;height:84%;animation:gaNeon 5s linear infinite}',
    '.ga-mustard{animation:gaBlink 1.1s steps(2) infinite}',
    // finished-picture overlays (ART_LIVE)
    '.ga-dvd-bounce{background:#0e1a1b}',
    '.ga-record-art{overflow:hidden}',
    '.ga-sheen{inset:0;border-radius:50%;background:conic-gradient(from 0deg,rgba(255,255,255,0) 0 5%,rgba(255,255,255,.55) 9%,rgba(255,255,255,0) 14% 50%,rgba(255,255,255,.34) 54%,rgba(255,255,255,0) 59%);mix-blend-mode:screen;-webkit-mask:radial-gradient(circle,transparent 0 21%,#000 22%);mask:radial-gradient(circle,transparent 0 21%,#000 22%);animation:gaRot 1.8s linear infinite}',
    '.ga-reclabel{left:32%;top:32%;width:36%;height:36%;border-radius:50%;background:conic-gradient(#f08a24 0 25%,#d9431c 25% 50%,#f6c13e 50% 75%,#d9431c 75%);opacity:.9;animation:gaRot 1.8s linear infinite}',
    '.ga-spindle{left:47%;top:47%;width:6%;height:6%;border-radius:50%;background:#1b1208}',
    '.ga-neon-art{overflow:visible}',
    '.ga-neonglow{inset:0;border-radius:50%;background:radial-gradient(ellipse at 50% 50%,rgba(255,196,96,.62),rgba(255,128,64,.26) 55%,rgba(255,128,64,0) 74%);mix-blend-mode:screen;animation:gaNeon 5s linear infinite}',
    '.ga-chainsaw-art{overflow:visible}',
    '.ga-exhaust-art{overflow:visible}',
    '.ga-exhaust-art .ga-puff{left:15%;top:45%;width:55%;animation-name:gaExh}',
    '.ga-exhaust-art .ga-puff2{animation-delay:-1.1s}.ga-exhaust-art .ga-puff3{animation-delay:-2.2s}',
    '@keyframes gaExh{0%,55%{opacity:0;transform:translate(0,0) scale(.4)}65%{opacity:.8}100%{opacity:0;transform:translate(60%,-190%) scale(1.9)}}',
    // fish tank (js/trophy-live.js)
    '.gntc-livelayer{position:absolute;pointer-events:none}',
    '.gntc-live-tank{position:absolute}.gntc-live-tank canvas{display:block;width:100%;height:100%}',
    '.gntc-tank-hit{position:absolute;inset:-3%;padding:0;border:0;border-radius:10px;background:transparent;cursor:pointer;pointer-events:auto}',
    '.gntc-tank-hit:hover,.gntc-tank-hit:focus-visible{outline:3px solid #F2C14E;outline-offset:1px}',
    '.gntc-tankview{position:fixed;inset:0;z-index:3100;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(0,10,5,.96);overflow-y:auto;overscroll-behavior:contain}',
    '.gntc-tankbox{width:min(100%,960px);display:flex;flex-direction:column;gap:12px}',
    '.gntc-tankbox canvas{display:block;width:100%;height:auto;border-radius:16px;cursor:pointer;touch-action:manipulation}',
    '.gntc-tankbar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:center;background:#7A5E48;border:3px solid #1B1208;border-radius:14px;box-shadow:inset 0 -5px 0 #574131;padding:10px 12px}',
    '.gntc-tb{appearance:none;cursor:pointer;background:#E8B238;color:#1B1208;border:3px solid #1B1208;border-radius:10px;box-shadow:inset 0 -3px 0 #B8821B;padding:6px 12px;font:800 13px/1.2 Inter,system-ui,sans-serif}',
    '.gntc-tb:active{transform:translateY(2px)}.gntc-tb:focus-visible{outline:3px solid #F7F1E3;outline-offset:2px}',
    '.gntc-tb.b{background:#2E6BB0;color:#F7F1E3;box-shadow:inset 0 -3px 0 #1F4E84}.gntc-tb.g{background:#3B7A52;color:#F7F1E3;box-shadow:inset 0 -3px 0 #285739}',
    '.gntc-tb.p{background:#6E468F;color:#F7F1E3;box-shadow:inset 0 -3px 0 #4D2F66}.gntc-tb.r{background:#C83E37;color:#F7F1E3;box-shadow:inset 0 -3px 0 #962B26}.gntc-tb.s{background:#4B525A;color:#F7F1E3;box-shadow:inset 0 -3px 0 #32373D}',
    '.gntc-tankstat{margin-left:auto;background:#4B525A;color:#F7F1E3;border:3px solid #1B1208;border-radius:10px;padding:5px 10px;font:700 12px/1.2 Inter,system-ui,sans-serif}',
    '.gntc-tankhint{margin:0;text-align:center;font-size:12px;color:#EAE6DC;opacity:.85}',
    // custom sprite sheet
    '.ga-sprite{inset:0;background-repeat:no-repeat;animation-name:gaSprite;animation-iteration-count:infinite}',
    '@keyframes gaSprite{from{background-position:0 0}to{background-position:100% 0}}'
  ].join('\n');

  // One observer for every cabinet that holds an animated item: only those on
  // screen animate (the Trophy Room shows ten at once).
  var animIO = null;
  function watchAnims(root) {
    var stages = root.querySelectorAll('.gntc-stage.gntc-has-anim');
    if (!stages.length) return;
    if (!('IntersectionObserver' in window)) { stages.forEach(function (s) { s.classList.add('gntc-live'); }); return; }
    animIO = animIO || new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { e.target.classList.toggle('gntc-live', e.isIntersecting); });
    }, { threshold: 0.05 });
    stages.forEach(function (s) { animIO.observe(s); });
  }
  function unwatchAnims(root) {
    if (!animIO || !root) return;
    root.querySelectorAll('.gntc-stage.gntc-has-anim').forEach(function (s) { animIO.unobserve(s); });
  }
  (function motionFlags() {
    var html = document.documentElement;
    var vis = function () { html.classList.toggle('gntc-tab-hidden', document.hidden); };
    document.addEventListener('visibilitychange', vis);
    vis();
    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      var rm = function () { html.classList.toggle('gntc-reduce-motion', mq.matches); };
      if (mq.addEventListener) mq.addEventListener('change', rm); else if (mq.addListener) mq.addListener(rm);
      rm();
    }
  })();

  // ---------------------------------------------------------------------------
  // Building one cabinet: items, sizes, positions
  // ---------------------------------------------------------------------------
  // Each item ends up with:
  //   place  'front' (stands on the shelf), 'back' (second row, smaller, behind),
  //          'hang' (hangs from the shelf's front lip over the shelf below)
  //   rows   1, or 2 for jerseys/banners/posters that span two shelves
  //   stack  n copies drawn as a tight cluster in one slot (books, cans, ribbons)
  function normPlace(p) { return p === 'back' || p === 'hang' ? p : 'front'; }

  function buildCabinet(slug, files) {
    var autos = (computeAutoAwards()[slug] || []).slice();
    var locker = (files.lockers && files.lockers[slug] && files.lockers[slug].items) || [];
    var claimed = {};
    var items = [];
    var belt = taylorBeltHolder();

    locker.forEach(function (it, i) {
      if (!it) return;
      if (it.belt && !(belt && belt.slug === slug)) return;      // listed for both Taylors, shown for the holder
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
      var isJersey = it.kind === 'jersey';
      var anim = it.anim && ANIMS[it.anim] ? it.anim : null;
      if (it.anim && !anim) console.warn('Trophy case: unknown anim "' + it.anim + '" for ' + slug);
      var A = anim ? ANIMS[anim] : null;
      var place = normPlace(it.place || (award && award.place) || (A && A.place));
      var rows = (it.rows || (award && award.rows) || (A && A.rows) || (isJersey ? 2 : 1)) === 2 ? 2 : 1;
      var jName = isJersey ? [String(it.player || '').trim(), it.number != null && it.number !== '' ? '#' + it.number : ''].filter(Boolean).join(' ') : '';
      items.push({
        jersey: isJersey ? it : null,
        anim: anim, params: it.params || null, frames: it.frames, fps: it.fps,
        screen: it.screen || null,
        meta: isJersey ? [it.team, it.sport ? titleCase(String(it.sport)) + ' jersey' : 'Jersey'].filter(Boolean) : (Array.isArray(it.meta) ? it.meta : null),
        key: 'l' + i,
        awardId: award ? award.id : null,
        auto: autoType || null,               // an unpositioned award entry is laid out with its group
        img: it.custom || it.img || (it.pile && it.pile[0] && (it.pile[0].custom || it.pile[0].img)) || (award && award.img) || '',
        name: it.label || jName || (award && award.name) || 'Keepsake',
        year: year,
        count: autoType === 'weeklyHigh' ? (earned ? earned.count : it.count || null) : (it.count || null),
        story: it.story || (it.belt && belt.story) || (earned && earned.story) || '',
        link: it.link || '',
        plate: !!(award && award.plate && year),
        place: rows === 2 ? 'front' : place, rows: rows,
        stack: Math.max(1, Math.min(12, parseInt(it.stack, 10) || 1)),
        shelf: it.shelf, x: it.x, w: it.w || (award && award.defaultWidth) || (isJersey ? 28 : A ? A.w : 12), z: it.z,
        wFixed: !!it.w,
        inches: num(it.inches) > 0 && !it.w ? num(it.inches) : null,   // real width as drawn; w = inches * L.inchesToW
        raise: Math.max(0, num(it.raise) || 0),                         // % of cabinet height lifted off the shelf (wall-hung pieces)
        rot: it.rotate != null ? num(it.rotate) : (it.lean === 'right' ? 10 : it.lean === 'left' ? -10 : 0),  // degrees, clockwise, about the bottom centre
        hug: !it.rotate && (it.lean === 'right' || it.lean === 'left') ? it.lean : null,                    // a leaning piece rests against the wall / divider on that side
        hookIdx: typeof it.hook === 'number' ? it.hook : null,          // hangs from layout hook #n
        pile: Array.isArray(it.pile) && it.pile.length ? it.pile.map(function (c) { return { img: c.custom || c.img || '', inches: num(c.inches) || 8, rotate: c.rotate, dx: c.dx }; }) : null,
        style: it.style === 'ribbon' || it.style === 'medal' ? it.style : null, color: it.color || null,
        overlay: Array.isArray(it.overlay) ? it.overlay : null,         // printed words drawn over blank art: [{text,left,top,width,height,size,color,rot}] in % of the item box

        handPlaced: (typeof it.shelf === 'number' && typeof it.x === 'number') || typeof it.hook === 'number',
        placed: false
      });
    });

    var nAnim = items.filter(function (it) { return it.anim; }).length;
    if (nAnim > 1) console.warn('Trophy case (' + slug + '): ' + nAnim + ' animated items; each cabinet should have one.');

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
        place: 'front', rows: award && award.rows === 2 ? 2 : 1, stack: 1,
        w: (award && award.defaultWidth) || 12,
        rot: 0, hug: null, hookIdx: null, pile: null, style: null, color: null,
        placed: false
      });
    });
    return items;
  }

  // Layout of n copies in one slot: rows of copies that overlap sideways,
  // each row above offset by half a step, like a pile of cans.
  // Returns the cluster's aspect ratio and each copy's box in % of the slot.
  function stackLayout(n, ar) {
    var rowsN = n <= 3 ? 1 : (n <= 8 ? 2 : 3);
    var cols = Math.ceil(n / rowsN);
    var step = 0.68, lift = 0.78, cw = 1, ch = 1 / ar;
    var W = cw * (1 + (cols - 1) * step) + (rowsN > 1 ? cw * step / 2 : 0);
    var H = ch * (1 + (rowsN - 1) * lift);
    var copies = [], left = n;
    for (var r = 0; r < rowsN && left > 0; r++) {
      var count = Math.min(cols - (r > 0 && cols > 1 ? r % 2 : 0), left);
      var off = (r % 2 ? cw * step / 2 : 0) + (cols - (r % 2 ? 1 : 0) - count) * cw * step / 2;
      for (var c = 0; c < count; c++) {
        copies.push({ left: (off + c * cw * step) / W * 100, bottom: (r * ch * lift) / H * 100, w: cw / W * 100, h: ch / H * 100 });
      }
      left -= count;
    }
    return { aspect: W / H, wUnits: W, copies: copies };
  }

  // Shelf geometry helpers, shared by the layout engine and the layout editor
  // (js/trophy-editor.js) so both place things identically.
  function shelfGeom(L) {
    var SH = L.shelves, nS = SH.length;
    var G = { nS: nS };
    G.lipOf = function (s) { return SH[s].lip != null ? SH[s].lip : (s < nS - 1 ? SH[s + 1].top : SH[s].base + 2); };
    G.clampShelf = function (it) {
      var maxS = it.rows === 2 || it.place === 'hang' ? nS - 2 : nS - 1;
      it.shelf = Math.max(0, Math.min(Math.max(0, maxS), it.shelf));
    };
    // Room above (or below, for hanging) an item, in % of cabinet height.
    G.hookShelf = function (hk) {                    // first shelf whose surface is below the hook
      for (var k = 0; k < nS; k++) if (SH[k].base > hk.y) return k;
      return nS - 1;
    };
    G.clearFor = function (it, s) {
      if (it.hookY != null) return Math.max(2, SH[G.hookShelf({ y: it.hookY })].base - (it.hookY + 1.2));
      if (it.place === 'hang') return (s < nS - 1 ? SH[s + 1].base - G.lipOf(s) : 100 - G.lipOf(s)) * L.hangDrop;
      if (it.rows === 2 && s < nS - 1) return SH[s + 1].base - SH[s].top;
      return SH[s].base - SH[s].top - (it.place === 'back' ? L.backRaise : 0) - (it.raise || 0);
    };
    // Shrinks it.w to the room on shelf s and sets it.h.
    G.fit = function (it, s) {
      var maxW = G.clearFor(it, s) * 0.97 * it.ar / L.aspect;
      maxW = Math.min(maxW, L.inner.right - L.inner.left);
      if (it.w > maxW) it.w = maxW;
      it.h = (it.w / it.ar) * L.aspect;
      G.foot(it);
    };
    // Visual footprint of a tilted piece: it.fpL = how far its leftmost point is from its box's left edge,
    // it.fpW = how wide the tilted piece is. Without a tilt: 0 and it.w.
    G.foot = function (it) {
      var th = (it.rot || 0) * Math.PI / 180;
      if (!th) { it.fpL = 0; it.fpW = it.w; return; }
      var c = Math.cos(th), sn = Math.abs(Math.sin(th)), hW = it.h / L.aspect;
      it.fpL = it.w / 2 * (1 - c) - (th < 0 ? hW * sn : 0);
      it.fpW = it.w * c + hW * sn;
    };
    // it.bottom (or it.top for hanging items), in % of cabinet height.
    G.vertical = function (it) {
      if (it.hookY != null) { it.top = it.hookY + 1.2; it.bottom = null; }
      else if (it.place === 'hang') { it.top = G.lipOf(it.shelf); it.bottom = null; }
      else if (it.rows === 2) it.bottom = 100 - SH[Math.min(nS - 1, it.shelf + 1)].base;
      else it.bottom = 100 - SH[it.shelf].base + (it.place === 'back' ? L.backRaise : 0) + (it.raise || 0);
    };
    return G;
  }

  // Fits item sizes to the shelves and gives the unplaced ones a spot.
  function placeItems(items, L, images, slug) {
    var nS = L.shelves.length;
    var SH = L.shelves;
    var G = shelfGeom(L);
    var lipOf = G.lipOf, clampShelf = G.clampShelf, clearFor = G.clearFor, fit = G.fit;
    items.forEach(function (it) {
      var ar = (images[it.key] && images[it.key].aspect) || 1;
      if (it.stack > 1) { it.stackLayout = stackLayout(it.stack, ar); ar = it.stackLayout.aspect; }
      if (it.pile) {
        it.pileLayout = pileLayout(it.pile, it.pile.map(function (c, j) { return (images[it.key + '#' + j] && images[it.key + '#' + j].aspect) || 1; }));
        ar = it.pileLayout.aspect;
        if (!it.inches && !it.wFixed) it.inches = it.pileLayout.maxInches;
      }
      it.ar = ar;
      if (L.awardRows === 1 && it.awardId && it.rows === 2) it.rows = 1;
      if (it.inches) it.w = it.inches * L.inchesToW * (it.stackLayout ? it.stackLayout.wUnits : 1);
      if (it.awardId && !it.wFixed && L.awardScale !== 1) it.w *= L.awardScale;
      it.reqW = it.w;                       // the width asked for (JSON "w"), before back-row scaling
      if (it.place === 'back') it.w *= L.backScale;
      it.baseW = it.w;
    });

    // Occupied spans per lane and shelf: [x0, x1, auto?]
    var occ = { front: [], back: [], hang: [] };
    for (var s = 0; s < nS; s++) { occ.front.push([]); occ.back.push([]); occ.hang.push([]); }
    // A divider is a wall for every shelf it crosses.
    (L.dividers || []).forEach(function (d) {
      for (var ds = 0; ds < nS; ds++) {
        if (SH[ds].base <= d.top + 0.5 || SH[ds].top >= d.bottom - 0.5) continue;
        var span = [d.x, d.x, false, d.x + 1.64 - L.gap];   // board is ~1% wide; items keep clear of both faces
        occ.front[ds].push(span); occ.back[ds].push(span.slice());
      }
    });
    var occupy = function (it, fp, dense) {
      var vx = it.x + (it.fpL || 0), vw = it.fpW != null ? it.fpW : it.w;
      var span = [vx, vx + (fp != null ? fp : vw), !!dense, vx + vw];
      occ[it.place][it.shelf].push(span);
      if (it.rows === 2) occ.front[it.shelf + 1].push(span);
    };

    // First x on shelf s (lane) with room for an item of footprint fp and full
    // width w. Automatic trophies may tuck under each other by L.overlap.
    // A shelf may be shorter than the cabinet ("left" / "right" on the shelf, as on a
    // short ledge); a two-shelf piece stands on the lower shelf, so it uses that one's extent.
    function spanOf(s, rows, wall) {
      var sh = SH[rows === 2 ? Math.min(nS - 1, s + 1) : s];
      var lo = sh.left != null ? sh.left : L.inner.left, hi = sh.right != null ? sh.right : L.inner.right;
      // wall: start past the end of a short ledge above, where the wall is open
      if (wall && rows === 2 && SH[s].right != null && SH[s].right > lo) lo = SH[s].right + L.gap;
      return [lo, hi];
    }
    function freeSpot(lane, s, fp, w, isAuto, rows, wall) {
      var spans = occ[lane][s].concat(rows === 2 && s + 1 < nS ? occ[lane][s + 1] : []);
      spans.sort(function (a, b) { return a[0] - b[0]; });
      var ext = spanOf(s, rows, wall);
      var cursor = ext[0];
      for (var i = 0; i <= spans.length; i++) {
        var nextAuto = i < spans.length && spans[i][2];
        var end = i < spans.length ? spans[i][0] - (isAuto && nextAuto ? 0 : L.gap) : ext[1];
        var need = i < spans.length && isAuto && nextAuto ? fp : w;
        if (end - cursor >= need - 0.01) return cursor;
        if (i < spans.length) {
          // Another automatic trophy may tuck under this one; anything else clears it fully.
          var after = isAuto && spans[i][2] ? spans[i][1] : spans[i][3] + L.gap;
          if (after > cursor) cursor = after;
        }
      }
      return null;
    }
    // Same as freeSpot, but the rightmost gap: a leaning piece rests against the wall or divider on its right.
    function rightSpot(lane, s, fp, rows) {
      var spans = occ[lane][s].concat(rows === 2 && s + 1 < nS ? occ[lane][s + 1] : []);
      var ext = spanOf(s, rows);
      var x = ext[1] - fp;
      for (var guard = 0; guard < 40 && x >= ext[0] - 0.01; guard++) {
        var hit = null;
        for (var i = 0; i < spans.length; i++) {
          var sp = spans[i];
          if (x < sp[3] + L.gap - 0.01 && x + fp > sp[0] - L.gap + 0.01) { if (!hit || sp[0] < hit[0]) hit = sp; }
        }
        if (!hit) return x;
        x = hit[0] - L.gap - fp;
      }
      return null;
    }
    function freeWidth(lane, s) {
      var ext = spanOf(s, 1);
      return ext[1] - ext[0] - occ[lane][s].reduce(function (t, sp) { return t + (sp[1] - sp[0]) + L.gap; }, 0);
    }
    function shelfOrder(start, dir) {
      var order = [];
      for (var k = 0; k < nS; k++) order.push(((start + dir * k) % nS + nS) % nS);
      return order;
    }
    function warn(msg) { console.warn('Trophy case (' + slug + '): ' + msg); }

    // 1. Hand-placed items keep their spot.
    items.forEach(function (it) {
      if (!it.handPlaced) return;
      var hk = it.hookIdx != null ? (L.hooks || [])[it.hookIdx] : null;
      if (it.hookIdx != null && !hk) { warn('"' + itemLabel(it) + '" asks for hook ' + it.hookIdx + ', which the layout does not have.'); it.handPlaced = false; return; }
      if (hk) {                                        // hangs from a wall hook, centred under it
        it.place = 'hang'; it.rows = 1; it.hookY = hk.y;
        it.shelf = G.hookShelf(hk);
        fit(it, it.shelf);
        it.x = hk.x - it.w / 2;
        it.placed = true;
        return;
      }
      clampShelf(it);
      fit(it, it.shelf);
      it.placed = true;
      occupy(it);
    });

    // Places one item in the first free spot from shelf `start` onward.
    // Returns the shelf used, or -1.
    function placeOne(it, start, dir, ov) {
      ov = ov || 0;
      var dense = !!it.auto && ov > 0;
      var order = shelfOrder(start, dir);
      for (var tries = 0; tries < 3; tries++) {
        for (var i = 0; i < order.length; i++) {
          var sh = order[i];
          if ((it.rows === 2 || it.place === 'hang') && sh > nS - 2) continue;
          var w0 = it.w;
          fit(it, sh);
          var fw = it.fpW;                             // visual width (wider than it.w when tilted)
          var fp = dense ? fw * (1 - ov) : fw;
          // a framed two-shelf piece prefers the open wall beside a short ledge
          var x = it.rows === 2 && !it.auto ? freeSpot(it.place, sh, fp, fw, dense, it.rows, true) : null;
          if (x == null && it.hug === 'right') x = rightSpot(it.place, sh, fw, it.rows);
          if (x == null) x = freeSpot(it.place, sh, fp, fw, dense, it.rows);
          if (x != null) {
            it.shelf = sh; it.x = x - (it.fpL || 0); it.placed = true;
            occupy(it, dense ? fp : null, dense);
            return sh;
          }
          it.w = w0;
        }
        it.w *= 0.85;
      }
      return -1;
    }

    var autoOnShelf = [];
    for (var s2 = 0; s2 < nS; s2++) autoOnShelf.push([]);

    // 2. Automatic awards, in groups, packed densely.
    AUTO_GROUPS.forEach(function (g) {
      var gShelf = L.autoShelves && L.autoShelves[g.autos[0]] != null ? L.autoShelves[g.autos[0]] : g.shelf;
      var start = gShelf < 0 ? nS - 1 : Math.min(gShelf, nS - 1);
      var group = items.filter(function (it) { return !it.placed && it.auto && g.autos.indexOf(it.auto) !== -1; });
      group.sort(function (a, b) {
        return g.autos.indexOf(a.auto) - g.autos.indexOf(b.auto) || (a.year || 0) - (b.year || 0);
      });
      if (!group.length) return;

      // Spaced out when the row fits; otherwise the trophies tuck under each
      // other (up to L.overlap), and if that is not enough they shrink (not
      // below L.minScale) before anything spills to another shelf.
      group.forEach(function (it) { fit(it, start); });
      var free = freeWidth('front', start);
      var total = group.reduce(function (t, it) { return t + it.w; }, 0);
      var tuckable = total - group[group.length - 1].w;
      var ov = 0;
      if (total + L.gap * (group.length - 1) > free && tuckable > 0) {
        ov = Math.min(L.overlap, (total - free) / tuckable + 0.002);
        var need = total - tuckable * ov;
        if (need > free && free > 0) {
          var k = Math.max(L.minScale, free / need * 0.995);
          group.forEach(function (it) { it.w *= k; it.h *= k; });
        }
      }

      group.forEach(function (it) {
        var sh = placeOne(it, start, g.dir, ov);
        if (sh === -1) {
          it.shelf = start; it.x = L.inner.left; it.placed = true; it.z = 39;
          fit(it, start);
          warn('cabinet overflowed; "' + itemLabel(it) + '" is overlapping on shelf ' + (start + 1) + '.');
          return;
        }
        if (sh !== start) warn('shelf ' + (start + 1) + ' is full; "' + itemLabel(it) + '" moved to shelf ' + (sh + 1) + '.');
        autoOnShelf[sh].push(it);
      });
    });

    // 3. Personal items with no position: front items fill from shelf 4 down,
    //    back-row items from the top, hanging items from shelf 2.
    var startFor = { front: Math.min(3, nS - 1), back: 0, hang: Math.min(1, nS - 2) };
    // Framed two-shelf pieces first: they need the most room.
    items.slice().sort(function (a, b) {
      // two-shelf pieces first, then biggest first, so large things claim the open areas and small ones fill around them
      return (b.rows === 2) - (a.rows === 2) || (V2 ? (b.w * b.w / b.ar) - (a.w * a.w / a.ar) : 0);
    }).forEach(function (it) {
      if (it.placed) return;
      var start = it.rows === 2 ? Math.min(2, nS - 2) : startFor[it.place];
      var sh = placeOne(it, Math.max(0, start), 1);
      if (sh === -1) {
        it.shelf = Math.max(0, start); it.x = L.inner.left; it.placed = true; it.z = 39;
        fit(it, it.shelf);
        warn('cabinet overflowed; "' + itemLabel(it) + '" is overlapping on shelf ' + (it.shelf + 1) + '.');
      }
    });

    // Center engine-placed rows on shelves that have nothing else in front.
    for (var s3 = 0; s3 < nS; s3++) {
      var row = autoOnShelf[s3];
      if (!row.length || row.length !== occ.front[s3].length) continue;
      // A two-shelf piece has already pushed things below it aside: leave it where it is.
      if (row.some(function (it) { return it.rows === 2; })) continue;
      var minX = Math.min.apply(null, row.map(function (it) { return it.x; }));
      var maxX = Math.max.apply(null, row.map(function (it) { return it.x + it.w; }));
      var ext3 = spanOf(s3, 1);
      var shift = (ext3[0] + ext3[1]) / 2 - (minX + maxX) / 2;
      row.forEach(function (it) { it.x += shift; });
    }

    // Vertical position and stacking order.
    var order = {};
    items.slice().sort(function (a, b) { return a.x - b.x; }).forEach(function (it) {
      G.vertical(it);
      if (it.z == null) {
        var k2 = it.place + it.shelf;
        order[k2] = (order[k2] || 0) + 1;
        // Framed two-shelf pieces sit in front of wall-hung pennants (30); medals hang over everything.
        it.z = it.place === 'back' ? 10 + order[k2] : it.place === 'hang' ? 45 + order[k2] : it.rows === 2 ? 34 + Math.min(8, order[k2]) : 20 + Math.min(9, order[k2]);
      }
    });
    if (V2) {                                          // an empty shelf is a layout mistake, not a feature
      var used = SH.map(function () { return 0; });
      items.forEach(function (it) {
        if (it.place === 'hang') return;
        used[it.shelf]++;
        if (it.rows === 2) used[Math.min(nS - 1, it.shelf + 1)]++;
      });
      SH.forEach(function (sh, i) {
        if (!used[i] && (L.allowEmpty || []).indexOf(i) === -1) warn('shelf ' + (i + 1) + ' is empty: give it something or take it out of the layout.');
      });
    }
    return items;
  }

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------
  var CSS = [
    '.gntc-stage{position:relative;width:100%;container-type:inline-size;user-select:none;-webkit-user-select:none}',
    '.gntc-stage>.gntc-bg{position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none}',
    '.gntc-item{position:absolute;padding:0;margin:0;border:0;background:none;cursor:pointer;border-radius:4px;transition:transform .15s ease,filter .15s ease;transform-origin:50% 100%;transform:rotate(var(--rot,0deg))}',
    '.gntc-item img{display:block;width:100%;height:100%;object-fit:contain;object-position:50% 100%;pointer-events:none;filter:drop-shadow(0 .6cqw .5cqw rgba(0,0,0,.45))}',
    '.gntc-item .gntc-copy{position:absolute;height:auto}',
    '.gntc-item>.gntc-svg{display:block;width:100%;height:100%;overflow:visible;filter:drop-shadow(0 .6cqw .5cqw rgba(0,0,0,.45))}',
    '.gntc-stage>.gntc-kit{position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;z-index:2}',
    '.gntc-hang{transform-origin:50% 0}.gntc-hang img{object-position:50% 0}',
    '.gntc-back{filter:brightness(.8) saturate(.9)}',
    '.gntc-item:hover,.gntc-item.is-active{transform:translateY(-1.5%) rotate(var(--rot,0deg)) scale(1.04);filter:brightness(1.08)}',
    '.gntc-hang:hover,.gntc-hang.is-active{transform:rotate(calc(var(--rot,0deg) - 4deg)) scale(1.05)}',
    '.gntc-item:focus-visible{outline:3px solid #F2C14E;outline-offset:2px}',
    '.gntc-mini .gntc-item{cursor:inherit;pointer-events:none}',
    '.gntc-static{position:relative;width:100%;overflow:hidden;border-radius:10px;background:#112919}',
    '.gntc-lockerimg{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;display:block}',
    '.gntc-contents{margin:.9rem auto 0;max-width:34rem;padding:0;list-style:none;display:flex;flex-wrap:wrap;gap:.4rem;justify-content:center}',
    '.gntc-contents li{border:1px solid var(--border);border-radius:999px;padding:.2rem .65rem;font-size:.75rem;color:var(--text-muted);background:rgba(255,255,255,.03)}',
    '.gntc-belt{position:absolute;height:auto;max-width:none;display:block}',
    '.gntc-platelayer{position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none}',
    '.gntc-yr{position:absolute;display:flex;align-items:center;justify-content:center;font-family:Oswald,sans-serif;font-weight:700;letter-spacing:.02em;color:#3a2407;line-height:1;white-space:nowrap;text-shadow:0 .04em 0 rgba(255,244,205,.55);pointer-events:none;overflow:hidden}',
    '.gntc-caddy{color:#1f4a33;text-shadow:none}',
    '.gntc-hit{position:absolute;pointer-events:auto;background:transparent;border:0;padding:0;margin:0;cursor:pointer;border-radius:8px}',
    '.gntc-hit:hover,.gntc-hit:focus-visible{background:rgba(255,226,140,.13);outline:2px solid rgba(255,214,102,.75);outline-offset:-2px}',
    '.gntc-tip{position:absolute;z-index:6;max-width:min(260px,86%);padding:.5rem .65rem;border-radius:8px;background:rgba(14,22,18,.95);border:1px solid rgba(255,214,102,.55);color:#f4ecd8;font-size:.78rem;line-height:1.3;pointer-events:none;opacity:0;transform:translateY(3px);transition:opacity .12s,transform .12s;box-shadow:0 6px 18px rgba(0,0,0,.45)}',
    '.gntc-tip.on{opacity:1;transform:none}',
    '.gntc-tip b{font-family:Oswald,sans-serif;font-size:1rem;letter-spacing:.04em;color:#ffd666;margin-right:.35rem}',
    '.gntc-tip span{display:block;margin-top:.25rem;color:#cfd8cf;font-size:.72rem}',
    '.gntc-contents-h{margin:1rem 0 0;text-align:center;font-family:Oswald,sans-serif;font-size:.8rem;letter-spacing:.12em;text-transform:uppercase;color:var(--text-muted)}',
    '.gntc-plate{position:absolute;display:flex;align-items:center;justify-content:center;font-family:Oswald,sans-serif;font-weight:700;letter-spacing:.04em;color:#2b1a08;line-height:1;pointer-events:none;text-shadow:0 1px 0 rgba(255,255,255,.35)}',
    '.gntc-print{position:absolute;display:flex;align-items:center;justify-content:center;text-align:center;font-family:Oswald,sans-serif;font-weight:700;letter-spacing:.03em;line-height:1;white-space:nowrap;pointer-events:none}',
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
    st.textContent = CSS + '\n' + ANIM_CSS;
    document.head.appendChild(st);
  }

  // Resolves to everything needed to draw one cabinet.
  function prepare(slug) {
    return Promise.all([loadFiles(), whenDataReady(), V2 ? fetch('data/layouts/' + slug + '.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }) : null]).then(function (r) {
      var files = r[0], lay = r[2];
      var items = buildCabinet(slug, files);
      applyArrangement(items, lay);
      applyHang(items, lay);
      var pileImgs = {};
      var pileJobs = [];
      items.forEach(function (it) {
        if (it.pile) it.pile.forEach(function (c, i) { pileJobs.push(resolveImage(c.img, null).then(function (r) { pileImgs[it.key + '#' + i] = r; })); });
      });
      return Promise.all(pileJobs).then(function () { return Promise.all([resolveImage(CABINET_SRC, 'cabinet')].concat(items.map(function (it) {
        if (it.jersey) return Promise.resolve({ src: '', aspect: 0.75, real: false });
        if (it.style) return Promise.resolve({ src: '', aspect: HANG_AR[it.style], real: false });
        if (it.pile) return Promise.resolve({ src: (pileImgs[it.key + '#0'] || {}).src || '', aspect: 1, real: true });
        if (it.anim === 'custom') {
          return resolveImage(it.img, null).then(function (r) {
            var f = Math.max(2, parseInt(it.frames, 10) || 2);
            return r.real ? { src: r.src, aspect: r.aspect / f, real: true } : r;
          });
        }
        if (it.anim) return resolveImage(it.img, null, ANIMS[it.anim].svg);
        return resolveImage(it.img, it.awardId);
      }))); }).then(function (imgs) {
        var cab = imgs[0];
        var L = layoutFor(files, cab, lay);
        var images = {};
        items.forEach(function (it, i) { images[it.key] = imgs[i + 1]; if (it.pile) it.pile.forEach(function (c, j) { images[it.key + '#' + j] = pileImgs[it.key + '#' + j]; }); });
        placeItems(items, L, images, slug);
        return { slug: slug, files: files, items: items, images: images, layout: L, cabinet: cab, lay: lay };
      });
    });
  }

  // Hanging awards (layout "hang"): { autoType: { style: 'ribbon'|'medal', color, hooks: [hook index, ...], w } }.
  // Matching awards, oldest first, hang from the listed hooks, drawn as engine ribbons / medals.
  var HANG_AR = { ribbon: 0.3, medal: 0.52 };
  var HANG_COLOR = { champion: '#E8B238', runnerUp: '#EAE6DC', third: '#C83E37', regSeasonBest: '#C83E37', pointsLeader: '#2E6BB0', weeklyHigh: '#6E468F', lastPlace: '#3B7A52' };
  function applyHang(items, lay) {
    if (!V2 || !lay || !lay.hang) return;
    Object.keys(lay.hang).forEach(function (type) {
      var cfg = lay.hang[type], hooks = (cfg.hooks || []).slice();
      items.filter(function (it) { return it.auto === type && it.hookIdx == null && !it.handPlaced; })
        .sort(function (a, b) { return (a.year || 0) - (b.year || 0); })
        .forEach(function (it) {
          if (!hooks.length) return;
          it.hookIdx = hooks.shift(); it.autoHang = true; it.handPlaced = true; it.place = 'hang'; it.rows = 1;
          it.style = cfg.style === 'medal' ? 'medal' : 'ribbon';
          it.color = cfg.color || HANG_COLOR[type] || '#2f6fd6';
          it.plate = false; it.w = cfg.w || (it.style === 'medal' ? 7 : 5.5); it.wFixed = true;
        });
    });
  }

  // Per-manager arrangement (layout "items"): { "<item key>": { shelf, x, w | inches, rotate | lean, hook, place, rows, z, raise } }.
  // Keys are the ones the editor shows: "l<n>" for the n-th entry of the manager's list in lockers.json,
  // "a-<auto>-<year>" for an automatic award. This keeps lockers.json about WHAT a manager owns and the layout about WHERE it goes.
  function applyArrangement(items, lay) {
    if (!V2 || !lay || !lay.items) return;
    for (var hi = items.length - 1; hi >= 0; hi--) if (lay.items[items[hi].key] && lay.items[items[hi].key].hide) items.splice(hi, 1);   // folded into a pile elsewhere
    items.forEach(function (it) {
      var o = lay.items[it.key];
      if (!o) return;
      if (Array.isArray(o.pile) && o.pile.length) {
        it.pile = o.pile.map(function (c) { return { img: c.custom || c.img || '', inches: num(c.inches) || 8, rotate: c.rotate, dx: c.dx }; });
        it.img = it.pile[0].img; it.inches = null; it.wFixed = false;
      }
      if (o.free) { it.shelf = undefined; it.x = undefined; }      // drop any position pinned in lockers.json
      if (typeof o.shelf === 'number') it.shelf = o.shelf;
      if (typeof o.x === 'number') it.x = o.x;
      if (typeof o.w === 'number') { it.w = o.w; it.wFixed = true; it.inches = null; }
      else if (typeof o.inches === 'number') { it.inches = o.inches; it.wFixed = false; }
      if (o.place) it.place = normPlace(o.place);
      if (o.rows) it.rows = o.rows === 2 ? 2 : 1;
      if (typeof o.z === 'number') it.z = o.z;
      if (typeof o.raise === 'number') it.raise = Math.max(0, o.raise);
      if (o.rotate != null) it.rot = num(o.rotate);
      if (o.lean === 'left' || o.lean === 'right') { if (o.rotate == null) it.rot = o.lean === 'right' ? 10 : -10; it.hug = o.lean; }
      if (typeof o.hook === 'number') it.hookIdx = o.hook;
      it.handPlaced = (typeof it.shelf === 'number' && typeof it.x === 'number') || it.hookIdx != null;
    });
  }

  // A pile of different objects, bottom to top, slightly offset and tilted so it reads as a hand-stacked heap.
  function pileLayout(children, ars) {
    var maxIn = Math.max.apply(null, children.map(function (c) { return c.inches; }));
    var y = 0, out = [];
    children.forEach(function (c, i) {
      var cw = c.inches / maxIn, ch = cw / (ars[i] || 1);
      var dx = c.dx != null ? num(c.dx) : (i % 2 ? 3 : -3) * (i ? 1 : 0);
      var rot = c.rotate != null ? num(c.rotate) : (i ? (i % 2 ? 2.5 : -2) : 0);
      out.push({ bottom: y, cw: cw, ch: ch, dx: dx, rot: rot });
      y += ch * 0.94;
    });
    var last = out[out.length - 1], H = last.bottom + last.ch;
    return { aspect: 1 / H, maxInches: maxIn, copies: out.map(function (o) {
      return { left: (1 - o.cw) / 2 * 100 + o.dx, bottom: o.bottom / H * 100, w: o.cw * 100, h: o.ch / H * 100, rot: o.rot };
    }) };
  }

  function itemLabel(it) {
    return (it.year ? it.year + ' ' : '') + it.name + (it.count ? ' \u00d7' + it.count : '') + (it.stack > 1 ? ' (' + it.stack + ')' : '');
  }


  // ---------------------------------------------------------------------------
  // Cabinet kit (v2): boards, ledges, dividers and hooks drawn from a layout.
  // ---------------------------------------------------------------------------
  function kitSvg(L, uid) {
    // Style bible: flat cel shading, ink #1B1208 outline (3 px on the 520 px cabinet), light from the upper left.
    var X = function (p) { return p * 5.2; }, Y = function (p) { return p * 11.2; };
    var INK = '#1B1208', WOOD = '#7A5E48', WOOD_SH = '#574131', WALL_SH = '#6B737B', CREAM = '#F7F1E3';
    var G = shelfGeom(L), o = '<svg class="gntc-kit" viewBox="0 0 520 1120" preserveAspectRatio="none" aria-hidden="true">';
    var board = function (x1, y, w, h) {
      return '<rect x="' + x1.toFixed(1) + '" y="' + (y + h + 1.5).toFixed(1) + '" width="' + w.toFixed(1) + '" height="11" fill="' + WALL_SH + '"/>' +   // hard cast shadow
        '<rect x="' + x1.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + h.toFixed(1) + '" fill="' + WOOD + '" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/>' +
        '<rect x="' + (x1 + 1.5).toFixed(1) + '" y="' + (y + h * 0.58).toFixed(1) + '" width="' + (w - 3).toFixed(1) + '" height="' + (h * 0.42 - 1.5).toFixed(1) + '" fill="' + WOOD_SH + '"/>' +
        '<rect x="' + (x1 + 5).toFixed(1) + '" y="' + (y + 2.5).toFixed(1) + '" width="' + Math.min(60, w * 0.25).toFixed(1) + '" height="2.5" rx="1.25" fill="' + CREAM + '" opacity=".85"/>';
    };
    L.shelves.forEach(function (sh, si) {
      if (sh.base >= 95.5) return;                       // the floor is part of the frame art
      var x1 = sh.left != null && sh.left > 6.6 ? Math.max(32, X(sh.left) - 6) : 32;
      var x2 = sh.right != null ? Math.min(488, X(sh.right) + 6) : 488;
      var y = Y(sh.base), h = Math.max(9, Y(G.lipOf(si)) - y);
      o += board(x1, y, x2 - x1, h);
    });
    (L.dividers || []).forEach(function (d) {
      var x = X(d.x) - 5, y = Y(d.top), h = Y(d.bottom) - y;
      o += '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="10" height="' + h.toFixed(1) + '" fill="' + WOOD + '" stroke="' + INK + '" stroke-width="3"/>' +
        '<rect x="' + (x + 6).toFixed(1) + '" y="' + (y + 1.5).toFixed(1) + '" width="2.5" height="' + (h - 3).toFixed(1) + '" fill="' + WOOD_SH + '"/>' +
        '<rect x="' + (x + 2.5).toFixed(1) + '" y="' + (y + 4).toFixed(1) + '" width="2" height="' + Math.min(40, h * 0.3).toFixed(1) + '" rx="1" fill="' + CREAM + '" opacity=".85"/>';
    });
    (L.hooks || []).forEach(function (hk) {
      var cx = X(hk.x), cy = Y(hk.y);
      var hook = 'M' + cx.toFixed(1) + ' ' + (cy + 5).toFixed(1) + 'v7q0 9 8 9t8-8';
      o += '<rect x="' + (cx - 7).toFixed(1) + '" y="' + (cy - 8).toFixed(1) + '" width="14" height="17" rx="4" fill="#2B2E30" stroke="' + INK + '" stroke-width="3"/>' +
        '<circle cx="' + cx.toFixed(1) + '" cy="' + (cy - 1).toFixed(1) + '" r="2" fill="' + CREAM + '"/>' +
        '<path d="' + hook + '" fill="none" stroke="' + INK + '" stroke-width="8" stroke-linecap="round"/>' +
        '<path d="' + hook + '" fill="none" stroke="#2B2E30" stroke-width="3.4" stroke-linecap="round"/>' +
        '<path d="M' + (cx - 0.8).toFixed(1) + ' ' + (cy + 8).toFixed(1) + 'v5" stroke="' + WALL_SH + '" stroke-width="1.6" stroke-linecap="round"/>' +
        '<rect x="' + (cx + 7).toFixed(1) + '" y="' + (cy + 22).toFixed(1) + '" width="14" height="4" fill="' + WALL_SH + '" opacity="0"/>';
    });
    return o + '</svg>';
  }

  // Engine-drawn hanging awards (a colored ribbon, or a medal on a V ribbon) with the year in the medallion.
  function hangSvg(it, uid) {
    // Style bible: flat base + one hard shadow plane + one cream highlight, ink outline.
    var SHADE = { '#2E6BB0': '#214E83', '#C83E37': '#9B2E29', '#3B7A52': '#2B5A3C', '#6E468F': '#52346B', '#EAE6DC': '#B9B4A6', '#E8B238': '#B8821B' };
    var col = String(it.color || '#2E6BB0').toUpperCase();
    var sh = SHADE[col] || '#000';
    var shOp = SHADE[col] ? 1 : 0.25;
    var label = it.year ? String(it.year) : it.count ? '\u00d7' + it.count : '';
    var fs = label.length > 3 ? 12 : 16;
    var INK = '#1B1208', CREAM = '#F7F1E3';
    var medal = function (cy) {
      return '<circle cx="30" cy="' + cy + '" r="24" fill="#E8B238" stroke="' + INK + '" stroke-width="6"/>' +
        '<path d="M30 ' + (cy - 24) + 'A24 24 0 0 1 30 ' + (cy + 24) + 'A17 17 0 0 0 30 ' + (cy - 24) + 'Z" fill="#B8821B" opacity=".0"/>' +
        '<path d="M47 ' + (cy + 12) + 'A24 24 0 0 1 14 ' + (cy + 17) + 'A21 21 0 0 0 44 ' + (cy + 4) + 'Z" fill="#B8821B"/>' +
        '<circle cx="30" cy="' + cy + '" r="16" fill="none" stroke="#B8821B" stroke-width="3"/>' +
        '<rect x="15" y="' + (cy - 15) + '" width="11" height="4" rx="2" transform="rotate(-35 20 ' + (cy - 13) + ')" fill="' + CREAM + '"/>' +
        '<text x="30" y="' + (cy + 6) + '" text-anchor="middle" font-family="Oswald,sans-serif" font-weight="700" font-size="' + fs + '" fill="' + INK + '">' + esc(label) + '</text>';
    };
    if (it.style === 'medal') {                           // viewBox 60 x 118: V ribbon, round medal
      return '<svg class="gntc-svg" viewBox="0 0 60 118" preserveAspectRatio="xMidYMin meet" aria-hidden="true">' +
        '<path d="M12 3 L30 56 L48 3 Z" fill="' + col + '" stroke="' + INK + '" stroke-width="6" stroke-linejoin="round"/>' +
        '<path d="M30 56 L48 3 L38 3 L30 28 Z" fill="' + sh + '" opacity="' + shOp + '"/>' +
        '<path d="M16 6 L21 6 L28 26" fill="none" stroke="' + CREAM + '" stroke-width="2.5" stroke-linecap="round"/>' +
        medal(84) + '</svg>';
    }
    return '<svg class="gntc-svg" viewBox="0 0 60 200" preserveAspectRatio="xMidYMin meet" aria-hidden="true">' +   // ribbon with a notched end
      '<path d="M15 3 H45 V132 L30 119 L15 132 Z" fill="' + col + '" stroke="' + INK + '" stroke-width="6" stroke-linejoin="round"/>' +
      '<path d="M32 3 H45 V132 L30 119 L32 116 Z" fill="' + sh + '" opacity="' + shOp + '"/>' +
      '<path d="M21 9 V104" stroke="' + CREAM + '" stroke-width="3" stroke-linecap="round" opacity=".9"/>' +
      medal(162) + '</svg>';
  }

  function stageHtml(model, opts) {
    var art = lockerArt(model.slug);
    if (art) {
      var who = managerBySlug(model.slug);
      var live = liveHtml(model.slug, art, opts.mini);
      return '<div class="gntc-stage gntc-static' + (opts.mini ? ' gntc-mini' : '') + (live.anim ? ' gntc-has-anim' : '') + '" style="aspect-ratio:' + (opts.mini ? MINI_ASPECT : art[0] / art[1]) + '">' +
        '<img class="gntc-lockerimg" src="img/trophy-case/lockers/' + esc(model.slug) + '.webp" width="' + art[0] + '" height="' + art[1] + '" alt="' + esc((who ? who.name + '\u2019s ' : '') + 'trophy case') + '" draggable="false" decoding="async">' +
        taylorBeltHtml(model.slug, art, opts.mini) + (opts.mini ? '' : plateLayerHtml(model, art)) + live.html + '</div>';
    }
    var L = model.layout, m = managerBySlug(model.slug);
    var hasAnim = model.items.some(function (it) { return it.anim; });
    var html = '<div class="gntc-stage' + (opts.mini ? ' gntc-mini' : '') + (hasAnim ? ' gntc-has-anim' : '') + '" style="aspect-ratio:' + L.aspect + '">' +
      '<img class="gntc-bg" src="' + esc(model.cabinet.src) + '" alt="" draggable="false">' + (L.kit ? kitSvg(L, ++uidSeq) : '');
    if (L.namePlate && m) {
      var np = L.namePlate;
      html += '<div class="gntc-name" aria-hidden="true" style="left:' + np.left + '%;top:' + np.top + '%;width:' + np.width + '%;height:' + np.height + '%' + (np.color ? ';color:' + np.color : '') + '">' + esc(m.name) + '</div>';
    }
    // Back row first, then each shelf top to bottom, left to right: keyboard order.
    var rank = { back: 0, front: 1, hang: 2 };
    model.items.slice().sort(function (a, b) {
      return a.shelf - b.shelf || rank[a.place] - rank[b.place] || a.x - b.x;
    }).forEach(function (it) {
      var img = model.images[it.key];
      var style = 'left:' + it.x.toFixed(2) + '%;width:' + it.w.toFixed(2) + '%;' +
        (it.place === 'hang' ? 'top:' + it.top.toFixed(2) + '%;' : 'bottom:' + it.bottom.toFixed(2) + '%;') +
        'height:' + it.h.toFixed(2) + '%;z-index:' + it.z + (it.rot ? ';--rot:' + it.rot + 'deg' : '');
      var tag = opts.mini || opts.edit ? 'div' : 'button';
      var cls = 'gntc-item' + (it.place !== 'front' ? ' gntc-' + it.place : '') + (opts.edit ? ' gntc-ed' : '');
      html += '<' + tag + ' class="' + cls + '" data-key="' + esc(it.key) + '" style="' + style + '"' +
        (opts.mini ? ' aria-hidden="true"' : opts.edit ? ' tabindex="0" role="button" aria-label="' + esc(itemLabel(it)) + '"' : ' type="button" aria-label="' + esc(itemLabel(it)) + '"') + '>';
      if (it.jersey) {
        html += jerseySvg(it.jersey, ++uidSeq);
      } else if (it.style) {
        html += hangSvg(it, ++uidSeq);
      } else if (it.pileLayout) {
        it.pileLayout.copies.forEach(function (c, j) {
          var ci = model.images[it.key + '#' + j];
          html += '<img class="gntc-copy" src="' + esc(ci ? ci.src : '') + '" alt="" draggable="false" loading="lazy" decoding="async" style="left:' +
            c.left.toFixed(2) + '%;bottom:' + c.bottom.toFixed(2) + '%;width:' + c.w.toFixed(2) + '%;height:' + c.h.toFixed(2) + '%' +
            (c.rot ? ';transform:rotate(' + c.rot + 'deg);transform-origin:50% 100%' : '') + '">';
        });
      } else if (it.anim) {
        var A = ANIMS[it.anim];
        if (it.anim !== 'custom' || !img.real) html += '<img src="' + esc(img.src) + '" alt="" draggable="false" decoding="async">';
        // The art's own screen rectangle when given; the stand-in's otherwise.
        var sc = Object.assign({}, A.screen, img.real && it.screen ? it.screen : {});
        if (it.anim !== 'custom' || img.real) {
          html += '<div class="gntc-anim ga-' + it.anim + '" aria-hidden="true" style="left:' + sc.left + '%;top:' + sc.top + '%;width:' + sc.width + '%;height:' + sc.height + '%">' + animInner(it) + '</div>';
        }
      } else if (it.stackLayout) {
        it.stackLayout.copies.forEach(function (c) {
          html += '<img class="gntc-copy" src="' + esc(img.src) + '" alt="" draggable="false" loading="lazy" decoding="async" style="left:' +
            c.left.toFixed(2) + '%;bottom:' + c.bottom.toFixed(2) + '%;width:' + c.w.toFixed(2) + '%;height:' + c.h.toFixed(2) + '%">';
        });
      } else {
        html += '<img src="' + esc(img.src) + '" alt="" draggable="false" loading="lazy" decoding="async">';
      }
      if (it.plate && it.year) {
        var p = L.plates[it.awardId] || L.plates['default'];
        html += '<span class="gntc-plate" style="' + (p.color ? 'color:' + p.color + ';text-shadow:0 1px 1px rgba(0,0,0,.7);' : '') + 'left:' + p.left + '%;width:' + p.width + '%;bottom:' + p.bottom + '%;height:' + p.height +
          '%;font-size:' + (it.w * 0.15).toFixed(2) + 'cqw">' + it.year + '</span>';
      }
      if (it.overlay) {
        it.overlay.forEach(function (o) {
          html += '<span class="gntc-print" style="left:' + num(o.left) + '%;top:' + num(o.top) + '%;width:' + (num(o.width) || 60) + '%;height:' + (num(o.height) || 20) + '%;font-size:' +
            (it.w * (num(o.size) || 12) / 100).toFixed(2) + 'cqw;color:' + esc(o.color || '#1b1208') + (o.rot ? ';transform:rotate(' + num(o.rot) + 'deg)' : '') + '">' + esc(o.text || '') + '</span>';
        });
      }
      if (it.count) {
        html += '<span class="gntc-count" style="font-size:' + (it.w * 0.17).toFixed(2) + 'cqw">\u00d7' + it.count + '</span>';
      }
      html += '</' + tag + '>';
    });
    if (!opts.mini && !opts.edit) html += '<div class="gntc-card" role="tooltip" id="gntc-card" hidden></div>';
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
      var meta = (it.meta || []).slice();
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
  // ?edit=1 loads the layout editor on demand; visitors never download it.
  var EDIT_MODE = /[?&]edit=1(&|$)/.test(location.search || '');

  // Each manager's finished locker artwork (img/trophy-case/lockers/<slug>.webp, [width, height]).
  // It replaces the built cabinet in the Trophy Room and the pop-up. The built, interactive cabinet is
  // still there: add ?built=1 (also used by ?edit=1, ?v2=1 and ?cabinet=classic).
  var LOCKER_ART = {
    cody: [1560, 3367],
    galt: [1560, 3367],
    hudson: [1560, 3367],
    ian: [1560, 3367],
    potter: [1560, 3367],
    shain: [1560, 3367],
    taylor: [1560, 3367],
    trey: [1560, 3373],
    twood: [1560, 3367],
    waivers: [1560, 3373]
  };
  var USE_LOCKER_ART = !EDIT_MODE && !V2 && !CLASSIC && !/[?&]built=1(&|$)/.test(location.search || '');
  var MINI_ASPECT = 518 / 1118;
  function lockerArt(slug) { return USE_LOCKER_ART && LOCKER_ART[slug] ? LOCKER_ART[slug] : null; }

  // Where the Taylor #1 belt hangs in each Taylor's finished picture: [left, top, width] in pixels of the 518 px
  // wide base picture. The file (hooks and wall shadow included) is made by tools/hang_taylor_belt.py.
  var TAYLOR_BELT = { img: 'img/trophy-case/live/taylor-1-belt.webp', size: [526, 315], at: { twood: [284.4, 429.8, 192.3], taylor: [119, 886, 140] } };
  function taylorBeltHtml(slug, art, mini) {
    var at = TAYLOR_BELT.at[slug], belt = at && taylorBeltHolder();
    if (!belt || belt.slug !== slug) return '';
    var W = PLATE_BASE_W, H = W * art[1] / art[0];
    return '<img class="gntc-belt" src="' + TAYLOR_BELT.img + '" width="' + TAYLOR_BELT.size[0] + '" height="' + TAYLOR_BELT.size[1] + '" alt="' + esc(mini ? '' : belt.name + '. ' + belt.story) +
      '" draggable="false" decoding="async" style="left:' + (at[0] / W * 100).toFixed(3) + '%;top:' + (at[1] / H * 100).toFixed(3) + '%;width:' + (at[2] / W * 100).toFixed(3) + '%">';
  }

  // Years on the name plates of the finished pictures. data/plates.json says where each plate is (base pixels of
  // the 518 px wide picture) and which award it belongs to; the seasons come from the same data as the built
  // cabinet. Each award's seasons, oldest first, go on its plates in reading order. A plate with no season stays blank.
  var PLATE_BASE_W = 518;
  var PLATE_HIT_UP = { champion: 79, regSeasonBest: 53, runnerUp: 63, pointsLeader: 55, lastPlace: 66, third: 56, weeklyHigh: 56 };   // trophy (or ribbon) height above its plate, base px
  // What is written on a plate or medal: the season, or for the gold weekly-high medal the number of weekly highs.
  function plateVal(it) { return it.year || (it.auto === 'weeklyHigh' ? it.count : null) || null; }
  function plateSeasons(model) {
    var by = {};
    model.items.forEach(function (it) {
      if (it.auto && plateVal(it) && PLATE_HIT_UP[it.auto]) (by[it.auto] = by[it.auto] || []).push(it);
    });
    Object.keys(by).forEach(function (k) { by[k].sort(function (a, b) { return a.year - b.year; }); });
    return by;
  }
  // Caddy suits: last place caddies for that season's champion. The champion is looked up from the league data; the
  // suit stays blank if the season has no champion yet or the data does not have this manager in last place.
  function caddyItem(slug, year) {
    var D = siteData(), c = ((D && D.champs) || []).filter(function (x) { return parseInt(x.year, 10) === year; })[0];
    if (!c || !c.first || slugForName(c.last) !== slug) return null;
    var champ = String(c.first).trim();
    return { year: year, name: 'Caddy for ' + champ, print: champ.split(/\s+/).pop(), story: 'Finished last in ' + year + ' and caddied for the champion, ' + champ + '.' };
  }
  function plateList(model) {
    var data = (model.files && model.files.platesData && model.files.platesData[model.slug]) || [];
    var by = plateSeasons(model), used = {};
    return data.map(function (pl) {
      if (pl.t === 'caddy') return { t: pl.t, b: pl.b, y: pl.y, h: pl.h, item: caddyItem(model.slug, pl.year) };
      var n = used[pl.t] = (used[pl.t] || 0);
      used[pl.t]++;
      return { t: pl.t, b: pl.b, r: pl.r, item: (by[pl.t] || [])[n] || null };
    });
  }
  function plateLayerHtml(model, art) {
    var plates = plateList(model);
    if (!plates.some(function (p) { return p.item; })) return '';
    var W = PLATE_BASE_W, H = W * art[1] / art[0];
    var pct = function (v, of) { return (v / of * 100).toFixed(3) + '%'; };
    var years = '', hits = '';
    plates.forEach(function (p, i) {
      if (!p.item) return;
      if (p.t === 'caddy') {
        var print = function (box, text) {
          var size = Math.min(box[3] * 0.86, box[2] / (0.53 * Math.max(text.length, 4))) / W * 100;
          years += '<span class="gntc-yr gntc-caddy" aria-hidden="true" style="left:' + pct(box[0], W) + ';top:' + pct(box[1], H) + ';width:' + pct(box[2], W) + ';height:' + pct(box[3], H) +
            ';font-size:' + size.toFixed(3) + 'cqw">' + esc(text) + '</span>';
        };
        print(p.b, p.item.print.toUpperCase());
        print(p.y, String(p.item.year));
        hits += '<button type="button" class="gntc-hit" data-plate="' + i + '" aria-label="' + esc(p.item.year + ' ' + p.item.name) + '" style="left:' + pct(p.h[0], W) + ';top:' + pct(p.h[1], H) +
          ';width:' + pct(p.h[2], W) + ';height:' + pct(p.h[3], H) + '"></button>';
        return;
      }
      var b = p.b, val = plateVal(p.item), label = val + ' ' + (p.item.name || AUTO_LABEL[p.t]);
      var fs = Math.min(b[3] * 0.8, b[2] / (0.65 * Math.max(String(val).length, 2))) / W * 100;
      years += '<span class="gntc-yr" aria-hidden="true" style="left:' + pct(b[0], W) + ';top:' + pct(b[1], H) + ';width:' + pct(b[2], W) + ';height:' + pct(b[3], H) +
        ';font-size:' + fs.toFixed(3) + 'cqw' + (p.r ? ';transform:rotate(' + p.r + 'deg)' : '') + '">' + val + '</span>';
      var pad = Math.max(5, b[2] * 0.3), up = PLATE_HIT_UP[p.t];
      hits += '<button type="button" class="gntc-hit" data-plate="' + i + '" aria-label="' + esc(label) + '" style="left:' + pct(b[0] - pad, W) + ';top:' + pct(b[1] - up, H) +
        ';width:' + pct(b[2] + pad * 2, W) + ';height:' + pct(up + b[3] + 10, H) + '"></button>';
    });
    return '<div class="gntc-platelayer">' + years + hits + '</div>';
  }
  // Hover, focus or tap a trophy for a card with its season (the plates themselves are small on a phone).
  function wirePlates(stage, model) {
    var layer = stage && stage.querySelector('.gntc-platelayer');
    if (!layer) return;
    var plates = plateList(model);
    var tip = document.createElement('div');
    tip.className = 'gntc-tip';
    tip.setAttribute('role', 'status');
    stage.appendChild(tip);
    var current = null;
    function hide() { tip.classList.remove('on'); current = null; }
    function show(btn) {
      var p = plates[parseInt(btn.getAttribute('data-plate'), 10)];
      if (!p || !p.item) return;
      current = btn;
      tip.innerHTML = '<b>' + esc(String(plateVal(p.item))) + '</b> ' + esc(p.item.name || AUTO_LABEL[p.t]) + (p.item.story ? '<span>' + esc(p.item.story) + '</span>' : '');
      tip.classList.add('on');
      var sr = stage.getBoundingClientRect(), br = btn.getBoundingClientRect();
      var w = tip.offsetWidth, h = tip.offsetHeight;
      var left = Math.max(6, Math.min(sr.width - w - 6, br.left - sr.left + br.width / 2 - w / 2));
      var top = br.top - sr.top - h - 6;
      if (top < 6) top = br.bottom - sr.top + 6;
      tip.style.left = left.toFixed(1) + 'px';
      tip.style.top = top.toFixed(1) + 'px';
    }
    layer.addEventListener('mouseover', function (e) { var b = e.target.closest && e.target.closest('.gntc-hit'); if (b) show(b); });
    layer.addEventListener('mouseout', function (e) { var b = e.target.closest && e.target.closest('.gntc-hit'); if (b && !(e.relatedTarget && b.contains(e.relatedTarget)) && document.activeElement !== b) hide(); });
    layer.addEventListener('focusin', function (e) { var b = e.target.closest && e.target.closest('.gntc-hit'); if (b) show(b); });
    layer.addEventListener('focusout', hide);
    var tapAgain = false;          // a finger on the trophy whose card is already showing closes it
    layer.addEventListener('pointerdown', function (e) {
      var b = e.target.closest && e.target.closest('.gntc-hit');
      tapAgain = !!(b && e.pointerType === 'touch' && current === b && tip.classList.contains('on'));
    }, true);
    layer.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('.gntc-hit');
      if (!b) return;
      if (tapAgain) hide(); else show(b);
      tapAgain = false;
    });
    stage.addEventListener('click', function (e) { if (!(e.target.closest && e.target.closest('.gntc-hit'))) hide(); });
  }

  // Motion laid over the finished locker pictures. `base` is the picture size the boxes were measured on, and
  // each box is [left, top, width, height] in those pixels, so they stay put if a larger render of the same
  // picture is installed. `anim` names a drawing from animInner(); `squash` flattens a circle into the
  // ellipse a round object makes in the picture; `clip` is a CSS clip-path for tapered shapes.
  // `type` ('fishtank', 'doompc', 'ncaatv', 'dvdtv', 'bass', 'tubeman', 'laptop', 'trex', 'sawmill', 'train', 'robots', 'skycar', 'rotor', 'spartan', 'ironman') is a live canvas from js/trophy-live.js (tap it to open the full view with controls).
  // `hit` is the part of the box that can be tapped, if not all of it.
  var ART_LIVE = {
    trey:    { base: [517, 1118], items: [{ type: 'laptop', label: 'Laptop', box: [75, 702.7, 130, 99.3] }] },
    potter:  { base: [518, 1118], items: [{ type: 'dvdtv', label: 'Live TV cycling through five DVDs', box: [78, 891, 366, 185], hit: [78, 891, 346, 185] }] },
    taylor:  { base: [672, 1451], items: [{ type: 'trex', label: 'Wind-up T-Rex toy', box: [63, 788, 310, 134] }, { type: 'robots', label: 'Boxing robots', box: [359.6, 1253.7, 265.1, 145.5] }] },
    waivers: { base: [517, 1118], items: [{ type: 'doompc', label: 'Live 1998 PC', box: [87, 870, 200, 204] }, { type: 'ironman', label: 'Iron Man helmet', box: [328.3, 370.5, 44.2, 60.8] }] },
    twood:   { base: [518, 1118], items: [{ type: 'ncaatv', label: 'Live NCAA Football on an Xbox 360', box: [203, 916, 238, 155] }, { anim: 'lava-lamp', box: [386.1, 164, 55, 82], clip: 'polygon(34% 0,73% 0,100% 88%,92% 100%,8% 100%,0 88%)', params: { colors: ['#6b3fb0', '#f2a62a'] } }] },
    shain:   { base: [518, 1118], items: [{ type: 'tubeman', label: 'Live inflatable tube man', box: [32, 860, 240, 202], hit: [106, 860, 166, 202] }, { anim: 'lava-lamp', box: [394, 160, 49, 80], clip: 'polygon(27% 0,70% 0,100% 90%,94% 100%,6% 100%,0 90%)', params: { colors: ['#e0453a', '#ffb02e'] } }] },
    cody:    { base: [518, 1118], items: [{ type: 'bass', label: 'Live singing bass mount', box: [200, 641, 140, 73] }, { type: 'skycar', label: 'Pedal-powered sky car', box: [69, 291, 213, 106.5] }] },
    galt:    { base: [518, 1118], items: [{ type: 'sawmill', label: 'Bonsai lumberjack sawmill', box: [193, 733, 178, 70] }] },
    hudson:  { base: [518, 1118], items: [{ anim: 'neon-art', box: [267, 435, 170, 66], rot: -21 }, { type: 'rotor', label: 'Fairground Rotor ride', box: [305.4, 882.2, 162.7, 184.1] }] },
    ian:     { base: [518, 1118], items: [{ type: 'fishtank', label: 'Live fish tank', box: [157.7, 136.5, 122, 72.5] }, { type: 'train', label: 'Toy train', box: [40, 900, 439, 182], hit: [345, 992, 92, 78] }, { type: 'spartan', label: 'Spartan ledge kick', box: [130.9, 548.8, 220.7, 170.2], hit: [150.8, 548.5, 93.2, 86.3] }] }
  };
  var LIVE_TEXT = {
    fishtank: { open: 'Open the fish tank: feed the fish, make bubbles, tap the glass', hint: 'Tap the fish tank to feed the fish.' },
    doompc: { open: 'Open the 1998 PC: play the shooter on its screen', hint: 'Tap the old PC to play.' },
    laptop: { open: 'Open the laptop: watch the code type, run a build', hint: 'Tap the laptop to run a build.' },
    trex: { open: 'Open the wind-up T-Rex: make it roar, wind it up', hint: 'Tap the T-Rex to make it roar.' },
    skycar: { open: 'Open the sky car: pedal harder, turn around', hint: 'Tap the sky car to pedal it.' },
    rotor: { open: 'Open the Rotor ride: spin it up, drop the floor', hint: 'Tap the Rotor to drop the floor.' },
    spartan: { open: 'Open the Spartan: kick the messenger off the ledge', hint: 'Tap the Spartan to kick.' },
    ironman: { open: 'Open the Iron Man helmet: flare the eyes, change their color', hint: 'Tap the Iron Man helmet to light it up.' },
    sawmill: { open: 'Open the bonsai sawmill: watch the lumberjack saw, mill and stack planks', hint: 'Tap the sawmill to jump to the next stage.' },
    tubeman: { open: 'Open the tube man: blast him with a gust, change his color', hint: 'Tap the tube man to blast him with a gust.' },
    bass: { open: 'Open the singing bass: pick a tune, flap the tail', hint: 'Tap the bass to start a song.' },
    robots: { open: 'Open the boxing robots: throw a jab, land the knockout', hint: 'Tap the robots to box.' },
    train: { open: 'Open the toy train: send it off, blow the whistle', hint: 'Tap the train to drive it.' },
    dvdtv: { open: 'Open the TV: switch between the five DVDs on the player', hint: 'Tap the TV or the DVD stack to switch movies.' },
    ncaatv: { open: 'Open the TV: watch NCAA Football on the Xbox 360', hint: 'Tap the TV to snap the ball.' }
  };
  function liveHints(slug) {
    return ((ART_LIVE[slug] && ART_LIVE[slug].items) || []).filter(function (it) { return it.type; }).map(function (it) { return LIVE_TEXT[it.type].hint; });
  }

  function liveHtml(slug, art, mini) {
    var L = ART_LIVE[slug], out = { html: '', anim: false };
    if (!L) return out;
    var bw = L.base[0], bh = L.base[1], pct = function (v, of) { return (v / of * 100).toFixed(3) + '%'; };
    var inner = '';
    L.items.forEach(function (it) {
      var b = it.box, pos = 'left:' + pct(b[0], bw) + ';top:' + pct(b[1], bh) + ';width:' + pct(b[2], bw) + ';height:' + pct(b[3], bh);
      if (it.type) {
        var t = it.hit, hit = t ? ' style="inset:auto;left:' + pct(t[0] - b[0], b[2]) + ';top:' + pct(t[1] - b[1], b[3]) + ';width:' + pct(t[2], b[2]) + ';height:' + pct(t[3], b[3]) + '"' : '';
        inner += '<div class="gntc-live-tank" data-live="' + it.type + '" style="' + pos + '"><canvas aria-hidden="true"></canvas>' +
          (mini ? '' : '<button type="button" class="gntc-tank-hit"' + hit + ' aria-label="' + esc(LIVE_TEXT[it.type].open) + '"></button>') + '</div>';
        return;
      }
      out.anim = true;
      var st = pos;
      if (it.radius) st += ';border-radius:' + it.radius;
      if (it.clip) st += ';clip-path:' + it.clip;
      var tf = (it.rot ? 'rotate(' + it.rot + 'deg) ' : '') + (it.squash ? 'scaleY(' + it.squash + ')' : '');
      if (tf) st += ';transform:' + tf.trim();
      inner += '<div class="gntc-anim ga-' + it.anim + '" aria-hidden="true" style="' + st + '">' + animInner({ anim: it.anim, params: it.params || {} }) + '</div>';
    });
    // The room cards letterbox a wider picture (Taylor's); the layer follows the picture, not the card.
    var a = art[0] / art[1], layer = 'left:0;top:0;width:100%;height:100%';
    if (mini && a > MINI_ASPECT) {
      var h = MINI_ASPECT / a * 100;
      layer = 'left:0;top:' + ((100 - h) / 2).toFixed(3) + '%;width:100%;height:' + h.toFixed(3) + '%';
    }
    out.html = '<div class="gntc-livelayer" style="' + layer + '">' + inner + '</div>';
    return out;
  }

  // ---- live canvases (the fish tank) ----
  var liveScript = null, roomTanks = [], openTanks = [];
  function loadLive() {
    if (window.GNLive && window.GNLive.createFishTank) return Promise.resolve();
    if (!liveScript) liveScript = new Promise(function (resolve, reject) {
      var sc = document.createElement('script');
      sc.src = 'js/trophy-live.js';
      sc.onload = resolve;
      sc.onerror = function () { liveScript = null; reject(new Error('js/trophy-live.js did not load')); };
      document.head.appendChild(sc);
    });
    return liveScript;
  }
  var reduceMotion = function () { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); };

  // Finds the tanks inside `root`, draws them, and keeps them running only while they are on screen.
  // `list` collects them so the caller can destroy them; `mini` tanks pause while a pop-up covers the room.
  function mountLive(root, list, mini) {
    var holders = root.querySelectorAll('.gntc-live-tank');
    if (!holders.length) return;
    loadLive().then(function () {
      holders.forEach(function (h) {
        if (!document.body.contains(h) || h._tank) return;
        var cv = h.querySelector('canvas');
        var kind = window.GNLive.kinds[h.getAttribute('data-live')];
        if (!kind) return;
        h._kind = kind;
        var tank = kind.create(cv, { crop: kind.crop, scale: liveScale(h, kind), transparent: true });
        h._tank = tank;
        list.push({ holder: h, tank: tank });
        var visible = true;
        var sync = function () {
          var html = document.documentElement;
          var go = visible && !document.hidden && !reduceMotion() && !(mini && html.classList.contains('gntc-modal-open')) && !h._expanded;
          if (go) tank.start(); else tank.stop();
        };
        h._sync = sync;
        if ('IntersectionObserver' in window) {
          var io = new IntersectionObserver(function (es) { visible = es[es.length - 1].isIntersecting; sync(); }, { threshold: 0.05 });
          io.observe(h);
          h._io = io;
        }
        document.addEventListener('visibilitychange', sync);
        h._vis = sync;
        // the room pauses while a pop-up is open and resumes when it closes
        if (mini) { h._poll = setInterval(sync, 700); }
        sync();
        if (!tank.isRunning()) tank.renderOnce();     // a still picture when it may not move (reduced motion)
        var hit = h.querySelector('.gntc-tank-hit');
        if (hit) hit.addEventListener('click', function () { openTankView(h, tank, h._kind); });
      });
    }).catch(function (err) { console.warn('Trophy case: the fish tank did not load', err); });
  }
  function liveScale(holder, kind) {
    var cssW = holder.getBoundingClientRect().width || 160;
    return Math.max(0.25, Math.min(1, cssW * Math.min(2, window.devicePixelRatio || 1) / kind.crop.w));
  }
  function destroyLive(list) {
    list.splice(0).forEach(function (e) {
      var h = e.holder;
      if (h._io) h._io.disconnect();
      if (h._vis) document.removeEventListener('visibilitychange', h._vis);
      if (h._poll) clearInterval(h._poll);
      e.tank.destroy();
      h._tank = null;
    });
  }

  // The full view of a live widget: big canvas plus its buttons (fish tank: feed, bubbles...; PC: fire, weapon...).
  function openTankView(holder, tank, kind) {
    if (!openState || openState.tankView) return;
    var cabinetCv = holder.querySelector('canvas');
    var view = document.createElement('div');
    view.className = 'gntc-tankview';
    view.innerHTML =
      '<div class="gntc-tankbox" role="dialog" aria-modal="true" aria-label="' + esc(kind.title) + '">' +
        '<canvas width="' + kind.full.w + '" height="' + kind.full.h + '" aria-label="' + esc(kind.canvasLabel) + '"></canvas>' +
        '<div class="gntc-tankbar">' +
          kind.buttons.map(function (b) { return '<button type="button" class="gntc-tb ' + b[2] + '" data-a="' + b[0] + '">' + esc(b[1]) + '</button>'; }).join('') +
          '<button type="button" class="gntc-tb" data-a="back">Back to locker</button>' +
          '<span class="gntc-tankstat" aria-live="polite"></span>' +
        '</div>' +
        '<p class="gntc-tankhint">' + esc(kind.hint) + '</p>' +
      '</div>';
    openState.overlay.appendChild(view);
    openState.tankView = view;
    // everything behind the view is out of reach while it is open
    var dlg = openState.overlay.querySelector('[role="dialog"]');
    if (dlg) { dlg.setAttribute('inert', ''); dlg.setAttribute('aria-hidden', 'true'); }
    holder._expanded = true;
    tank.stop();
    var big = view.querySelector('canvas');
    tank.attach(big, kind.full, 1, false);
    var stat = view.querySelector('.gntc-tankstat');
    var showCounts = function (c) {
      stat.textContent = kind.status(c);
      var text = tank.labels ? tank.labels() : {};      // buttons whose text follows the state, however it changed
      Object.keys(text).forEach(function (a) { view.querySelector('[data-a="' + a + '"]').textContent = text[a]; });
    };
    tank.setOnChange(showCounts);
    showCounts(tank.counts());
    tank.enableKeys(true);
    if (reduceMotion()) tank.renderOnce(); else tank.start();
    big.addEventListener('click', function (e) { tank.dropAt(e.clientX, e.clientY); });
    var closeView = function () {
      if (openState && openState.tankView === view) openState.tankView = null;
      tank.stop();
      tank.enableKeys(false);
      tank.setOnChange(null);
      tank.attach(cabinetCv, kind.crop, liveScale(holder, kind), true);
      holder._expanded = false;
      tank.renderOnce();
      view.remove();
      if (dlg) { dlg.removeAttribute('inert'); dlg.removeAttribute('aria-hidden'); }
      if (holder._sync) holder._sync();
      var hit = holder.querySelector('.gntc-tank-hit');
      if (hit) hit.focus();
    };
    view._close = closeView;
    view.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-a]');
      if (!b) { if (e.target === view) closeView(); return; }
      var a = b.getAttribute('data-a');
      if (a === 'back') { closeView(); return; }
      var r = tank.act(a) || {};
      if (r.label) b.textContent = r.label;
      if (r.cls !== undefined) b.className = 'gntc-tb ' + r.cls;
      if (r.pressed !== undefined) b.setAttribute('aria-pressed', r.pressed);
      if (!tank.isRunning()) tank.renderOnce();
    });
    view.querySelector('[data-a]').focus();
  }
  var editorLoading = null;
  function loadEditor() {
    if (window.GNTrophyEditor) return Promise.resolve();
    if (!editorLoading) editorLoading = new Promise(function (resolve, reject) {
      var sc = document.createElement('script');
      sc.src = 'js/trophy-editor.js';
      sc.onload = resolve;
      sc.onerror = function () { reject(new Error('js/trophy-editor.js did not load')); };
      document.head.appendChild(sc);
    });
    return editorLoading;
  }
  var FOCUSABLE = 'a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])';

  function open(slugOrName) {
    injectCss();
    // ?edit=1 swaps the pop-up for the layout editor (js/trophy-editor.js).
    if (EDIT_MODE && window.GNTrophyEditor) { window.GNTrophyEditor.open(slugOrName); return; }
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
        '<p class="m-0 px-4 pb-4 text-center text-xs text-[var(--text-muted)]">' + (lockerArt(m.slug) ? 'Esc or Exit closes.' : 'Hover or tap an item for its story. Esc or Exit closes.') + '</p>' +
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
        if (openState && openState.tankView) { openState.tankView._close(); return; }
        close();
        return;
      }
      if (e.key !== 'Tab') return;
      var scope = (openState && openState.tankView) || dialog;
      var f = Array.prototype.filter.call(scope.querySelectorAll(FOCUSABLE), function (el) {
        return el.offsetParent !== null || el === document.activeElement;
      });
      if (!f.length) { e.preventDefault(); return; }
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || !scope.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !scope.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
    }
    document.addEventListener('keydown', onKey, true);

    openState = { overlay: overlay, onKey: onKey, prevFocus: prevFocus, prev: prev };
    exitBtn.focus();
    document.documentElement.classList.add('gntc-modal-open');

    var token = openState;
    prepare(m.slug).then(function (model) {
      if (openState !== token) return;
      var bodyEl = overlay.querySelector('.gntc-body');
      var c = summary(model);
      overlay.querySelector('.gntc-sub').textContent = 'Trophy Case \u00b7 ' + countsLine(c);
      // As wide as the dialog, but never taller than the screen.
      bodyEl.innerHTML = '<div class="mx-auto" style="width:min(100%,calc((100dvh - 13rem) * ' + model.layout.aspect + '));min-width:min(100%,280px)">' +
        stageHtml(model, { mini: false }) + '</div>';
      if (lockerArt(model.slug)) {
        // The picture is the whole story here; only the tap hints for the live widgets go under it.
        wirePlates(bodyEl.querySelector('.gntc-stage'), model);
        var hints = liveHints(model.slug);
        if (bodyEl.querySelector('.gntc-platelayer')) hints.unshift('Tap a trophy to see its season');
        bodyEl.insertAdjacentHTML('beforeend',
          hints.map(function (t) { return '<p class="gntc-contents-h" style="margin-top:.6rem">' + esc(t) + '</p>'; }).join(''));
      } else {
        wireCard(bodyEl.querySelector('.gntc-stage'), model);
      }
      watchAnims(bodyEl);
      mountLive(bodyEl, openTanks, false);
      overlay.scrollTop = 0;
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
    unwatchAnims(s.overlay);
    destroyLive(openTanks);
    s.overlay.remove();
    document.documentElement.classList.remove('gntc-modal-open');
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
      '<div class="gntc-room grid gap-6 md:grid-cols-2' + (VARIANT ? ' lg:grid-cols-3' : '') + '">' +
      managers.map(function () { return '<div class="skeleton rounded-2xl" style="aspect-ratio:' + (VARIANT ? '1/1.9' : '4/5') + '"></div>'; }).join('') + '</div>';

    Promise.all(managers.map(function (m) { return prepare(m.slug); })).then(function (models) {
      if (token !== roomToken) return;
      var rows = models.map(function (model, i) { return { m: managers[i], model: model, c: summary(model) }; });
      rows.sort(function (a, b) {
        return (b.c.champion || 0) - (a.c.champion || 0) || (b.c.runnerUp || 0) - (a.c.runnerUp || 0) ||
          (b.c.third || 0) - (a.c.third || 0) || a.m.name.localeCompare(b.m.name);
      });
      unwatchAnims(containerEl);
      destroyLive(roomTanks);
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
      watchAnims(containerEl);
      mountLive(containerEl, roomTanks, true);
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

  // Profiles asks this before showing its Trophy Case button.
  function has(slugOrName) { return !!managerBySlug(slugOrName); }

  window.GNTrophyCase = { open: open, close: close, renderRoom: renderRoom, has: has };
  // Used by js/trophy-editor.js. Not a public API.
  window.GNTrophyCase._internals = {
    prepare: prepare, stageHtml: stageHtml, shelfGeom: shelfGeom, injectCss: injectCss, loadFiles: loadFiles,
    currentManagers: currentManagers, managerBySlug: managerBySlug, itemLabel: itemLabel, watchAnims: watchAnims,
    unwatchAnims: unwatchAnims, summary: summary, countsLine: countsLine, avatarHtml: avatarHtml, palette: palette, esc: esc,
    lockersPath: lockersPath, classic: CLASSIC, v2: V2, kitSvg: kitSvg
  };
  if (EDIT_MODE) loadEditor().catch(function (e) { console.error('Trophy editor', e); });
  try { window.dispatchEvent(new Event('gn:trophycase-ready')); } catch (e) { /* old browsers */ }
})();
