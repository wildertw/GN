// Home page: "Power Lines" rank chart + season standings card.
// Self-contained. Reads the globals the page already builds (DATA, getMemberColor,
// managerAvatar, escapeHtml, slugify) and draws into #homePowerLines.
// Called once from renderAllPages(): renderPowerLines();
(function () {
  'use strict';

  var SVGNS = 'http://www.w3.org/2000/svg';
  // Used only when no season in the data has playoff results to count.
  var DEFAULT_PLAYOFF_TEAMS = 6;

  function esc(s) { return typeof escapeHtml === 'function' ? escapeHtml(s) : String(s); }
  function fmt(n) { return (Math.round(n * 100) / 100).toFixed(2).replace(/\.?0+$/, ''); }
  function avatarSrc(name) {
    var a = typeof managerAvatar === 'function' ? managerAvatar(name) : null;
    return a ? 'img/avatars/' + a + '.webp' : null;
  }
  function initials(name) {
    return String(name).split(/\s+/).map(function (w) { return w[0]; }).join('').slice(0, 2).toUpperCase();
  }

  // Playoff field size: teams with playoff games in the most recent season that has any.
  function playoffTeamCount(year) {
    var counts = {};
    (DATA.yby || []).forEach(function (r) {
      var y = parseInt(r.year, 10);
      if (!y || y >= year) return; // current season has no playoffs yet
      var g = (Number(r.pWins) || 0) + (Number(r.pLosses) || 0);
      if (g > 0) counts[y] = (counts[y] || 0) + 1;
    });
    var years = Object.keys(counts).map(Number).sort(function (a, b) { return b - a; });
    return years.length ? counts[years[0]] : DEFAULT_PLAYOFF_TEAMS;
  }

  // Standings rank after each week. Same order the Sheet uses for the Standings page:
  // wins (ties = half a win), then points for as the tiebreak.
  function compute(year) {
    var rows = DATA.regularSeason.filter(function (r) {
      return r.year === year && /^(W|L|T|TIE)$/i.test(r.wl);
    });
    var weeks = Array.from(new Set(rows.map(function (r) { return r.week; }))).sort(function (a, b) { return a - b; });
    var teams = {};
    rows.forEach(function (r) {
      teams[r.team] = teams[r.team] || { name: r.team, w: 0, l: 0, t: 0, pf: 0, games: 0, ranks: [], scores: [] };
    });
    var names = Object.keys(teams);
    weeks.forEach(function (wk) {
      var played = {};
      rows.filter(function (r) { return r.week === wk; }).forEach(function (r) {
        var t = teams[r.team];
        if (/^W$/i.test(r.wl)) t.w++; else if (/^L$/i.test(r.wl)) t.l++; else t.t++;
        t.pf += Number(r.pointsFor) || 0;
        t.games++;
        t.last = Number(r.pointsFor) || 0;
        played[r.team] = Number(r.pointsFor) || 0;
      });
      var order = names.slice().sort(function (a, b) {
        var A = teams[a], B = teams[b];
        return (B.w + B.t / 2) - (A.w + A.t / 2) || B.pf - A.pf || a.localeCompare(b);
      });
      order.forEach(function (n, i) {
        teams[n].ranks.push(i + 1);
        teams[n].scores.push(n in played ? played[n] : null);
      });
    });
    return { weeks: weeks, teams: teams, order: names.sort(function (a, b) {
      var ra = teams[a].ranks, rb = teams[b].ranks;
      return ra[ra.length - 1] - rb[rb.length - 1];
    }) };
  }

  function el(tag, attrs, parent) {
    var n = document.createElementNS(SVGNS, tag);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }

  // Cubic Bezier through the points with horizontal handles (d3 curveBumpX).
  function bumpPath(pts) {
    var d = 'M' + pts[0][0] + ',' + pts[0][1];
    for (var i = 1; i < pts.length; i++) {
      var mx = (pts[i - 1][0] + pts[i][0]) / 2;
      d += ' C' + mx + ',' + pts[i - 1][1] + ' ' + mx + ',' + pts[i][1] + ' ' + pts[i][0] + ',' + pts[i][1];
    }
    return d;
  }

  // Plays the season back once: the lines draw in from Week 1 and each avatar
  // rides the front of its own line. `chart` is what drawChart() laid out.
  // The finished chart is what is in the page; this only covers it up and
  // uncovers it, and finish() always returns to it exactly.
  function seasonReplay(chart) {
    var MS_PER_WEEK = 200, HOLD = 250;
    var steps = chart.weeks - 1, frame = 0, start = 0, playing = false, left = 0, waiting = null;
    var clip = el('clipPath', { id: 'plReveal' }, chart.defs);
    var rect = el('rect', { x: 0, y: 0, width: 0, height: chart.height }, clip);

    // The lines are cubics with handles halfway between two weeks (bumpPath).
    // For a point `s` of the way across a step, how far up or down it is.
    function bump(s) {
      var u = s;
      for (var i = 0; i < 5; i++) u -= (1.5 * u - 1.5 * u * u + u * u * u - s) / (1.5 - 3 * u + 3 * u * u);
      return u * u * (3 - 2 * u);
    }
    function draw(pos) { // pos: 0 = first week, steps = latest week
      var i = Math.min(Math.floor(pos), steps - 1), s = pos - i, k = bump(s);
      var x = chart.X(pos);
      rect.setAttribute('width', x);
      chart.teams.forEach(function (t) {
        var a = chart.Y(t.ranks[i]), b = chart.Y(t.ranks[i + 1]);
        t.head.setAttribute('transform', 'translate(' + (x - chart.X(steps)) + ',' + (a + (b - a) * k - chart.Y(t.ranks[steps])) + ')');
      });
      chart.labels.forEach(function (l, w) { l.setAttribute('opacity', w <= pos + 0.01 ? 0.9 : 0.25); });
      // On a phone the chart is wider than the screen, so follow the leaders.
      var box = chart.scroller;
      if (box.scrollWidth > box.clientWidth) box.scrollLeft = x - box.clientWidth * 0.6;
      left = box.scrollLeft;
    }
    function tick(now) {
      if (!playing) return;
      if (Math.abs(chart.scroller.scrollLeft - left) > 1) return finish(); // the visitor is scrolling it
      if (!start) start = now;
      var p = Math.max(0, now - start - HOLD) / (steps * MS_PER_WEEK);
      if (p >= 1 || !chart.scroller.getClientRects().length) return finish(p >= 1);
      draw(p * steps);
      frame = requestAnimationFrame(tick);
    }
    function cover() {
      chart.teams.forEach(function (t) { t.line.setAttribute('clip-path', 'url(#plReveal)'); });
      draw(0);
      playing = true;
    }
    function finish(toEnd) {
      if (waiting) waiting.drop(); // played or stopped by hand, so don't start again on scroll
      if (!playing) return;
      playing = false;
      cancelAnimationFrame(frame);
      frame = 0;
      chart.teams.forEach(function (t) { t.line.removeAttribute('clip-path'); t.head.removeAttribute('transform'); });
      chart.labels.forEach(function (l) { l.setAttribute('opacity', 0.7); });
      if (toEnd === true) chart.scroller.scrollLeft = chart.scroller.scrollWidth;
    }
    // Touching the chart, leaving the page or asking for reduced motion ends it.
    chart.scroller.addEventListener('pointerdown', finish);
    document.addEventListener('visibilitychange', function () { if (frame) finish(); });
    document.addEventListener('gn:settle', finish);
    function play() { finish(); cover(); start = 0; frame = requestAnimationFrame(tick); }
    cover();
    waiting = window.GNMotion.once(chart.scroller, play, null, 0.5);
    return play;
  }

  function drawChart(host, model, year, cut) {
    var n = model.order.length, W = model.weeks.length;
    var colW = 54, rowH = 38, padL = 40, padR = 62, padT = 30, padB = 14;
    var width = Math.max(560, padL + padR + Math.max(W - 1, 1) * colW);
    var height = padT + padB + (n - 1) * rowH + 20;
    var X = function (i) { return padL + (W > 1 ? i * (width - padL - padR) / (W - 1) : 0); };
    var Y = function (rank) { return padT + (rank - 1) * rowH; };

    var scroller = document.createElement('div');
    scroller.className = 'power-lines-scroll';
    scroller.style.cssText = 'overflow-x:auto;-webkit-overflow-scrolling:touch;';
    var svg = el('svg', { viewBox: '0 0 ' + width + ' ' + height, width: width, height: height, role: 'img',
      'aria-label': year + ' standings rank by week' });
    svg.style.cssText = 'display:block;max-width:none;touch-action:pan-x pan-y;';
    scroller.appendChild(svg);

    var defs = el('defs', {}, svg);
    // grid + labels
    var weekLabels = [];
    model.weeks.forEach(function (wk, i) {
      el('line', { x1: X(i), x2: X(i), y1: padT - 12, y2: Y(n) + 12, stroke: 'rgba(255,255,255,.07)' }, svg);
      var t = el('text', { x: X(i), y: 14, 'text-anchor': 'middle', fill: '#EDEDEE', 'font-size': 11, opacity: .7 }, svg);
      t.textContent = 'W' + wk;
      weekLabels.push(t);
    });
    for (var r = 1; r <= n; r++) {
      var rt = el('text', { x: 12, y: Y(r) + 4, 'text-anchor': 'middle', fill: '#EDEDEE', 'font-size': 12, opacity: .7 }, svg);
      rt.textContent = r;
    }
    // playoff cut-line between seed `cut` and `cut + 1`
    if (cut > 0 && cut < n) {
      var cy = (Y(cut) + Y(cut + 1)) / 2;
      el('line', { x1: padL - 14, x2: width - padR + 6, y1: cy, y2: cy, stroke: '#F2C14E', 'stroke-width': 1.5, 'stroke-dasharray': '6 5' }, svg);
      var pt = el('text', { x: padL - 14, y: cy - 5, fill: '#F2C14E', 'font-size': 10, 'font-weight': 700, 'letter-spacing': '.08em' }, svg);
      pt.textContent = 'PLAYOFFS';
    }

    var groups = {}, replayTeams = [];
    model.order.forEach(function (name) {
      var t = model.teams[name], color = getMemberColor(name);
      var g = el('g', { 'data-team': name, style: 'transition:opacity .15s;cursor:pointer' }, svg);
      groups[name] = g;
      var line = el('g', {}, g), head = el('g', {}, g);
      replayTeams.push({ ranks: t.ranks, line: line, head: head });
      var pts = t.ranks.map(function (rk, i) { return [X(i), Y(rk)]; });
      if (pts.length > 1) {
        el('path', { d: bumpPath(pts), fill: 'none', stroke: color, 'stroke-width': 3.5, 'stroke-linecap': 'round', class: 'pl-line' }, line);
        el('path', { d: bumpPath(pts), fill: 'none', stroke: 'transparent', 'stroke-width': 18 }, line); // fat hit area
      }
      pts.forEach(function (p, i) {
        var c = el('circle', { cx: p[0], cy: p[1], r: 4, fill: '#001A0D', stroke: color, 'stroke-width': 2 }, line);
        var tt = el('title', {}, c);
        tt.textContent = name + ' \u2013 Week ' + model.weeks[i] + ': #' + t.ranks[i] + (t.scores[i] != null ? ', ' + fmt(t.scores[i]) + ' pts' : '');
      });
      // avatar at latest week
      var last = pts[pts.length - 1], id = 'plclip' + name.replace(/\W/g, '');
      var cp = el('clipPath', { id: id }, defs);
      el('circle', { cx: last[0], cy: last[1], r: 15 }, cp);
      var src = avatarSrc(name);
      el('circle', { cx: last[0], cy: last[1], r: 17, fill: color }, head);
      if (src) {
        el('image', { href: src, x: last[0] - 15, y: last[1] - 15, width: 30, height: 30, 'clip-path': 'url(#' + id + ')', preserveAspectRatio: 'xMidYMid slice' }, head);
      } else {
        el('circle', { cx: last[0], cy: last[1], r: 15, fill: '#002E17' }, head);
        var tx = el('text', { x: last[0], y: last[1] + 4, 'text-anchor': 'middle', fill: '#fff', 'font-size': 11, 'font-weight': 700 }, head);
        tx.textContent = initials(name);
      }
      var lab = el('text', { x: last[0] + 22, y: last[1] + 4, fill: '#fff', 'font-size': 11 }, head);
      lab.textContent = name.split(/\s+/)[0].length > 1 ? name.split(/\s+/)[0] : name;
    });

    // detail panel
    var detail = document.createElement('div');
    detail.className = 'mt-3 min-h-[3.5rem] text-sm text-[var(--text-muted)]';
    var selected = null;
    function show(name) {
      model.order.forEach(function (n) { groups[n].style.opacity = !name || n === name ? 1 : 0.18; });
      if (name) groups[name].parentNode.appendChild(groups[name]);
      if (!name) { detail.innerHTML = 'Tap or hover a line to see that manager\u2019s rank and score every week.'; return; }
      var t = model.teams[name], color = getMemberColor(name);
      var h = '<div class="mb-2 font-[Oswald] text-base text-white"><span style="color:' + color + '">&#9679;</span> ' + esc(name) + '</div><div class="flex flex-wrap gap-1.5">';
      model.weeks.forEach(function (wk, i) {
        h += '<span class="rounded border border-[var(--border)] px-2 py-1 text-xs"><b class="text-white">W' + wk + '</b> #' + t.ranks[i] +
          (t.scores[i] != null ? ' &middot; ' + fmt(t.scores[i]) : '') + '</span>';
      });
      detail.innerHTML = h + '</div>';
    }
    show(null);
    model.order.forEach(function (name) {
      var g = groups[name];
      g.addEventListener('mouseenter', function () { if (!selected) show(name); });
      g.addEventListener('mouseleave', function () { if (!selected) show(null); });
      g.addEventListener('click', function (e) { e.stopPropagation(); selected = selected === name ? null : name; show(selected); });
    });
    svg.addEventListener('click', function () { selected = null; show(null); });

    host.appendChild(scroller);
    host.appendChild(detail);
    return { scroller: scroller, defs: defs, height: height, weeks: W, X: X, Y: Y, teams: replayTeams, labels: weekLabels };
  }

  function standingsCard(model) {
    var h = '<ol class="divide-y divide-[var(--border)]">';
    model.order.forEach(function (name, i) {
      var t = model.teams[name], src = avatarSrc(name), color = getMemberColor(name);
      var rec = t.w + '\u2013' + t.l + (t.t ? '\u2013' + t.t : '');
      var avg = t.games ? t.pf / t.games : 0;
      var img = src
        ? '<img src="' + src + '" alt="" width="36" height="36" loading="lazy" class="h-9 w-9 rounded-full object-cover" style="border:2px solid ' + color + '">'
        : '<span class="flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold text-white" style="border:2px solid ' + color + '">' + esc(initials(name)) + '</span>';
      h += '<li><a href="#teams/' + esc(window.GNProfiles && typeof GNProfiles.slugFor === 'function' ? GNProfiles.slugFor(name) : (typeof slugify === 'function' ? slugify(name) : name)) + '" class="flex items-center gap-3 py-2.5 hover:bg-white/5">' +
        '<span class="w-6 text-right font-[Oswald] text-lg font-bold text-[var(--gold)]">' + (i + 1) + '</span>' + img +
        '<span class="min-w-0 flex-1"><span class="block truncate font-semibold text-white">' + esc(name) + '</span>' +
          '<span class="block text-xs tabular-nums text-[var(--text-muted)] sm:hidden">Avg ' + fmt(avg) + ' &middot; Last ' + (t.last != null ? fmt(t.last) : '\u2013') + '</span></span>' +
        '<span class="text-right font-[Oswald] text-base font-bold text-white">' + rec + '</span>' +
        '<span class="hidden w-14 text-right text-sm tabular-nums text-[var(--text-muted)] sm:block"><span class="block text-[10px] uppercase opacity-60">Avg</span>' + fmt(avg) + '</span>' +
        '<span class="hidden w-14 text-right text-sm tabular-nums text-[var(--text-muted)] sm:block"><span class="block text-[10px] uppercase opacity-60">Last</span>' + (t.last != null ? fmt(t.last) : '\u2013') + '</span>' +
        '</a></li>';
    });
    return h + '</ol>';
  }

  window.renderPowerLines = function () {
    var host = document.getElementById('homePowerLines');
    if (!host || typeof DATA === 'undefined' || !DATA.regularSeason || !DATA.regularSeason.length) return;
    var year = Math.max.apply(null, DATA.regularSeason.map(function (r) { return r.year; }).filter(Boolean));
    var model = compute(year);
    if (!model.weeks.length) return;
    var cut = playoffTeamCount(year);
    var week = model.weeks[model.weeks.length - 1];

    host.innerHTML =
      '<div class="mb-5 flex flex-wrap items-baseline justify-between gap-2">' +
        '<h2 class="border-l-4 border-[var(--accent)] pl-4 text-2xl font-bold text-white">Power Lines</h2>' +
        '<span class="text-sm uppercase tracking-wider text-[var(--text-muted)]">' + year + ' standings by week' +
          '<button type="button" id="powerLinesReplay" class="pl-replay" aria-label="Replay the season in Power Lines" hidden>Replay</button></span></div>' +
      '<div class="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 md:p-5"><div id="powerLinesChart"></div></div>' +
      '<div class="mt-4 rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 md:p-5">' +
        '<h3 class="mb-2 font-[Oswald] text-sm uppercase tracking-wider text-[var(--accent)]">Standings after Week ' + week + '</h3>' +
        '<p class="mb-2 text-xs uppercase tracking-wider text-[var(--text-muted)]">W-L: <span class="font-semibold text-white">' +
          (typeof WL_REG !== 'undefined' ? WL_REG : 'Regular season') + '</span></p>' +
        standingsCard(model) + '</div>';
    var chart = drawChart(document.getElementById('powerLinesChart'), model, year, cut);
    host.classList.remove('hidden');
    var motion = window.GNMotion;
    if (motion && motion.ok() && chart.weeks > 1) {
      var button = document.getElementById('powerLinesReplay');
      button.hidden = false;
      button.addEventListener('click', seasonReplay(chart));
    }
    window.__powerLinesOrder = model.order.slice(); // for checking against the Standings page
  };
})();
