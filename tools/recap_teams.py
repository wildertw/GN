"""Build the 2026 team recap pages (sections/teams.html) from the league sheet.

Download the sheet's tabs as CSV into one folder first (gviz CSV export):
  2026, Draft Board, WaiverClaims2026, YearByYear, Head to Head,
  WEEKLYPLAYERStats_Projections   (spaces become underscores in the file names)
then run:  python3 tools/recap_teams.py SHEET_DIR

Page 1 of the section is the standings opener; each finished team then gets a
two-page spread (left: the numbers, right: the chart, story and history).
Only teams in TEAMS are built; the rest of the section stays "Coming soon".
Stories are written by hand below, in the voice of the weekly write-ups.
"""
import csv, collections, html, pathlib, statistics, sys

ROOT = pathlib.Path(__file__).resolve().parents[1] / 'GN-site' / 'recap'
YEAR = '2026'
E = html.escape

SHORT = {'Michael Waivers': 'Waivers', 'Lee Galt': 'Lee', 'Josh Hudson': 'Hud', 'Ian Baro': 'Ian',
         'Taylor Hardee': 'Rex', 'Trey Wilder': 'Trey', 'T Wood': 'Wood', 'Mark Potter': 'Potter',
         'Cody Clodfelter': 'Clod', 'Shain Collins': 'Shain'}
PHOTO = {'Michael Waivers': 'waivers', 'Lee Galt': 'galt', 'Josh Hudson': 'hudson', 'Ian Baro': 'baro',
         'Taylor Hardee': 'hardee', 'Trey Wilder': 'wilder', 'T Wood': 'wood', 'Mark Potter': 'potter',
         'Cody Clodfelter': 'clod', 'Shain Collins': 'collins'}
# Final places that are settled. 1-4 wait on the playoffs, 9-10 on the Caddy Bowl.
FINAL = {'Michael Waivers': 5, 'Lee Galt': 6, 'Josh Hudson': 7, 'Ian Baro': 8}

# Hand-written parts of each spread. colors: (primary, secondary) from the site's member palettes.
TEAMS = {
    'Michael Waivers': dict(
        colors=('#1D1160', '#00788C'),
        hed='One Win Short, Again',
        dek='Started 1–5 while scoring like a contender, won six of the last seven, and missed the playoffs on points.',
        story=[
            'For a man literally named Waivers, the season started exactly how you’d expect. Wood ran him over by 50.9 in Week 1 while Tony Pollard (3.9), Terry McLaurin (2.4) and Colston Loveland’s perfectly round zero started and Kyle Monangai put up 19.4 on the bench. Week 2 he scored 127.6, second most in the league, and lost to Hud by three. Week 4 he left 29.4 points on the bench and lost to Clod by 8.5. Week 5 he started McLaurin after the man had already been ruled out, and I beat him 128.0–92.4. By Week 6 he was 1–5, fifth in total points, 27–27 against the field, and still hadn’t spent a single FAAB dollar.',
            'Then Josh Allen went on bye and things got weird. Aaron Rodgers came off the wire, Pollard ran for 129 yards and 35 points, and Waivers posted the week’s top score, 123.6, straight into Potter’s mouth. He beat Ian 124.6–104.6, beat Wood 120.8–102.6, then hung 153.4 on Shain behind 44.3 from Christian McCaffrey, the sixth-highest regular-season score of his career. Four straight. 1–5 to 5–5. Somewhere in there he even opened the wallet: $21 on Rome Odunze, the first FAAB dollar he spent all year.',
            'Week 11 brought Hud again. CeeDee Lamb caught 11 balls for 132 yards and a touchdown, Dak threw four more and ran one in himself, and Hud finished the season sweep 110.0–96.5. Week 12 was the kind of win only Waivers can produce: Allen scored 3.5, Loveland went for −1 with an MCL sprain, Odunze put up 23.7 and the Steelers 27 on his bench, and he still beat Lee by 5.4 with the sixth-best score of the week.',
            'He finished by beating Clod 127.9–52.1, his biggest margin of the season, and sat at 7–6. So did Potter, with 92.8 more points. Waivers won six of his last seven, finished third in all-play at 72–45 and second in the league in lineup efficiency, and spent $38 of his $100 all season. Waivers: acquiring, achieving or defeating something in a way that only Michael Waivers and his brain can make happen. And Michael, I hear Mario Golf has a pretty good single-player mode.',
        ],
    ),    'Lee Galt': dict(
        colors=('#73000A', '#000000'),
        hed='Luigi Finds His Clubs',
        dek='Two wins in his first eight weeks, four in his last five, and the league’s top score on the way out.',
        story=[
            'Last year’s caddy opened the season by scoring 72.3 against Ian, the lowest score of the week and his lowest of the year. Jaxson Dart, his 11th-round pick, went for 26.6 and carried the whole dumpster fire; George Kittle gave him 2.2, the Titans D went −1 and Harrison Mevis kicked for 1. Week 2 he scored 99.0, enough to beat five teams, just not me, and then lost both of his quarterbacks, Dart and Daniels, in the same week. That was five straight losses going back to last year.',
            'Brock Purdy showed up for $10 FAAB and threw for 31.2 in Week 3, Kittle went for 23.2, Drake London 23.9, and Lee beat Hud 121.7–108.1 and then Potter 139.7–121.2. Then it fell apart again. Rex beat him 141.7–86.4. Shain got his first win of the year off him 89.2–85.6, which Lee blamed on John Harbaugh. Clod beat him by 2.9 while Blake Corum’s 16.6 sat on the bench and Germie Bernard scored 4.2 at flex. Wood put 140.8 on him. Eight weeks in, Lee was 2–6 with the worst luck score in the league.',
            'Then the lefty got his clubs back. He beat Ian 110.5–61.5, beat me 138.3–125.5 for career win 100, and then Jonah Coleman ran for 111 yards and three touchdowns in a season-high 141.4 against Potter, the top score in the league that week. The streak ended at three when Waivers beat him by 5.4 and Corum, projected narrowly ahead of Omarion Hampton, would have flipped it from the bench.',
            'He finished by putting 130.9 on Hud, the league’s high score of Week 13, with Purdy at 29.2 and Drake London and Tetairoa McMillan combining for 38.7. Four wins in his last five, 130-plus three times in that stretch, and another 5.5 points against Waivers would have meant running the table from 2–6. As it was, Luigi had one last guy he could pass on the leaderboard, and Hud got to watch him do it from the same cart.',
        ],
    ),
    'Josh Hudson': dict(
        colors=('#13294B', '#4B9CD3'),
        hed='From the Title Game to the Clubhouse',
        dek='Last year’s runner-up won three straight to grab fourth place in November, then scored 171.6 points in his last two games.',
        story=[
            'Hud once again kept Ja’Marr Chase and Amon-Ra St. Brown, and once again his team scammed him. Week 1 he started Tyler Warren (8.8) while Isaiah Likely dropped 23.8 on his bench, and Rex shoved his face in the mashed potatoes with 170.2. Week 2 he posted the week’s top score and beat Waivers by three. Week 3 he left 51.8 points on the bench in a 13.6-point loss to Lee. Week 4 he scored 83.3, the lowest of the week, and lost to me by 10.4 with a bench that would have won it.',
            'Week 5 he finally threw punches. Jaylen Warren scored from 50 and 80 yards, Mike Evans caught seven for 113 and a touchdown, Jason Myers kicked five field goals, and Hud beat Ian 159.2–94.3 while leaving Likely’s 26.9 on the bench. One week later he started an already-inactive Quinshon Judkins and scored 65.6 against Potter’s 80.8. The week after that he started an already-inactive Breece Hall, his 10th ruled-out starter since 2018, most in the league. He still beat Wood, but by Week 8 he was 3–5 and hadn’t spent a single FAAB dollar.',
            'Then today was a good day. He beat Shain, put 150.9 on Clod for career win 100, and in Week 11 Dak Prescott threw for 325 yards and four touchdowns and ran one in himself. Hud beat Waivers 110.0–96.5, swept the season series and took sole possession of fourth. For a man who was 3–5 three Sundays earlier, that was putting it mildly.',
            'It was his for the taking and he mustered 171.6 points over the final two games. I beat him 137.8–75.4 in Week 12 while Chase and Breece Hall combined for 4.3, the ninth-largest regular-season loss of his career, and Lee closed it 130.9–96.2 with Dak at 7.7. Seventh place, $0 of FAAB spent all season, and the most zero-point starts in the league. In Hud’s defense, he was playing for a championship less than twelve months ago.',
        ],
    ),
    'Ian Baro': dict(
        colors=('#012169', '#00539B'),
        hed='The Spoiler',
        dek='Spent most of the year dodging the Caddy Bowl, then waited until the last four weeks to find out he had a competitive team.',
        story=[
            'Ian opened 2–0 without ever looking comfortable doing it. Kyle Pitts scored a big fat zero in Week 1, Davante Adams gave him 4.1 in the flex and Chuba Hubbard scored 22.2 on the bench, and he still beat Lee 107.1–72.3. Week 2 he scored 96.7, sixth in the league, and beat Shain by 4.5. Then the bottom fell out: I beat him 121.6–73.8, Wood beat him by 2.4 with a lineup Ian could have won with, and Hud beat him by 64.9. By Week 5 he was 2–3 and dead last in points, and the $10 he spent on T.J. Hockenson had bought one catch for seven yards.',
            'He beat Clod 109.7–106.1 to get to 3–3 and then lost three straight. Week 7 he scored 81.5 against Rex, the lowest of the week. Week 8 Waivers beat him by 20 with a best lineup of 134.4 sitting on Ian’s roster. Week 9 he scored 61.5 against Lee, his season low and the lowest score of the week again. That made him 3–6, with defenses that would end the year ranked dead last in the league.',
            'Then Ian unveiled his latest weapon against Potter: George Pickens, Chuba Hubbard and a quarterback most of the league would have assumed was a password-security question. It worked, 123.7–106.0. Week 11 he wasted 120 rushing yards and two touchdowns from Hubbard and 102 yards and a score from Pickens in a 94.8–82.3 loss to Shain, while the Bengals D gave him two points. Week 12 Hubbard and Jonathan Taylor combined for 73.4 in a season-high 133.9, and Wood still beat him by nearly forty.',
            'Needing a win to stay out of the Caddy Bowl, he got Justin Jefferson for 34.4 and Kirk Cousins for 21.6, beat me 118.0–89.8 and knocked me out of first place. That sent Clod to the bag and Ian to eighth. I would like to personally thank Ian for waiting until the final three weeks of the regular season to discover he had a competitive fantasy football team.',
        ],
    ),
}

f = lambda v: float(v.replace('$', '').replace(',', '')) if v and v.strip() not in ('', '#N/A', '-') else 0.0


def load(d):
    rd = lambda n: list(csv.reader(open(pathlib.Path(d) / (n + '.csv'), encoding='utf-8')))
    return {n: rd(n) for n in ['2026', 'Draft_Board', 'WaiverClaims2026', 'YearByYear', 'Head_to_Head',
                               'WEEKLYPLAYERStats_Projections', 'REGULAR_SEASON', 'Playoffs']}


def season(S):
    # Matchups: the 2026 tab's week grid (week, manager, , , PF, PA, Win?).
    M = collections.defaultdict(dict)
    for x in S['2026'][13:]:
        if x[0].isdigit() and x[1].strip():
            M[x[1].strip()][int(x[0])] = dict(pf=f(x[4]), pa=f(x[5]), win=x[6] == 'Yes')
    weeks = sorted({w for m in M.values() for w in m})
    for m in M:
        for w in weeks:
            e = M[m][w]
            e['opp'] = next(o for o in M if o != m and M[o][w]['pf'] == e['pa'] and M[o][w]['pa'] == e['pf'])
            scores = sorted((M[o][w]['pf'] for o in M), reverse=True)
            e['rank'] = scores.index(e['pf']) + 1
            e['allplay'] = sum(M[o][w]['pf'] < e['pf'] for o in M if o != m)
    # Player rows. Weeks whose derived columns aren't filled yet get them from the player's other weeks.
    P = [x for x in S['WEEKLYPLAYERStats_Projections'][1:] if x[1] == YEAR and x[7] in ('R', '')]
    known = {}
    for x in P:
        if x[7] == 'R':
            p = x[10] if x[6] == 'RB/WR' else (x[9] if x[8] == 'Bench' else x[6])
            if p and p not in ('N/A', '#N/A'):
                known[x[3]] = p
    rows = collections.defaultdict(lambda: collections.defaultdict(list))
    for x in P:
        if x[7] == '':
            x[8] = 'Bench' if x[6] in ('Bench', 'IR') else 'Active'
            if x[8] == 'Bench':
                x[9] = known.get(x[3], '')
            elif x[6] == 'RB/WR':
                x[10] = known.get(x[3], '')
        rows[x[0]][int(x[2])].append(x)
    pos = lambda x: (x[10] if x[6] == 'RB/WR' else x[6]) if x[8] == 'Active' else x[9]

    def optimal(rs):
        by = collections.defaultdict(list)
        for x in rs:
            if x[6] != 'IR':
                by[pos(x)].append(f(x[4]))
        for v in by.values():
            v.sort(reverse=True)
        t = sum(by['QB'][:1]) + sum(by['RB'][:2]) + sum(by['WR'][:2]) + sum(by['TE'][:1]) + sum(by['D/ST'][:1]) + sum(by['K'][:1])
        flex = sorted(by['RB'][2:3] + by['WR'][2:3], reverse=True)  # the flex is RB/WR only
        return t + sum(flex[:1])

    T = {}
    for m in M:
        players = collections.defaultdict(lambda: dict(pts=0.0, starts=0, pos=''))
        slot = collections.defaultdict(float)
        zero = neg = 0
        for w in weeks:
            rs = rows[m][w]
            M[m][w]['opt'] = round(optimal(rs), 1)
            act = round(sum(f(x[4]) for x in rs if x[8] == 'Active'), 1)
            assert abs(act - M[m][w]['pf']) < 0.05, (m, w, act, M[m][w]['pf'])
            for x in rs:
                if x[8] != 'Active':
                    continue
                p = players[x[3]]
                p['pts'] += f(x[4]); p['starts'] += 1; p['pos'] = pos(x)
                slot['FLEX' if x[6] == 'RB/WR' else pos(x)] += f(x[4])
                zero += f(x[4]) == 0
                neg += f(x[4]) < 0
        wk = [dict(M[m][w], w=w) for w in weeks]
        T[m] = dict(weeks=wk, players=dict(players), slot=dict(slot), zero=zero, neg=neg,
                    W=sum(e['win'] for e in wk), L=sum(not e['win'] for e in wk),
                    PF=sum(e['pf'] for e in wk), PA=sum(e['pa'] for e in wk),
                    AP=sum(e['allplay'] for e in wk), APL=sum(len(M) - 1 - e['allplay'] for e in wk),
                    OPT=sum(e['opt'] for e in wk))
    order = sorted(T, key=lambda m: (-T[m]['W'], -T[m]['PF']))
    for i, m in enumerate(order):
        T[m]['seed'] = i + 1
    # Typical starter per position: median of every starter's points per start.
    per = collections.defaultdict(list)
    for t in T.values():
        for p in t['players'].values():
            per[p['pos']].append(p['pts'] / p['starts'])
    med = {k: statistics.median(v) for k, v in per.items()}
    for t in T.values():
        for p in t['players'].values():
            p['over'] = p['pts'] - p['starts'] * med[p['pos']]
    # Transactions.
    tx = collections.defaultdict(lambda: dict(adds=0, trades=0, faab=0.0, names=set(), moves=[]))
    for x in S['WaiverClaims2026'][1:]:
        if not x[4]:
            continue
        t = tx[x[4]]
        if x[3]:
            t['names'].add(x[3])
        if x[9] in ('FA Add', 'Added'):
            t['adds'] += 1
            t['moves'].append(x)
        if x[9] == 'Added':
            t['faab'] += f(x[8])
        if x[9] == 'Trade':
            t['trades'] += 1
    for m in T:
        T[m]['tx'] = tx[m]
    return T, order


def rank(T, m, key, high=True):
    """1-based rank with ties sharing the better place."""
    v = key(T[m])
    return 1 + sum((key(T[o]) > v) if high else (key(T[o]) < v) for o in T)


def draft(S, m):
    B = S['Draft_Board']
    col = B[2].index(m)
    out = []
    i = 3
    while i + 3 < len(B):
        if B[i][1].strip().isdigit():
            name = B[i + 1][col]
            out.append(dict(rnd=int(B[i][1]), pick=B[i + 2][col], player=name, keeper=B[i + 3][col] == 'KEEPER'))
            i += 5
        else:
            i += 1
    return out


def history(S, m):
    Y = S['YearByYear']; h = Y[0]
    rows = [x for x in Y[1:] if x[0] == m]
    n = lambda v: int(v) if v.strip().lstrip('-').isdigit() else 0
    yrs = []
    for x in rows:
        pw, pl = x[h.index('Playoff Wins')], x[h.index('Playoff Losses')]
        teams = sum(1 for y in Y[1:] if y[1] == x[1])
        yrs.append(dict(y=x[1], place=int(x[2]), teams=teams, w=n(x[3]), l=n(x[4]),
                        playoffs=not (pw.strip() == '-' and pl.strip() == '-'), pw=n(pw), pl=n(pl),
                        title=n(pw) == 2 and n(pl) == 0))
    H = S['Head_to_Head']
    # The tab stacks managers in bands; a band's header row names the manager over his column.
    r0, col = next((r, c) for r in range(len(H) - 1) for c, v in enumerate(H[r])
                   if v.strip() == m and c + 2 < len(H[r]) and not H[r][c + 2].strip() and H[r + 1][c + 2].strip().isdigit())
    h2h = []
    for x in H[r0 + 1:]:
        o = x[col].strip()
        if not o or not x[col + 2].strip():
            break
        h2h.append(dict(opp=o, w=int(x[col + 2]), l=int(x[col + 3])))
    return yrs, h2h


def most_started(S, m, k=3):
    c = collections.Counter()
    for x in S['WEEKLYPLAYERStats_Projections'][1:]:
        if x[0] == m and (x[8] == 'Active' or (x[7] == '' and x[6] not in ('Bench', 'IR'))):
            c[x[3]] += 1
    first = min(int(x[1]) for x in S['WEEKLYPLAYERStats_Projections'][1:] if x[1].isdigit())
    fix = {'AmonRa St Brown': 'Amon-Ra St. Brown', 'JaMarr Chase': 'Ja’Marr Chase', 'AJ Brown': 'A.J. Brown'}
    return [(fix.get(n, n), v) for n, v in c.most_common(k)], first


ORD = lambda n: f'{n}{"th" if 10 <= n % 100 <= 20 else {1: "st", 2: "nd", 3: "rd"}.get(n % 10, "th")}'
NUM = lambda v: f'{v:,.1f}'
NAME_FIX = {'t wood': 'T Wood', 'cody clodfelter': 'Cody Clodfelter'}
who = lambda full: SHORT.get(NAME_FIX.get(full, full), full)


def best_games(S, m):
    """All-time top 10 regular-season weeks and top 5 playoff rounds (two-week totals)."""
    me = m.lower()
    reg = [(float(r[3]), r[0], r[1], r[7], r[4]) for r in S['REGULAR_SEASON'][1:]
           if r[0].strip().isdigit() and r[2].strip().lower() == me and r[3].strip()]
    po = [(float(r[5]), r[0], r[2], r[8], r[6]) for r in S['Playoffs'][1:]
          if r[0].strip().isdigit() and r[4].strip().lower() == me and r[5].strip()]
    reg.sort(key=lambda x: (-x[0], x[1], int(x[2])))
    po.sort(key=lambda x: (-x[0], x[1]))
    rnd = {'SEMIS': 'Semis', 'CHAMP': 'Title', 'THIRD': '3rd place'}
    opp = lambda o: E(who(NAME_FIX.get(o.strip().lower(), o.strip())))
    row = lambda i, sc, when, o, wl: (f'<li><i>{i}</i><b>{sc:.1f}</b><span>{when} vs {opp(o)}</span>'
                                       f'<em class="{"w" if wl.strip() == "W" else "l"}">{E(wl.strip())}</em></li>')
    R = [row(i + 1, sc, f"’{y[2:]} Wk {w}", o, wl) for i, (sc, y, w, o, wl) in enumerate(reg[:10])]
    P = [row(i + 1, sc, f"’{y[2:]} {rnd.get(k, k.title())}", o, wl) for i, (sc, y, k, o, wl) in enumerate(po[:5])]
    if not P:
        P = ['<li class="none">No playoff games yet.</li>']
    return f"""<section class="tm-box tm-best">
      <h3>Best games ever <small>all-time, since 2009</small></h3>
      <div class="tm-best-cols">
        <div><h4>Regular season, top 10</h4><ol>{"".join(R[:5])}</ol></div>
        <div><h4>&nbsp;</h4><ol>{"".join(R[5:])}</ol></div>
        <div><h4>Playoffs, top 5 <small>two-week rounds</small></h4><ol>{"".join(P)}</ol></div>
      </div>
    </section>"""


def chart(t, c1, c2):
    """Weekly points as bars (filled = win) with the lineup-efficiency line on its own scale."""
    W, H, L, R, TOP, BOT = 722, 152, 34, 40, 14, 28
    wk = t['weeks']; n = len(wk)
    bw = (W - L - R) / n
    ymax = 180
    y = lambda v: TOP + (H - TOP - BOT) * (1 - v / ymax)
    ye = lambda p: TOP + (H - TOP - BOT) * (1 - (p - 50) / 50)  # 50%..100%
    s = [f'<svg class="tm-chart" viewBox="0 0 {W} {H}" role="img" aria-label="Points each week, with wins filled in, and lineup efficiency as a line">']
    for v in (0, 60, 120, 180):
        s.append(f'<line x1="{L}" x2="{W-R}" y1="{y(v):.1f}" y2="{y(v):.1f}" class="gl"/><text x="{L-6}" y="{y(v)+3.5:.1f}" class="ax" text-anchor="end">{v}</text>')
    for p in (50, 75, 100):
        s.append(f'<text x="{W-R+6}" y="{ye(p)+3.5:.1f}" class="ax ef">{p}%</text>')
    pts = []
    for i, e in enumerate(wk):
        x = L + i * bw + bw * .18; w = bw * .64
        fill = f'fill="{c1}"' if e['win'] else f'fill="#fff" stroke="{c1}" stroke-width="1.5"'
        s.append(f'<rect x="{x:.1f}" y="{y(e["pf"]):.1f}" width="{w:.1f}" height="{y(0)-y(e["pf"]):.1f}" {fill}/>')
        s.append(f'<text x="{x+w/2:.1f}" y="{y(e["pf"])-4:.1f}" class="bv" text-anchor="middle">{e["pf"]:.1f}</text>')
        s.append(f'<text x="{x+w/2:.1f}" y="{H-BOT+14:.1f}" class="ax" text-anchor="middle">{e["w"]}</text>')
        s.append(f'<text x="{x+w/2:.1f}" y="{H-BOT+26:.1f}" class="wl{" w" if e["win"] else ""}" text-anchor="middle">{"W" if e["win"] else "L"}</text>')
        pts.append((x + w / 2, ye(100 * e['pf'] / e['opt'])))
    s.append(f'<polyline points="{" ".join(f"{a:.1f},{b:.1f}" for a, b in pts)}" fill="none" stroke="{c2}" stroke-width="2.2"/>')
    for a, b in pts:
        s.append(f'<circle cx="{a:.1f}" cy="{b:.1f}" r="3.2" fill="#fff" stroke="{c2}" stroke-width="2"/>')
    s.append('</svg>')
    return ''.join(s)


def spread(S, T, order, m):
    cfg = TEAMS[m]; t = T[m]; c1, c2 = cfg['colors']; me = SHORT[m]
    wk = t['weeks']
    r = lambda key, high=True: rank(T, m, key, high)
    eff = 100 * t['PF'] / t['OPT']
    picks = draft(S, m)
    yrs, h2h = history(S, m)
    started, since = most_started(S, m)
    tx = t['tx']
    players = sorted(t['players'].items(), key=lambda kv: -kv[1]['over'])
    mvp_name, mvp = players[0]
    lucky = [e for e in wk if e['win'] and e['rank'] > len(T) // 2]
    unlucky = [e for e in wk if not e['win'] and e['rank'] <= len(T) // 2]
    blew = [e for e in wk if not e['win'] and e['opt'] > e['pa']]
    hi = max(wk, key=lambda e: e['pf']); lo = min(wk, key=lambda e: e['pf'])
    big = max(wk, key=lambda e: e['pf'] - e['pa']); bad = min(wk, key=lambda e: e['pf'] - e['pa'])
    tops = [e['w'] for e in wk if e['rank'] == 1]; bots = [e['w'] for e in wk if e['rank'] == len(T)]
    names = sorted(tx['names'])
    place = FINAL[m]
    style = f'style="--tc1:{c1};--tc2:{c2}"'
    short = lambda e: f'Wk {e["w"]} vs {who(e["opp"])}, {e["pf"]:.1f}–{e["pa"]:.1f}'
    game = lambda e: f'Wk {e["w"]} {"beat" if e["win"] else "lost to"} {who(e["opp"])} {e["pf"]:.1f}–{e["pa"]:.1f}'

    def li(items):
        return ''.join(f'<li>{x}</li>' for x in items) or '<li class="none">None</li>'

    pk = []
    for p in picks:
        nm = p['player'].split(',')[0].rsplit(' ', 1)[0].removesuffix(' DST')  # drop ", POS", the NFL team and "DST"
        pos = p['player'].rsplit(', ', 1)[-1]
        key = lambda n: ''.join(ch for ch in n.lower().replace(' jr', '').replace('kenneth gainwell', 'kenny gainwell') if ch.isalpha())
        hit = next((k for k in t['players'] if key(k) == key(nm)), None)
        st = t['players'][hit] if hit else None
        nm = hit or nm
        pts = f'{st["pts"]:.1f}' if st else '—'
        pick = p['pick'] + ('0' if len(p['pick'].split('.')[-1]) == 1 else '')
        pk.append(f'<tr><td class="n">{E(pick)}</td><td>{E(nm)}{" <b class=k>K</b>" if p["keeper"] else ""}</td><td class="ps">{E(pos)}</td><td class="n">{pts}</td></tr>')

    res = ''.join(f'<p class="{"w" if e["win"] else "l"}"><b>{e["w"]}</b><span>{"W" if e["win"] else "L"}</span><em>{"vs" } {who(e["opp"])}</em><i>{e["pf"]:.1f}–{e["pa"]:.1f}</i><small>{ORD(e["rank"])} of {len(T)}</small></p>' for e in wk)
    left = f'''
<article class="page tpl-team" {style}>
  <div class="page-body tm">
    <header class="tm-head">
      <img class="tm-face" src="/writeups/img/managers/{PHOTO[m]}.webp" alt="{E(m)}" width="240" height="240">
      <div>
        <p class="tm-kick">2026 team recap &middot; {ORD(place)} place</p>
        <h1 class="tm-name">{E(m)}</h1>
        <p class="tm-aka">{" &middot; ".join(E(n) for n in names)}</p>
      </div>
    </header>
    <div class="tm-stats">
      <div><b>{t["W"]}–{t["L"]}</b><span>Record</span><i>{ORD(t["seed"])} in standings</i></div>
      <div><b>{t["AP"]}–{t["APL"]}</b><span>All-play record</span><i>{ORD(r(lambda x: x["AP"]))} in the league</i></div>
      <div><b>{NUM(t["PF"])}</b><span>Points for</span><i>{ORD(r(lambda x: x["PF"]))} in the league</i></div>
      <div><b>{ORD(place)}</b><span>Final place</span><i>{"Out on points" if t["W"] == T[order[3]]["W"] else "Missed the playoffs"}</i></div>
    </div>
    <h2 class="tm-hed">{E(cfg["hed"])}</h2>
    <p class="tm-dek">{E(cfg["dek"])}</p>
    <div class="tm-grid">
      <section class="tm-box">
        <h3>The draft</h3>
        <table class="tm-draft"><thead><tr><th>Pick</th><th>Player</th><th></th><th class="n">Pts</th></tr></thead><tbody>{"".join(pk)}</tbody></table>
        <p class="tm-note"><b class="k">K</b> keeper. Pts: points he scored in {me}’s starting lineup.</p>
      </section>
      <div class="tm-side">
        <section class="tm-box tm-mvp">
          <h3>MVP</h3>
          <p class="big">{E(mvp_name)}</p>
          <p>{mvp["pts"]:.1f} points in {mvp["starts"]} starts, {mvp["over"]:.1f} more than a typical {mvp["pos"]} starter would have scored.</p>
        </section>
        <section class="tm-box">
          <h3>Highlights</h3>
          <ul>
            <li><b>Season high:</b> {hi["pf"]:.1f}, {game(hi)}</li>
            <li><b>Top scorer of the week:</b> {", ".join(f"Week {w}" for w in tops) or "Never"}</li>
            <li><b>Biggest win:</b> by {big["pf"]-big["pa"]:.1f}, {game(big)}</li>
            <li><b>Lucky wins</b> (won with a bottom-half score): {"; ".join(short(e) for e in lucky) or "None"}</li>
          </ul>
        </section>
        <section class="tm-box tm-low">
          <h3>Lowlights</h3>
          <ul>
            <li><b>Season low:</b> {lo["pf"]:.1f}, {game(lo)}</li>
            <li><b>Worst loss:</b> by {bad["pa"]-bad["pf"]:.1f}, {game(bad)}</li>
            <li><b>Bottom scorer of the week:</b> {", ".join(f"Week {w}" for w in bots) or "Never"}</li>
            <li><b>Tough breaks</b> (lost with a top-half score): {"; ".join(short(e) for e in unlucky) or "None"}</li>
            <li><b>You blew it</b> (his best lineup would have won): {"; ".join(f'Wk {e["w"]} vs {who(e["opp"])}, lost by {e["pa"]-e["pf"]:.1f} with {e["opt"]:.1f} available' for e in blew) or "Never"}</li>
          </ul>
        </section>
      </div>
    </div>
    <section class="tm-box tm-results"><h3>Results</h3><div class="tm-res">{res}</div></section>
  </div>
</article>'''

    posn = []
    for p in ['QB', 'RB', 'WR', 'TE', 'FLEX', 'D/ST', 'K']:
        v = t['slot'].get(p, 0)
        rk = rank(T, m, lambda x: x['slot'].get(p, 0))
        posn.append(f'<div class="{"good" if rk <= 3 else "bad" if rk >= 8 else ""}"><b>{ORD(rk)}</b><span>{p}</span><i>{v:.1f}</i></div>')
    top3 = ''.join(f'<li><b>{E(k)}</b> <span>{v["pos"]}</span> {v["pts"]:.1f} pts &middot; <em>+{v["over"]:.1f}</em></li>' for k, v in players[:3])
    strip = []
    for y in yrs:
        cls = 'gold' if y['title'] else 'silver' if y['place'] == 2 and y['playoffs'] else 'po' if y['playoffs'] else 'last' if y['place'] == y['teams'] else ''
        strip.append(f'<li class="{cls}" title="{y["y"]}: {ORD(y["place"])}, {y["w"]}–{y["l"]}"><b>{ORD(y["place"])}</b><span>’{y["y"][2:]}</span></li>')
    titles = [y['y'] for y in yrs if y['title']]
    lasts = [y['y'] for y in yrs if y['place'] == y['teams']]
    seasons_po = sum(y['playoffs'] for y in yrs)
    W = sum(y['w'] for y in yrs); L = sum(y['l'] for y in yrs)
    pw = sum(y['pw'] for y in yrs); pl = sum(y['pl'] for y in yrs)
    tot = sorted(h2h, key=lambda h: (h['w'] - h['l'], h['w']))
    worst, best = tot[0], tot[-1]
    pct = lambda h: f'{h["w"]}–{h["l"]}'
    story = ''.join(f'<p{" class=dropcap" if i == 0 else ""}>{E(p)}</p>' for i, p in enumerate(cfg['story']))

    right = f'''
<article class="page tpl-team tpl-team-r" {style}>
  <div class="page-body tm">
    <div class="tm-band"><h3>Week by week</h3><p><span class="k1"></span> win <span class="k2"></span> loss <span class="k3"></span> lineup efficiency: points scored ÷ best possible lineup, {eff:.1f}% for the season ({ORD(r(lambda x: x["PF"] / x["OPT"]))} in the league)</p></div>
    {chart(t, c1, c2)}
    <div class="tm-row">
      <div class="tm-side">
      <section class="tm-box tm-pos"><h3>Points by position, league rank</h3><div class="tm-posgrid">{"".join(posn)}</div></section>
      <section class="tm-box tm-top"><h3>Most valuable: points above a typical starter</h3><ol>{top3}</ol></section>
      </div>
      <section class="tm-box tm-moves"><h3>Moves &amp; mistakes</h3>
        <ul>
          <li><b>{tx["adds"]}</b> players added <i>{ORD(rank(T, m, lambda x: x["tx"]["adds"]))} most</i></li>
          <li><b>${tx["faab"]:.0f}</b> FAAB spent <i>{ORD(rank(T, m, lambda x: x["tx"]["faab"]))} most</i></li>
          <li><b>{tx["trades"]}</b> trades</li>
          <li><b>{t["zero"]}</b> zero-point starts <i>{ORD(rank(T, m, lambda x: x["zero"]))} most</i></li>
          <li><b>{t["neg"]}</b> negative-point starts <i>{ORD(rank(T, m, lambda x: x["neg"]))} most</i></li>
        </ul>
      </section>
    </div>
    {best_games(S, m)}
    <div class="body cols tm-story">{story}</div>
    <section class="tm-hist">
      <h3>{E(me)} through the years</h3>
      <ol class="tm-strip">{"".join(strip)}</ol>
      <div class="tm-facts">
        <p><b>{W}–{L}</b> all time &middot; <b>{pw}–{pl}</b> in the playoffs &middot; <b>{seasons_po}</b> playoff trips &middot; title{"s" if len(titles) != 1 else ""}: <b>{", ".join(titles) or "none"}</b>{" &middot; last place: <b>" + ", ".join(lasts) + "</b>" if lasts else " &middot; never finished last"}</p>
        <p>Owns <b>{who(best["opp"])}</b>, {pct(best)} &middot; Owned by <b>{who(worst["opp"])}</b>, {pct(worst)} &middot; Most started since {since}: {", ".join(f"{E(n)} ({k})" for n, k in started)}</p>
      </div>
    </section>
  </div>
</article>'''
    return left + right


def opener(T, order, S):
    names = {}
    for m in T:
        ns = sorted(T[m]['tx']['names'])
        names[m] = ns[-1] if ns else ''
    rows = []
    for m in order:
        s = T[m]['seed']
        tag = 'Playoffs' if s <= 4 else 'Caddy Bowl' if s > len(T) - 2 else f'Final: {ORD(FINAL[m])}' if m in FINAL else ''
        rows.append(f'<tr class="{"po" if s <= 4 else "cb" if s > len(T) - 2 else ""}"><td class="n">{s}</td><td><b>{E(m)}</b><br><span>{E(names[m])}</span></td><td class="n">{T[m]["W"]}–{T[m]["L"]}</td><td class="n">{NUM(T[m]["PF"])}</td><td class="n">{NUM(T[m]["PA"])}</td><td class="n">{T[m]["AP"]}–{T[m]["APL"]}</td><td>{tag}</td></tr>')
    return f'''
<article class="page tpl-teams-open">
  <div class="page-body flow">
    <p class="kicker">Greenville Natives &middot; 2026</p>
    <h1 class="hed">The Teams</h1>
    <p class="deck">Thirteen weeks, ten teams, one regular-season table. Four are still playing for a ring and two are playing for the bag; the four in the middle are done, and their seasons are written up on the pages that follow.</p>
    <table class="tbl tm-table"><thead><tr><th>#</th><th>Manager &amp; team</th><th class="n">W–L</th><th class="n">PF</th><th class="n">PA</th><th class="n">All-play</th><th></th></tr></thead><tbody>{"".join(rows)}</tbody></table>
    <p class="note">Ties in the standings go to points for. All-play: the record a team would have had playing every other team every week. Team names are the ones on the league’s 2026 transaction log.</p>
  </div>
</article>'''


def main():
    S = load(sys.argv[1])
    T, order = season(S)
    out = ['<!-- 2026 team recaps. Generated by tools/recap_teams.py from the league sheet; edit stories there. -->', opener(T, order, S)]
    for m in sorted(TEAMS, key=lambda m: FINAL[m]):
        out.append(spread(S, T, order, m))
    (ROOT / 'sections' / 'teams.html').write_text('\n'.join(out) + '\n', encoding='utf-8')
    print('wrote', ROOT / 'sections' / 'teams.html')


if __name__ == '__main__':
    main()
