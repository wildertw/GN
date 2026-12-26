// Manager profiles for the Teams page (440 & Friends style).
//
// Everything here is worked out in the browser from the Sheet tabs that
// index.html already loads (DATA.regularSeason, DATA.playoffs, DATA.yby,
// DATA.champs). index.html's renderTeam*() functions call into
// window.GNProfiles for the hero header, the Overview tab and the Versus tab.
//
// Two things about the data shape the numbers:
// - Playoff scores in the Playoffs tab are two-week totals, so per-game
//   averages, career highs and lows, combined games and blowouts use the
//   regular season only. Playoff figures are shown separately.
// - Badges come from data/badges.json; the rules below are named by its
//   'rule' field.
(function () {
  'use strict';

  const lc = s => String(s == null ? '' : s).toLowerCase().trim();
  const num = v => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };
  const esc = s => (typeof escapeHtml === 'function' ? escapeHtml(s) : String(s));
  const fmt1 = n => (n == null || !Number.isFinite(n) ? '-' : n.toFixed(1));
  const fmt2 = n => (n == null || !Number.isFinite(n) ? '-' : n.toFixed(2));
  const pct = (w, l, t) => { const g = w + l + (t || 0); return g ? (w + 0.5 * (t || 0)) / g : 0; };
  const ROUND_LABEL = { SEMIS: 'Semifinal', CHAMP: 'Championship', THIRD: '3rd Place' };
  const ROUND_ORDER = { SEMIS: 1, THIRD: 2, CHAMP: 3 };
  // The two W-L scopes, worded the same as index.html's WL_REG / WL_ALL.
  const REG = typeof WL_REG !== 'undefined' ? WL_REG : 'Regular season';
  const ALL = typeof WL_ALL !== 'undefined' ? WL_ALL : 'Including playoffs';

  // ---------- names, slugs ----------
  function profileNames() { return Object.keys(window.memberProfiles || memberProfiles || {}); }
  function canon(name) {
    const k = lc(name);
    return profileNames().find(n => lc(n) === k) || String(name || '').trim();
  }
  function isCurrent(name) {
    return (typeof CURRENT_MEMBERS !== 'undefined' ? CURRENT_MEMBERS : []).some(m => lc(m) === lc(name));
  }
  function slugFor(name) {
    const a = typeof managerAvatar === 'function' ? managerAvatar(name) : null;
    return a || (typeof slugify === 'function' ? slugify(name) : lc(name).replace(/[^a-z0-9]+/g, '-'));
  }
  function nameForSlug(slug) {
    const s = lc(slug);
    if (!s) return null;
    return profileNames().find(n => slugFor(n) === s) ||
           profileNames().find(n => (typeof slugify === 'function' ? slugify(n) : '') === s) || null;
  }
  function initials(name) { return String(name).split(' ').map(w => (w[0] || '').toUpperCase()).join(''); }

  // Avatar picture with an initials fallback (former managers have no picture).
  function avatarHtml(name, sizeCls, textCls, style) {
    const slug = typeof managerAvatar === 'function' ? managerAvatar(name) : null;
    const ini = '<span class="gnp-ini flex h-full w-full items-center justify-center font-bold ' + (textCls || '') + '"' + (slug ? ' style="display:none"' : '') + '>' + esc(initials(name)) + '</span>';
    const img = slug
      ? '<img src="img/avatars/' + slug + '.webp" alt="" class="h-full w-full object-cover" loading="lazy" decoding="async" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'flex\'">'
      : '';
    return '<span class="relative inline-flex flex-shrink-0 overflow-hidden rounded-full ' + sizeCls + '" style="' + (style || '') + '">' + img + ini + '</span>';
  }

  // ---------- league model (cached per year range) ----------
  let _cache = {};
  let _cacheSrc = null;

  function playoffYearDone(year) {
    if (typeof playoffYearEntered === 'function') return playoffYearEntered(year);
    return DATA.playoffs.some(r => +r.year === +year);
  }

  function buildLeague(from, to) {
    if (_cacheSrc !== DATA.regularSeason || _cache._po !== DATA.playoffs) { _cache = { _po: DATA.playoffs }; _cacheSrc = DATA.regularSeason; }
    const key = from + '|' + to;
    if (_cache[key]) return _cache[key];

    const inRange = y => y >= from && y <= to;
    const L = { from, to, teams: {}, weeks: {}, standings: {}, playoffTeams: {}, champs: [] };
    const team = name => {
      const c = canon(name), k = lc(c);
      return L.teams[k] || (L.teams[k] = {
        name: c, reg: [], po: [], badges: {}, weeksAtOne: 0, weeklyHighs: 0,
        gold: [], silver: [], bronze: [], appYears: new Set(), seasonsRS: {}
      });
    };

    // Regular-season games, one row per team per week.
    DATA.regularSeason.forEach(r => {
      if (!inRange(r.year) || r.pointsFor == null || !['W', 'L', 'TIE'].includes(r.wl)) return;
      const g = {
        type: 'reg', year: r.year, week: r.week, team: canon(r.team), opp: canon(r.opponent),
        pf: r.pointsFor, pa: r.pa != null ? r.pa : null, wl: r.wl === 'TIE' ? 'T' : r.wl,
        order: r.year * 100 + r.week
      };
      if (g.pa == null && r.diff != null) g.pa = g.pf - r.diff;
      team(g.team).reg.push(g);
      const wk = r.year + '|' + r.week;
      (L.weeks[wk] || (L.weeks[wk] = { year: r.year, week: r.week, rows: [] })).rows.push(g);
    });

    // Playoff games (two-week totals).
    DATA.playoffs.forEach(r => {
      const y = +r.year;
      if (!inRange(y)) return;
      const t = team(r.team);
      t.appYears.add(y);
      (L.playoffTeams[y] || (L.playoffTeams[y] = new Set())).add(lc(t.name));
      if (r.wl !== 'W' && r.wl !== 'L') return;
      t.po.push({
        type: 'po', year: y, round: String(r.round || '').toUpperCase(), team: t.name, opp: canon(r.opponent),
        pf: num(r.score), pa: num(r.pa), wl: r.wl, champ: String(r.round || '').toUpperCase() === 'CHAMP',
        order: y * 100 + 50 + (ROUND_ORDER[String(r.round || '').toUpperCase()] || 0)
      });
    });

    // Medals from the Table of Champions.
    DATA.champs.forEach(c => {
      const y = +c.year;
      if (!inRange(y)) return;
      L.champs.push(c);
      [['first', 'gold'], ['second', 'silver'], ['third', 'bronze']].forEach(([f, medal]) => {
        if (!c[f]) return;
        const t = team(c[f]);
        t[medal].push(y);
        t.appYears.add(y);
        (L.playoffTeams[y] || (L.playoffTeams[y] = new Set())).add(lc(t.name));
      });
    });

    Object.values(L.teams).forEach(t => {
      t.reg.sort((a, b) => a.order - b.order);
      t.po.sort((a, b) => a.order - b.order);
    });

    computeWeeklyBadges(L);
    computeStandings(L);
    computeSeasonBadges(L);

    _cache[key] = L;
    return L;
  }

  function award(L, name, id, occ) {
    const t = L.teams[lc(name)];
    if (!t) return;
    (t.badges[id] || (t.badges[id] = [])).push(occ);
  }

  // Weekly badges. Ties share the badge.
  function computeWeeklyBadges(L) {
    Object.values(L.weeks).forEach(w => {
      const rows = w.rows;
      const base = g => ({ year: w.year, week: w.week, pf: g.pf, pa: g.pa, opp: g.opp });
      const pick = (list, val, dir, id) => {
        if (!list.length) return;
        const best = list.reduce((m, g) => (dir > 0 ? Math.max(m, val(g)) : Math.min(m, val(g))), dir > 0 ? -Infinity : Infinity);
        list.filter(g => Math.abs(val(g) - best) < 1e-9).forEach(g => award(L, g.team, id, Object.assign(base(g), { value: val(g) })));
      };
      const wins = rows.filter(g => g.wl === 'W');
      const losses = rows.filter(g => g.wl === 'L');
      pick(rows, g => g.pf, 1, 'weeklyHigh');
      pick(rows, g => g.pf, -1, 'weeklyLow');
      pick(losses, g => g.pf, 1, 'highestInLoss');
      pick(wins, g => g.pf, -1, 'lowestInWin');
      pick(wins.filter(g => g.pa != null), g => g.pf - g.pa, -1, 'narrowestWin');
      pick(wins.filter(g => g.pa != null), g => g.pf - g.pa, 1, 'biggestMargin');
      pick(rows.filter(g => g.pa != null), g => g.pa, 1, 'mostAgainst');
    });
    Object.values(L.teams).forEach(t => { t.weeklyHighs = (t.badges.weeklyHigh || []).length; });
  }

  // Standings after every week of each season: wins (a tie counts half), then
  // points for. Counts how many weeks each manager sat in first place.
  function computeStandings(L) {
    const byYear = {};
    Object.values(L.weeks).forEach(w => { (byYear[w.year] || (byYear[w.year] = [])).push(w); });
    Object.keys(byYear).forEach(y => {
      const table = {};
      byYear[y].sort((a, b) => a.week - b.week).forEach(w => {
        w.rows.forEach(g => {
          const k = lc(g.team);
          const s = table[k] || (table[k] = { w: 0, pf: 0 });
          s.w += g.wl === 'W' ? 1 : g.wl === 'T' ? 0.5 : 0;
          s.pf += g.pf;
        });
        const ranked = Object.entries(table).sort((a, b) => b[1].w - a[1].w || b[1].pf - a[1].pf);
        if (ranked.length && L.teams[ranked[0][0]]) L.teams[ranked[0][0]].weeksAtOne++;
      });
    });
  }

  function computeSeasonBadges(L) {
    Object.values(L.teams).forEach(t => {
      const bySeason = {};
      t.reg.forEach(g => { (bySeason[g.year] || (bySeason[g.year] = [])).push(g); });
      Object.keys(bySeason).forEach(y => {
        const games = bySeason[y];
        let run = 0, best = 0;
        games.forEach(g => { run = g.wl === 'W' ? run + 1 : 0; best = Math.max(best, run); });
        t.seasonsRS[y] = {
          games, bestStreak: best,
          w: games.filter(g => g.wl === 'W').length,
          l: games.filter(g => g.wl === 'L').length,
          t: games.filter(g => g.wl === 'T').length,
          pf: games.reduce((s, g) => s + g.pf, 0),
          pa: games.reduce((s, g) => s + (g.pa || 0), 0)
        };
      });
    });
  }

  // Season-scope rules need the badge definition (streak length, start).
  function seasonBadgeOccurrences(L, t, def) {
    const out = [];
    Object.keys(t.seasonsRS).sort().forEach(y => {
      const s = t.seasonsRS[y];
      if (def.rule === 'winStreak') {
        if (s.bestStreak >= (def.min || 5)) out.push({ year: +y, value: s.bestStreak, note: s.bestStreak + ' straight wins' });
      } else if (def.rule === 'comeback') {
        const n = def.start || 3;
        const first = s.games.slice(0, n);
        const made = L.playoffTeams[y] && L.playoffTeams[y].has(lc(t.name));
        if (first.length === n && first.every(g => g.wl === 'L') && made && playoffYearDone(y)) {
          out.push({ year: +y, note: 'Started 0–' + n + ', finished ' + s.w + '–' + s.l + ' in the regular season and made the playoffs' });
        }
      }
    });
    return out;
  }

  // ---------- per-manager stats ----------
  function stats(name, from, to) {
    const L = buildLeague(from, to);
    const t = L.teams[lc(name)];
    if (!t) return null;
    const reg = t.reg, po = t.po;
    const all = reg.concat(po);
    const w = all.filter(g => g.wl === 'W').length;
    const l = all.filter(g => g.wl === 'L').length;
    const ties = all.filter(g => g.wl === 'T').length;
    const maxBy = (list, f) => list.reduce((m, g) => (m == null || f(g) > f(m) ? g : m), null);
    const minBy = (list, f) => list.reduce((m, g) => (m == null || f(g) < f(m) ? g : m), null);
    const regPA = reg.filter(g => g.pa != null);
    const wins = regPA.filter(g => g.wl === 'W');
    const blowout = maxBy(wins, g => g.pf - g.pa);
    const combined = maxBy(regPA, g => g.pf + g.pa);
    const poW = po.filter(g => g.wl === 'W').length, poL = po.filter(g => g.wl === 'L').length;
    const poScored = po.filter(g => g.pf != null);
    return {
      name: t.name, current: isCurrent(t.name), L, t,
      games: all.length, w, l, ties, winPct: pct(w, l, ties),
      regGames: reg.length,
      weeklyHighs: t.weeklyHighs, weeksAtOne: t.weeksAtOne,
      blowout, blowoutMargin: blowout ? blowout.pf - blowout.pa : null,
      combined, combinedTotal: combined ? combined.pf + combined.pa : null,
      avgPF: reg.length ? reg.reduce((s, g) => s + g.pf, 0) / reg.length : null,
      avgPA: regPA.length ? regPA.reduce((s, g) => s + g.pa, 0) / regPA.length : null,
      high: maxBy(reg, g => g.pf), low: minBy(reg, g => g.pf),
      totalPF: all.reduce((s, g) => s + (g.pf || 0), 0),
      gold: t.gold.slice().sort(), silver: t.silver.slice().sort(), bronze: t.bronze.slice().sort(),
      appYears: [...t.appYears].sort(),
      poW, poL, poAvg: poScored.length ? poScored.reduce((s, g) => s + g.pf, 0) / poScored.length : null,
      poHigh: maxBy(poScored, g => g.pf), poLow: minBy(poScored, g => g.pf)
    };
  }

  // Rank among current members who played in the range. 1 + the number of
  // members strictly better, so ties share a rank ("T-3").
  function rankFor(name, from, to, getter, dir) {
    if (!isCurrent(name)) return null;
    const mine = stats(name, from, to);
    if (!mine) return null;
    const v = getter(mine);
    if (v == null || !Number.isFinite(v)) return null;
    const pool = (typeof CURRENT_MEMBERS !== 'undefined' ? CURRENT_MEMBERS : [])
      .map(m => stats(m, from, to)).filter(s => s && s.games > 0)
      .map(getter).filter(x => x != null && Number.isFinite(x)).map(x => Math.round(x * 1000));
    const me = Math.round(v * 1000);
    const better = pool.filter(x => (dir === 'low' ? x < me : x > me)).length;
    const same = pool.filter(x => x === me).length;
    return { rank: better + 1, tie: same > 1, of: pool.length };
  }
  function rankLabel(r) { return r ? 'RANK ' + (r.tie ? 'T-' : '#') + r.rank : ''; }

  // ---------- small render helpers ----------
  const card = 'rounded-xl border border-[var(--border)] bg-[var(--card)]';
  const h3 = t => '<h3 class="mb-3 font-[Oswald] text-sm uppercase tracking-wider text-[var(--accent)]">' + t + '</h3>';
  function gameLine(g) {
    if (!g) return '';
    const when = g.type === 'po' ? g.year + ' ' + (ROUND_LABEL[g.round] || g.round) : g.year + ' Wk ' + g.week;
    return when + ' vs ' + esc(g.opp || '-');
  }
  function rankPill(r) {
    if (!r) return '';
    const top = r.rank <= 3;
    return '<span class="mt-2 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wider ' +
      (top ? 'bg-[var(--gold)] text-black' : 'bg-white/10 text-[var(--text-muted)]') + '" title="Among ' + r.of + ' current members">' + rankLabel(r) + '</span>';
  }
  function tile(label, value, sub, r) {
    return '<div class="flex flex-col rounded-xl border border-[var(--border)] bg-gradient-to-br from-[var(--card)] to-[var(--secondary)] p-3 sm:p-4">' +
      '<div class="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] sm:text-xs">' + label + '</div>' +
      '<div class="mt-1 font-[Oswald] text-2xl font-bold leading-tight text-white sm:text-3xl">' + value + '</div>' +
      (sub ? '<div class="mt-0.5 text-[11px] leading-snug text-[var(--text-muted)] opacity-80 sm:text-xs">' + sub + '</div>' : '') +
      '<div class="mt-auto">' + rankPill(r) + '</div></div>';
  }
  function recordText(w, l, t) { return w + '–' + l + (t ? '–' + t : ''); }

  // ---------- hero header ----------
  function renderHero(name) {
    const p = (window.memberProfiles || memberProfiles)[name];
    if (!p) return '';
    const s = stats(name, 0, 9999);
    const primary = getMemberColor(name), secondary = getMemberSecondaryColor(name);
    const txt = contrastColor(primary);
    const latest = p.seasons.reduce((a, b) => (b.year > a.year ? b : a), p.seasons[0] || {});
    const latestRS = s && latest.year ? s.t.seasonsRS[latest.year] : null;
    const titles = s ? s.gold.length : p.titles;

    let html = '<div style="background:linear-gradient(135deg,' + primary + ' 0%,' + secondary + ' 100%)">';
    html += '<div class="flex flex-wrap items-center gap-4 px-5 py-6 sm:gap-6 sm:px-8 sm:py-8">';
    html += avatarHtml(name, 'h-20 w-20 sm:h-28 sm:w-28 shadow-2xl', 'text-2xl sm:text-4xl', 'background:rgba(255,255,255,0.18);border:3px solid rgba(255,255,255,0.45);color:' + txt);
    html += '<div class="min-w-0 flex-1">';
    html += '<div class="mb-1 text-[11px] font-semibold uppercase tracking-[0.2em]" style="color:' + txt + ';opacity:0.75">' + (s && s.current ? 'Greenville Native' : 'Former Native') + '</div>';
    html += '<h2 class="mb-2 font-[Oswald] text-2xl font-bold sm:text-3xl md:text-4xl" style="color:' + txt + '">' + esc(name) + '</h2>';
    const meta = [p.seasons.length + (p.seasons.length === 1 ? ' Season' : ' Seasons')];
    if (s) meta.push(recordText(s.w, s.l, s.ties) + ' All-Time, incl. playoffs');
    if (titles > 0) meta.push(titles + ' Championship' + (titles > 1 ? 's' : ''));
    if (s && s.silver.length) meta.push(s.silver.length + ' Runner-Up');
    if (latestRS) meta.push(latest.year + ' reg. season: ' + recordText(latestRS.w, latestRS.l, latestRS.t));
    html += '<div class="flex flex-wrap gap-2 text-xs sm:text-sm" style="color:' + txt + '">';
    meta.forEach(m => { html += '<span class="whitespace-nowrap rounded-full px-3 py-1" style="background:rgba(0,0,0,0.22);border:1px solid rgba(255,255,255,0.18)">' + esc(m) + '</span>'; });
    html += '</div></div>';
    html += '<div class="flex w-full flex-shrink-0 flex-wrap items-center gap-3 sm:w-auto sm:flex-col sm:items-end">';
    if (titles > 0) {
      html += '<div class="flex items-center gap-1">';
      for (let i = 0; i < Math.min(titles, 6); i++) html += '<img src="trophy.png" class="h-8 w-8 sm:h-10 sm:w-10" alt="trophy">';
      html += '</div>';
    }
    html += '<button type="button" id="gnpTrophyBtn" data-slug="' + esc(slugFor(name)) + '" onclick="GNProfiles.openTrophyCase(this.dataset.slug)" class="hidden items-center gap-2 rounded-full px-4 py-2 text-xs font-bold uppercase tracking-wider shadow-lg transition-transform hover:-translate-y-0.5" style="background:rgba(0,0,0,0.35);border:1px solid rgba(255,255,255,0.35);color:' + txt + '">🏆 Trophy Case</button>';
    html += '</div></div>';

    // Quick stats, each ranked among current members (whole career).
    const qs = (val, lbl, r) => '<div style="background:rgba(0,0,0,0.2)" class="px-3 py-3 text-center sm:px-6">' +
      '<div class="font-[Oswald] text-xl font-bold" style="color:' + txt + '">' + val + '</div>' +
      '<div class="text-[10px] uppercase tracking-wide sm:text-xs" style="color:' + txt + ';opacity:0.7">' + lbl + '</div>' +
      (r ? '<div class="mt-1 text-[10px] font-bold tracking-wider" style="color:' + txt + ';opacity:0.9">' + rankLabel(r) + '</div>' : '') + '</div>';
    html += '<div class="grid grid-cols-2 gap-px sm:grid-cols-4" style="border-top:1px solid rgba(255,255,255,0.2);background:rgba(0,0,0,0.25)">';
    if (s) {
      html += qs((s.winPct * 100).toFixed(1) + '%', 'Win Rate · incl. playoffs', rankFor(name, 0, 9999, x => x.winPct));
      html += qs(titles, titles === 1 ? 'Title' : 'Titles', rankFor(name, 0, 9999, x => x.gold.length));
      html += qs(Math.round(s.totalPF).toLocaleString(), 'Total PF', rankFor(name, 0, 9999, x => x.totalPF));
      html += qs(fmt1(s.avgPF), 'Avg PF / Game', rankFor(name, 0, 9999, x => x.avgPF));
    }
    html += '</div></div>';
    return html;
  }

  // Shown only once the Trophy Case script is on the page.
  function syncTrophyButton() {
    const btn = document.getElementById('gnpTrophyBtn');
    if (!btn) return;
    const tc = window.GNTrophyCase;
    let ok = !!(tc && typeof tc.open === 'function');
    if (ok && typeof tc.has === 'function') { try { ok = tc.has(btn.dataset.slug) !== false; } catch (e) { /* keep */ } }
    btn.classList.toggle('hidden', !ok);
    btn.classList.toggle('inline-flex', ok);
  }
  function openTrophyCase(slug) {
    if (window.GNTrophyCase && typeof window.GNTrophyCase.open === 'function') window.GNTrophyCase.open(slug);
  }
  window.addEventListener('load', syncTrophyButton);
  window.addEventListener('gn:trophycase-ready', syncTrophyButton);

  // ---------- jump-to-profile pills ----------
  function renderJump(selected) {
    const names = profileNames();
    const order = n => (window.memberProfiles || memberProfiles)[n].seasons.length;
    const current = names.filter(isCurrent).sort((a, b) => a.localeCompare(b));
    const former = names.filter(n => !isCurrent(n)).sort((a, b) => order(b) - order(a) || a.localeCompare(b));
    const pill = n => {
      const on = lc(n) === lc(selected);
      const color = getMemberColor(n);
      return '<button type="button" data-name="' + esc(n) + '" onclick="GNProfiles.jump(this.dataset.name)" class="flex flex-shrink-0 items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-xs font-semibold transition-colors ' +
        (on ? 'text-white' : 'border-[var(--border)] bg-[var(--card)] text-[var(--text-muted)] hover:border-[var(--accent)] hover:text-white') + '"' +
        (on ? ' style="background:' + color + ';border-color:' + color + '" aria-current="page"' : '') + '>' +
        avatarHtml(n, 'h-6 w-6', 'text-[10px]', 'background:' + color + ';color:' + contrastColor(color)) +
        '<span class="whitespace-nowrap">' + esc(n) + '</span></button>';
    };
    const row = list => '<div class="gnp-scroll -mx-1 flex gap-2 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible">' + list.map(pill).join('') + '</div>';
    let html = '<div class="' + card + ' p-3 sm:p-4">';
    html += '<div class="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Jump to profile</div>';
    html += row(current);
    if (former.length) {
      html += '<div class="mb-2 mt-3 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Former Natives</div>';
      html += row(former);
    }
    return html + '</div>';
  }
  function jump(name) {
    if (typeof selectTeam === 'function') { selectTeam(name); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  }

  // ---------- Overview tab ----------
  let _ov = { name: null, from: 0, to: 9999, season: null, badge: null };

  function renderOverview(name, from, to) {
    if (_ov.name !== name) _ov = { name, from, to, season: null, badge: null };
    _ov.from = from; _ov.to = to;
    const s = stats(name, from, to);
    if (!s || !s.games) return '<div class="' + card + ' p-8 text-center text-[var(--text-muted)]">No games found for this period.</div>';
    const R = (g, d) => rankFor(name, from, to, g, d);
    let html = '';

    // Career tiles
    html += h3('Career');
    html += '<div class="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">';
    html += tile('Record', recordText(s.w, s.l, s.ties), ALL, R(x => x.w));
    html += tile('Win %', (s.winPct * 100).toFixed(1) + '%', ALL + ', ' + s.games + ' games', R(x => x.winPct));
    html += tile('Weekly High Scores', s.weeklyHighs, 'Top score of the week', R(x => x.weeklyHighs));
    html += tile('Weeks at #1', s.weeksAtOne, 'First in the standings', R(x => x.weeksAtOne));
    html += tile('Biggest Blowout', s.blowout ? '+' + fmt1(s.blowoutMargin) : '-', s.blowout ? fmt1(s.blowout.pf) + '–' + fmt1(s.blowout.pa) + ', ' + gameLine(s.blowout) : '', R(x => x.blowoutMargin));
    html += tile('Highest Combined', s.combined ? fmt1(s.combinedTotal) : '-', s.combined ? fmt1(s.combined.pf) + '–' + fmt1(s.combined.pa) + ', ' + gameLine(s.combined) : '', R(x => x.combinedTotal));
    html += tile('Avg Points For', fmt1(s.avgPF), 'Per regular-season game', R(x => x.avgPF));
    html += tile('Avg Points Against', fmt1(s.avgPA), 'Fewest ranks first', R(x => x.avgPA, 'low'));
    html += tile('Career High', s.high ? fmt1(s.high.pf) : '-', gameLine(s.high), R(x => x.high && x.high.pf));
    html += tile('Career Low', s.low ? fmt1(s.low.pf) : '-', gameLine(s.low), R(x => x.low && x.low.pf));
    html += '</div>';

    html += renderPlayoffBlock(name, s, R);
    html += '<div id="gnpBadges" class="mb-6">' + renderBadges(name, from, to) + '</div>';
    html += '<div id="gnpSeasons" class="mb-6">' + renderSeasonHistory(name, s) + '</div>';
    return html;
  }

  function medallion(kind, label, years) {
    const g = {
      gold: 'radial-gradient(circle at 35% 30%,#fff6c8 0%,#f2c14e 35%,#b8860b 100%)',
      silver: 'radial-gradient(circle at 35% 30%,#ffffff 0%,#c9ced4 40%,#7d848c 100%)',
      bronze: 'radial-gradient(circle at 35% 30%,#ffe1c4 0%,#d08a4e 40%,#7a4a22 100%)'
    }[kind];
    const has = years.length > 0;
    return '<div class="flex flex-col items-center text-center ' + (has ? '' : 'opacity-40 grayscale') + '">' +
      '<div class="flex h-16 w-16 items-center justify-center rounded-full font-[Oswald] text-2xl font-bold text-black shadow-lg sm:h-20 sm:w-20 sm:text-3xl" style="background:' + g + ';border:3px solid rgba(255,255,255,0.35)">' + years.length + '</div>' +
      '<div class="mt-2 text-[11px] font-semibold uppercase tracking-wider text-white sm:text-xs">' + label + '</div>' +
      '<div class="mt-0.5 min-h-[1rem] text-[11px] text-[var(--text-muted)]">' + (has ? years.join(', ') : '—') + '</div></div>';
  }

  function renderPlayoffBlock(name, s, R) {
    let html = h3('Playoffs');
    html += '<div class="mb-6 ' + card + ' p-4 sm:p-5">';
    html += '<div class="grid grid-cols-3 gap-2 border-b border-white/10 pb-4 sm:gap-6">';
    html += medallion('gold', 'Champion', s.gold) + medallion('silver', 'Runner-Up', s.silver) + medallion('bronze', '3rd Place', s.bronze);
    html += '</div>';
    const mini = (label, value, sub, r) => '<div class="rounded-lg bg-black/20 p-3"><div class="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">' + label + '</div>' +
      '<div class="font-[Oswald] text-xl font-bold text-white sm:text-2xl">' + value + '</div>' +
      (sub ? '<div class="text-[11px] leading-snug text-[var(--text-muted)] opacity-80">' + sub + '</div>' : '') + rankPill(r) + '</div>';
    html += '<div class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">';
    html += mini('Appearances', s.appYears.length, s.appYears.length ? 'Last: ' + s.appYears[s.appYears.length - 1] : 'Never made it', R(x => x.appYears.length));
    html += mini('Playoff Record', recordText(s.poW, s.poL), s.poW + s.poL ? (pct(s.poW, s.poL) * 100).toFixed(0) + '% wins' : '', R(x => x.poW));
    html += mini('Avg per Round', fmt1(s.poAvg), 'Two-week totals', R(x => x.poAvg));
    html += mini('Playoff High', s.poHigh ? fmt1(s.poHigh.pf) : '-', gameLine(s.poHigh));
    html += mini('Playoff Low', s.poLow ? fmt1(s.poLow.pf) : '-', gameLine(s.poLow));
    html += '</div></div>';
    return html;
  }

  // ---------- Badges ----------
  let BADGES = null, badgesFailed = false;
  const iconState = {}; // path -> 'ok' | 'missing' | 'loading'
  const badgesReady = fetch('data/badges.json', { cache: 'no-cache' })
    .then(r => { if (!r.ok) throw new Error('badges.json ' + r.status); return r.json(); })
    .then(j => { BADGES = Array.isArray(j) ? j : (j.badges || []); BADGES.forEach(b => probeIcon(b.icon)); })
    .catch(err => { console.warn('Badges could not be loaded.', err); badgesFailed = true; })
    .then(() => { if (_ov.name) refreshBadges(); });

  // Each icon is tried once; until its file exists the placeholder shows.
  function probeIcon(path) {
    if (!path || iconState[path]) return;
    iconState[path] = 'loading';
    const img = new Image();
    img.onload = () => { iconState[path] = 'ok'; if (_ov.name) refreshBadges(); };
    img.onerror = () => { iconState[path] = 'missing'; };
    img.src = path;
  }

  function badgeOccurrences(L, t, def) {
    if (!t) return [];
    if (def.scope === 'season' || def.rule === 'winStreak' || def.rule === 'comeback') return seasonBadgeOccurrences(L, t, def);
    return t.badges[def.rule] || [];
  }
  const KNOWN_RULES = ['weeklyHigh', 'weeklyLow', 'highestInLoss', 'lowestInWin', 'narrowestWin', 'biggestMargin', 'mostAgainst', 'winStreak', 'comeback'];

  function renderBadges(name, from, to) {
    let html = h3('Badges');
    if (!BADGES) {
      return html + '<div class="' + card + ' p-5 text-center text-sm text-[var(--text-muted)]">' + (badgesFailed ? 'Badges could not be loaded.' : 'Loading badges…') + '</div>';
    }
    const L = buildLeague(from, to);
    const t = L.teams[lc(name)];
    html += '<div class="' + card + ' p-4 sm:p-5">';
    html += '<div class="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-9">';
    BADGES.forEach((def, i) => {
      const known = KNOWN_RULES.includes(def.rule);
      const occ = known ? badgeOccurrences(L, t, def) : [];
      const earned = occ.length > 0;
      const open = _ov.badge === def.id;
      const iconOk = def.icon && iconState[def.icon] === 'ok';
      const face = iconOk
        ? '<img src="' + esc(def.icon) + '" alt="" class="h-9 w-9 object-contain sm:h-10 sm:w-10">'
        : '<span class="text-2xl leading-none sm:text-[1.75rem]" aria-hidden="true">' + esc(def.placeholder || '★') + '</span>';
      html += '<button type="button" onclick="GNProfiles.pickBadge(' + i + ')" title="' + esc(def.name + ': ' + (def.description || '')) + '" class="group flex flex-col items-center gap-1.5 rounded-lg p-1 text-center transition-transform hover:-translate-y-0.5 ' + (open ? 'bg-white/10' : '') + '">' +
        '<span class="relative flex h-14 w-14 items-center justify-center rounded-full sm:h-16 sm:w-16 ' + (earned ? 'bg-[#0b0f0d] shadow-lg ring-2 ring-[#F2C14E]' : 'bg-white/5 opacity-35 grayscale ring-1 ring-white/15') + '">' + face +
        (earned ? '<span class="absolute -right-1 -top-1 flex h-6 min-w-[1.5rem] items-center justify-center rounded-full bg-[var(--gold)] px-1 text-[11px] font-bold text-black shadow">' + occ.length + '</span>' : '') +
        '</span><span class="text-[10px] font-semibold uppercase leading-tight tracking-wide sm:text-[11px] ' + (earned ? 'text-white' : 'text-[var(--text-muted)] opacity-60') + '">' + esc(def.name) + '</span></button>';
    });
    html += '</div>';
    const def = BADGES.find(b => b.id === _ov.badge);
    if (def) html += badgeDetail(L, t, def);
    else html += '<div class="mt-3 text-center text-[11px] text-[var(--text-muted)] opacity-70">Tap a badge to see when it was earned. Regular season only.</div>';
    return html + '</div>';
  }

  function badgeDetail(L, t, def) {
    if (!KNOWN_RULES.includes(def.rule)) return '<div class="mt-4 rounded-lg bg-black/20 p-3 text-sm text-[var(--text-muted)]"><b class="text-white">' + esc(def.name) + '</b>: ' + esc(def.description || '') + '. Not tracked yet.</div>';
    const occ = badgeOccurrences(L, t, def).slice().sort((a, b) => (b.year - a.year) || ((b.week || 0) - (a.week || 0)));
    let html = '<div class="mt-4 rounded-lg bg-black/20 p-3">';
    html += '<div class="mb-2 text-sm"><b class="text-white">' + esc(def.name) + '</b> <span class="text-[var(--text-muted)]">— ' + esc(def.description || '') + '</span> <span class="ml-1 rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-bold">×' + occ.length + '</span></div>';
    if (!occ.length) return html + '<div class="text-sm text-[var(--text-muted)]">Not earned yet.</div></div>';
    html += '<div class="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto">';
    occ.forEach(o => {
      const what = o.week != null
        ? o.year + ' Wk ' + o.week + ' · ' + fmt1(o.pf) + '–' + fmt1(o.pa) + ' vs ' + esc(o.opp)
        : o.year + ' · ' + esc(o.note || '');
      html += '<span class="rounded-md border border-white/10 bg-[var(--card)] px-2 py-1 text-[11px] text-[var(--text-muted)]">' + what + '</span>';
    });
    return html + '</div></div>';
  }

  function refreshBadges() {
    const el = document.getElementById('gnpBadges');
    if (el && _ov.name) el.innerHTML = renderBadges(_ov.name, _ov.from, _ov.to);
  }
  function pickBadge(i) {
    const def = BADGES && BADGES[i];
    if (!def) return;
    _ov.badge = _ov.badge === def.id ? null : def.id;
    refreshBadges();
  }

  // ---------- Season history ----------
  function seasonFinish(name, year, L) {
    const c = L.champs.find(x => +x.year === +year);
    const k = lc(name);
    if (c) {
      if (lc(c.first) === k) return { place: 1, final: true };
      if (lc(c.second) === k) return { place: 2, final: true };
      if (lc(c.third) === k) return { place: 3, final: true };
    }
    const row = DATA.playoffs.find(r => +r.year === +year && lc(r.team) === k && /4/.test(String(r.place)));
    if (row) return { place: 4, final: true };
    const yby = DATA.yby.find(r => +r.year === +year && lc(r.team) === k);
    return { place: yby ? parseInt(yby.rank, 10) : null, final: playoffYearDone(year) };
  }

  function finishBadge(f) {
    if (!f || !f.place) return '<span class="text-[var(--text-muted)]">-</span>';
    // Medal colors only once the season is decided.
    const style = !f.final ? 'background:rgba(255,255,255,0.08);color:var(--text-muted);border:1px dashed rgba(255,255,255,0.3)'
      : f.place === 1 ? 'background:linear-gradient(135deg,#fff3b0,#f2c14e 55%,#b8860b);color:#000'
      : f.place === 2 ? 'background:linear-gradient(135deg,#fff,#c9ced4 55%,#7d848c);color:#000'
      : f.place === 3 ? 'background:linear-gradient(135deg,#ffe1c4,#d08a4e 55%,#7a4a22);color:#000'
      : 'background:rgba(255,255,255,0.08);color:var(--text-muted)';
    return '<span class="inline-flex min-w-[2.75rem] items-center justify-center rounded-full px-2 py-0.5 text-[11px] font-bold" style="' + style + '"' +
      (f.final ? '' : ' title="Regular-season place; playoffs not played yet"') + '>' + ordinal(f.place) + (f.final ? '' : '*') + '</span>';
  }

  function renderSeasonHistory(name, s) {
    const L = s.L, t = s.t;
    const years = Object.keys(t.seasonsRS).map(Number).sort((a, b) => b - a);
    if (!years.length) return '';
    if (_ov.season == null || !years.includes(_ov.season)) _ov.season = years[0];
    let html = h3('Season History');
    html += '<div class="gnp-scroll -mx-1 mb-3 flex gap-2 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible">';
    years.forEach(y => {
      const f = seasonFinish(name, y, L);
      const on = y === _ov.season;
      const ring = !f.final ? 'var(--border)' : f.place === 1 ? '#f2c14e' : f.place === 2 ? '#c9ced4' : f.place === 3 ? '#d08a4e' : 'var(--border)';
      html += '<button type="button" onclick="GNProfiles.pickSeason(' + y + ')" class="flex-shrink-0 rounded-full border-2 px-3 py-1 font-[Oswald] text-sm font-bold transition-colors ' +
        (on ? 'bg-[var(--accent)] text-black' : 'bg-[var(--card)] text-white hover:bg-white/10') + '" style="border-color:' + ring + '"' + (on ? ' aria-pressed="true"' : '') + '>' + y + '</button>';
    });
    html += '</div>';
    html += '<div id="gnpSeasonDetail" class="mb-4">' + seasonDetail(name, _ov.season, L, t) + '</div>';

    html += '<div class="table-wrap overflow-x-auto"><table><thead><tr><th>Year</th><th>Reg. Season W–L</th><th>Playoffs</th><th>Avg PF</th><th>Avg PA</th><th>Finish</th></tr></thead><tbody>';
    years.forEach(y => {
      const rs = t.seasonsRS[y];
      const f = seasonFinish(name, y, L);
      const made = L.playoffTeams[y] && L.playoffTeams[y].has(lc(name));
      const poGames = t.po.filter(g => g.year === y);
      const poRec = poGames.length ? ' <span class="text-[11px] text-[var(--text-muted)]">' + recordText(poGames.filter(g => g.wl === 'W').length, poGames.filter(g => g.wl === 'L').length) + '</span>' : '';
      const po = made ? '<span class="font-bold text-[var(--success)]">✓</span>' + poRec
        : !playoffYearDone(y) ? '<span class="text-xs text-[var(--text-muted)]">TBD</span>'
        : '<span class="text-[var(--danger)]">✗</span>';
      const n = rs.games.length;
      html += '<tr class="cursor-pointer ' + (y === _ov.season ? 'bg-white/5' : '') + '" onclick="GNProfiles.pickSeason(' + y + ')">' +
        '<td class="font-semibold">' + y + '</td>' +
        '<td>' + recordText(rs.w, rs.l, rs.t) + '</td>' +
        '<td>' + po + '</td>' +
        '<td>' + (n ? fmt1(rs.pf / n) : '-') + '</td>' +
        '<td>' + (n ? fmt1(rs.pa / n) : '-') + '</td>' +
        '<td>' + finishBadge(f) + '</td></tr>';
    });
    html += '</tbody></table></div>';
    html += '<div class="mt-2 text-[11px] text-[var(--text-muted)] opacity-70">W–L and averages are regular season; the small record beside ✓ is playoff games only. Finish is the final place (playoffs decide 1st–4th). * = playoffs not played yet.</div>';
    return html;
  }

  function seasonDetail(name, year, L, t) {
    const rs = t.seasonsRS[year];
    if (!rs) return '';
    const f = seasonFinish(name, year, L);
    const po = t.po.filter(g => g.year === year);
    const highs = new Set((t.badges.weeklyHigh || []).filter(o => o.year === year).map(o => o.week));
    let html = '<div class="' + card + ' p-4">';
    html += '<div class="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1">';
    html += '<span class="font-[Oswald] text-2xl font-bold text-white">' + year + '</span>' + finishBadge(f);
    html += '<span class="text-sm text-[var(--text-muted)]">' + REG + ' ' + recordText(rs.w, rs.l, rs.t) + ' · ' + fmt1(rs.pf) + ' PF · ' + fmt1(rs.pa) + ' PA' + (rs.bestStreak >= 2 ? ' · best streak W' + rs.bestStreak : '') + '</span>';
    html += '</div>';
    html += '<div class="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">';
    rs.games.concat(po).forEach(g => {
      const wcls = g.wl === 'W' ? 'bg-[var(--success)] text-black' : g.wl === 'L' ? 'bg-[var(--danger)] text-black' : 'bg-white/20 text-white';
      const label = g.type === 'po' ? (ROUND_LABEL[g.round] || g.round) : 'Wk ' + g.week;
      html += '<div class="flex items-center gap-2 rounded-md bg-black/20 px-2 py-1.5 text-xs">' +
        '<span class="w-16 flex-shrink-0 text-[var(--text-muted)]">' + label + '</span>' +
        '<span class="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded text-[10px] font-bold ' + wcls + '">' + g.wl + '</span>' +
        '<span class="font-semibold text-white">' + fmt1(g.pf) + '–' + fmt1(g.pa) + '</span>' +
        '<span class="min-w-0 truncate text-[var(--text-muted)]">vs ' + esc(g.opp) + '</span>' +
        (g.type === 'reg' && highs.has(g.week) ? '<span title="Top score of the week" class="ml-auto">🔥</span>' : '') +
        (g.champ ? '<span class="ml-auto rounded bg-[var(--gold)] px-1.5 text-[10px] font-bold text-black">🏆</span>' : '') +
        '</div>';
    });
    html += '</div></div>';
    return html;
  }

  function pickSeason(y) {
    _ov.season = y;
    const el = document.getElementById('gnpSeasons');
    const s = _ov.name && stats(_ov.name, _ov.from, _ov.to);
    if (el && s) el.innerHTML = renderSeasonHistory(_ov.name, s);
  }

  // ---------- Versus tab ----------
  let _vs = { name: null, opp: null, filter: 'all', list: [], from: 0, to: 9999 };

  function versusData(name, from, to) {
    const s = stats(name, from, to);
    if (!s) return [];
    const by = {};
    s.t.reg.concat(s.t.po).forEach(g => {
      if (!g.opp) return;
      const k = lc(g.opp);
      const d = by[k] || (by[k] = { opp: g.opp, games: [], w: 0, l: 0, t: 0, diff: 0 });
      d.games.push(g);
      if (g.wl === 'W') d.w++; else if (g.wl === 'L') d.l++; else d.t++;
      if (g.pf != null && g.pa != null) d.diff += g.pf - g.pa;
    });
    return Object.values(by).map(d => { d.games.sort((a, b) => a.order - b.order); return d; })
      .sort((a, b) => b.games.length - a.games.length || a.opp.localeCompare(b.opp));
  }

  function renderVersus(name, from, to) {
    if (_vs.name !== name) _vs = { name, opp: null, filter: 'all', list: [], from, to };
    _vs.from = from; _vs.to = to;
    const list = versusData(name, from, to);
    _vs.list = list;
    if (!list.length) return '<div class="' + card + ' p-8 text-center text-[var(--text-muted)]">No matchup data found for this period.</div>';
    if (!_vs.opp || !list.some(d => lc(d.opp) === lc(_vs.opp))) _vs.opp = list[0].opp;

    const rated = list.filter(d => d.w + d.l >= 3);
    const byRate = rated.slice().sort((a, b) => pct(b.w, b.l, b.t) - pct(a.w, a.l, a.t) || b.games.length - a.games.length);
    const fav = byRate[0], nem = byRate[byRate.length - 1];

    // Every record on this tab counts regular-season and playoff meetings.
    let html = '<p class="mb-3 text-xs uppercase tracking-wider text-[var(--text-muted)]">W-L: <span class="font-semibold text-white">' + ALL + '</span></p>';
    if (fav && nem && fav !== nem) {
      html += '<div class="mb-4 grid grid-cols-2 gap-3">';
      const chip = (d, label, color) => '<button type="button" onclick="GNProfiles.pickOpponent(' + list.indexOf(d) + ')" class="' + card + ' flex items-center gap-3 p-3 text-left transition-colors hover:border-[var(--accent)]">' +
        avatarHtml(d.opp, 'h-9 w-9', 'text-xs', 'background:' + getMemberColor(d.opp) + ';color:' + contrastColor(getMemberColor(d.opp))) +
        '<div class="min-w-0"><div class="text-[10px] font-semibold uppercase tracking-wider" style="color:' + color + '">' + label + '</div>' +
        '<div class="truncate text-sm font-semibold text-white">' + esc(d.opp) + '</div>' +
        '<div class="text-xs text-[var(--text-muted)]">' + recordText(d.w, d.l, d.t) + '</div></div></button>';
      html += chip(fav, 'Favorite matchup', 'var(--success)') + chip(nem, 'Nemesis', 'var(--danger)');
      html += '</div>';
    }

    html += '<div class="grid gap-4 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]">';
    // Opponent list
    html += '<div class="' + card + ' overflow-hidden"><div class="border-b border-white/10 px-4 py-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Opponents</div>';
    html += '<div class="gnp-scroll flex gap-2 overflow-x-auto p-2 lg:block lg:max-h-[42rem] lg:space-y-1 lg:overflow-y-auto lg:overflow-x-visible">';
    list.forEach((d, i) => {
      const on = lc(d.opp) === lc(_vs.opp);
      const rc = d.w > d.l ? 'text-[var(--success)]' : d.w < d.l ? 'text-[var(--danger)]' : 'text-white';
      html += '<button type="button" onclick="GNProfiles.pickOpponent(' + i + ')" class="flex w-auto flex-shrink-0 items-center gap-2 rounded-lg px-2 py-2 text-left transition-colors lg:w-full ' +
        (on ? 'bg-white/15 ring-1 ring-[var(--accent)]' : 'hover:bg-white/5') + (isCurrent(d.opp) ? '' : ' opacity-70') + '">' +
        avatarHtml(d.opp, 'h-8 w-8', 'text-[10px]', 'background:' + getMemberColor(d.opp) + ';color:' + contrastColor(getMemberColor(d.opp))) +
        '<span class="min-w-0 flex-1"><span class="block truncate whitespace-nowrap text-sm font-semibold text-white">' + esc(d.opp) + '</span>' +
        '<span class="block text-[11px] text-[var(--text-muted)]">' + d.games.length + ' meetings</span></span>' +
        '<span class="ml-2 text-right"><span class="block font-[Oswald] text-sm font-bold ' + rc + '">' + recordText(d.w, d.l, d.t) + '</span>' +
        '<span class="block text-[11px] ' + (d.diff >= 0 ? 'text-[var(--success)]' : 'text-[var(--danger)]') + '">' + (d.diff >= 0 ? '+' : '−') + Math.abs(d.diff).toFixed(1) + '</span></span></button>';
    });
    html += '</div></div>';
    html += '<div id="gnpVsDetail" class="min-w-0">' + versusDetail(name) + '</div>';
    html += '</div>';
    return html;
  }

  function versusDetail(name) {
    const d = _vs.list.find(x => lc(x.opp) === lc(_vs.opp));
    if (!d) return '';
    const me = getMemberColor(name), them = getMemberColor(d.opp);
    const reg = d.games.filter(g => g.type === 'reg' && g.pa != null);
    const po = d.games.filter(g => g.type === 'po');
    const poW = po.filter(g => g.wl === 'W').length, poL = po.filter(g => g.wl === 'L').length;
    // Current streak, most recent game backwards.
    let streak = '';
    const lastWL = d.games.slice().reverse();
    if (lastWL.length) {
      const k = lastWL[0].wl; let n = 0;
      for (const g of lastWL) { if (g.wl === k) n++; else break; }
      streak = k + n;
    }
    const share = d.w + d.l ? d.w / (d.w + d.l) * 100 : 50;
    const wins = reg.filter(g => g.wl === 'W'), losses = reg.filter(g => g.wl === 'L');
    const blow = wins.reduce((m, g) => (!m || g.pf - g.pa > m.pf - m.pa ? g : m), null);
    const tough = losses.reduce((m, g) => (!m || g.pa - g.pf < m.pa - m.pf ? g : m), null);
    const avgF = reg.length ? reg.reduce((s, g) => s + g.pf, 0) / reg.length : null;
    const avgA = reg.length ? reg.reduce((s, g) => s + g.pa, 0) / reg.length : null;

    let html = '<div class="' + card + ' p-4 sm:p-5">';
    // Head
    html += '<div class="mb-4 flex items-center justify-between gap-3">';
    html += '<div class="flex min-w-0 items-center gap-2">' + avatarHtml(name, 'h-10 w-10 sm:h-12 sm:w-12', 'text-sm', 'background:' + me + ';color:' + contrastColor(me)) + '<span class="hidden truncate font-[Oswald] text-lg font-bold text-white sm:inline">' + esc(name) + '</span></div>';
    html += '<div class="text-center"><div class="font-[Oswald] text-3xl font-bold text-white">' + recordText(d.w, d.l, d.t) + '</div><div class="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">all-time, incl. playoffs</div></div>';
    html += '<div class="flex min-w-0 items-center justify-end gap-2"><span class="hidden truncate font-[Oswald] text-lg font-bold text-white sm:inline">' + esc(d.opp) + '</span>' + avatarHtml(d.opp, 'h-10 w-10 sm:h-12 sm:w-12', 'text-sm', 'background:' + them + ';color:' + contrastColor(them)) + '</div>';
    html += '</div>';
    // Win-share bar
    html += '<div class="gnp-share mb-1 flex h-3 overflow-hidden rounded-full bg-white/10" role="img" aria-label="Win share ' + share.toFixed(0) + '%">' +
      '<div style="width:' + share + '%;background:' + me + '"></div><div style="width:' + (100 - share) + '%;background:' + them + '"></div></div>';
    html += '<div class="mb-4 flex justify-between text-[11px] text-[var(--text-muted)]"><span>' + share.toFixed(0) + '% of wins</span><span>' + (100 - share).toFixed(0) + '%</span></div>';

    const mini = (label, value, sub) => '<div class="rounded-lg bg-black/20 p-3"><div class="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">' + label + '</div>' +
      '<div class="font-[Oswald] text-lg font-bold text-white sm:text-xl">' + value + '</div>' + (sub ? '<div class="text-[11px] leading-snug text-[var(--text-muted)] opacity-80">' + sub + '</div>' : '') + '</div>';
    html += '<div class="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">';
    html += mini('Meetings', d.games.length, reg.length + ' regular season');
    html += mini('Playoff Meetings', po.length, po.length ? recordText(poW, poL) + ' in the playoffs' : 'Never met');
    html += mini('Current Streak', streak || '-', streak ? (streak[0] === 'W' ? 'won the last ' : streak[0] === 'L' ? 'lost the last ' : 'tied the last ') + streak.slice(1) : '');
    html += mini('Point Diff', (d.diff >= 0 ? '+' : '−') + Math.abs(d.diff).toFixed(1), 'All meetings');
    html += mini('Avg Scored', fmt1(avgF), 'Per reg-season meeting');
    html += mini('Avg Against', fmt1(avgA), 'Per reg-season meeting');
    html += mini('Biggest Blowout', blow ? '+' + fmt1(blow.pf - blow.pa) : '-', blow ? fmt1(blow.pf) + '–' + fmt1(blow.pa) + ', ' + blow.year + ' Wk ' + blow.week : 'No wins yet');
    html += mini('Toughest Loss', tough ? '−' + fmt1(tough.pa - tough.pf) : '-', tough ? fmt1(tough.pf) + '–' + fmt1(tough.pa) + ', ' + tough.year + ' Wk ' + tough.week : 'No losses yet');
    html += '</div>';

    // Game history
    const filters = [['all', 'All'], ['last10', 'Last 10'], ['playoffs', 'Playoffs']];
    html += '<div class="mb-2 flex flex-wrap items-center justify-between gap-2"><div class="font-[Oswald] text-sm uppercase tracking-wider text-[var(--accent)]">Game History</div><div class="flex gap-1">';
    filters.forEach(([k, label]) => {
      html += '<button type="button" onclick="GNProfiles.vsFilter(\'' + k + '\')" class="rounded-full px-3 py-1 text-xs font-semibold ' +
        (_vs.filter === k ? 'bg-[var(--accent)] text-black' : 'bg-white/10 text-[var(--text-muted)] hover:text-white') + '">' + label + '</button>';
    });
    html += '</div></div>';
    let games = d.games.slice().reverse();
    if (_vs.filter === 'last10') games = games.slice(0, 10);
    if (_vs.filter === 'playoffs') games = games.filter(g => g.type === 'po');
    if (!games.length) {
      html += '<div class="rounded-lg bg-black/20 p-4 text-center text-sm text-[var(--text-muted)]">No playoff meetings.</div>';
    } else {
      html += '<div class="table-wrap overflow-x-auto"><table><thead><tr><th>Year</th><th>Game</th><th>Result</th><th>Score</th><th>Margin</th></tr></thead><tbody>';
      games.forEach(g => {
        const m = g.pf != null && g.pa != null ? g.pf - g.pa : null;
        const tag = g.champ ? ' <span class="ml-1 whitespace-nowrap rounded bg-[var(--gold)] px-1.5 py-0.5 text-[10px] font-bold text-black">🏆 Championship</span>'
          : g.type === 'po' ? ' <span class="ml-1 whitespace-nowrap rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-bold">' + (ROUND_LABEL[g.round] || g.round) + '</span>' : '';
        html += '<tr><td class="font-semibold">' + g.year + '</td>' +
          '<td class="whitespace-nowrap">' + (g.type === 'po' ? 'Playoffs' : 'Wk ' + g.week) + tag + '</td>' +
          '<td class="' + (g.wl === 'W' ? 'win' : g.wl === 'L' ? 'loss' : '') + ' font-bold">' + g.wl + '</td>' +
          '<td class="whitespace-nowrap">' + fmt2(g.pf) + ' – ' + fmt2(g.pa) + '</td>' +
          '<td style="color:' + (m > 0 ? 'var(--success)' : m < 0 ? 'var(--danger)' : 'inherit') + '">' + (m == null ? '-' : (m > 0 ? '+' : m < 0 ? '−' : '') + Math.abs(m).toFixed(1)) + '</td></tr>';
      });
      html += '</tbody></table></div>';
      if (po.length) html += '<div class="mt-2 text-[11px] text-[var(--text-muted)] opacity-70">Playoff scores are two-week totals.</div>';
    }
    return html + '</div>';
  }

  function pickOpponent(i) {
    const d = _vs.list[i];
    if (!d) return;
    _vs.opp = d.opp;
    _vs.filter = 'all';
    const panel = document.getElementById('team-panel-h2h');
    if (panel && _vs.name) panel.innerHTML = renderVersus(_vs.name, _vs.from, _vs.to);
    if (panel && window.GNMotion) GNMotion.tug(panel.querySelector('.gnp-share'));
  }
  function vsFilter(k) {
    _vs.filter = k;
    const el = document.getElementById('gnpVsDetail');
    if (el && _vs.name) el.innerHTML = versusDetail(_vs.name);
  }

  window.GNProfiles = {
    slugFor, nameForSlug, stats, rankFor,
    renderHero, renderJump, renderOverview, renderVersus,
    syncTrophyButton, openTrophyCase, jump,
    pickSeason, pickBadge, pickOpponent, vsFilter,
    badgesReady
  };
})();
