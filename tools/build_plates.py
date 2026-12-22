#!/usr/bin/env python3
"""Write GN-site/data/plates.json: where each name plate is in each locker picture, and which award it belongs to.

    python3 tools/build_plates.py

Plates are found by tools/find_plates.py (box = [left, top, width, height] in pixels of the 518 px wide base picture).
SPEC says, per locker, which found plates are which award (by their number in find_plates' list) and lists the few
plates the finder misses (pale gold or tilted ones) by hand. DROP lists false finds.
Award names are the `auto` names used in js/trophy-case.js: champion (wooden football), regSeasonBest (crown),
runnerUp (silver cup), pointsLeader (golden football), lastPlace (toilet).
The round medals have no plate, so the year goes on the disc: MEDALS lists each disc (award, centre x, centre y, radius, base px;
measured with tools/find_medals.py-style circle fits) and the text box is put inside it. Bronze = third place (one per season);
the gold medal is the weekly-high one and shows its count of weekly highs instead of a year.
Re-run this and check the result with `python3 tools/find_plates.py <slug> overlay.png` after repainting a picture.
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from find_plates import candidates

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'GN-site', 'data', 'plates.json')

# type -> found plate numbers; 'extra' -> [(type, box)] added by hand; numbers not mentioned are dropped
SPEC = {
    'trey':    {'champion': [0, 1], 'regSeasonBest': [2, 3, 4, 5], 'runnerUp': [6, 7], 'pointsLeader': [8, 9], 'lastPlace': [10]},
    'potter':  {'champion': [0, 1, 2, 8, 9], 'regSeasonBest': [4], 'pointsLeader': [5, 6], 'runnerUp': [7], 'lastPlace': [10]},
    'taylor':  {'extra': [('champion', [88.0, 192.6, 37.5, 23.2]), ('champion', [169.8, 663.9, 35.2, 21.8]), ('regSeasonBest', [179.0, 215.6, 21.0, 6.8]),
                          ('regSeasonBest', [422.6, 412.5, 19.8, 6.4]), ('pointsLeader', [352.4, 215.6, 21.9, 7.1]), ('pointsLeader', [360.3, 539.3, 21.9, 7.1]),
                          ('runnerUp', [301.7, 410.8, 18.8, 7.0]), ('runnerUp', [322.8, 682.7, 19.7, 7.3]), ('lastPlace', [398.5, 674.9, 21.7, 11.8])]},      # laid out by add_locker_props.py; `--boxes` prints where things stand
    'waivers': {'regSeasonBest': [0, 1, 2], 'champion': [3], 'pointsLeader': [4, 5], 'runnerUp': [6, 7, 8]},
    'twood':   {'regSeasonBest': [0], 'runnerUp': [1, 2],
                'extra': [('champion', [84, 261, 48, 28]), ('pointsLeader', [263, 294, 23, 9]), ('pointsLeader', [309.5, 294, 23, 9]),
                          ('pointsLeader', [355.5, 294, 23, 9]), ('lastPlace', [388, 834, 31, 17])]},
    'shain':   {'runnerUp': [0, 1], 'regSeasonBest': [2], 'pointsLeader': [3], 'lastPlace': [4, 5, 6]},
    'cody':    {'champion': [0, 1], 'regSeasonBest': [2, 3], 'pointsLeader': [4, 5, 6], 'lastPlace': [8, 9]},
    'ian':     {'champion': [0, 1, 4, 5], 'regSeasonBest': [2, 3], 'lastPlace': [7]},
    'galt':    {'runnerUp': [0, 1, 2], 'regSeasonBest': [3], 'pointsLeader': [4], 'extra': [('lastPlace', [413, 624, 23, 11])]},
    'hudson':  {'runnerUp': [0, 1], 'pointsLeader': [2], 'extra': [('lastPlace', [164.1, 783.6, 24.9, 7.6]), ('lastPlace', [211.9, 783.6, 24.9, 7.6]), ('lastPlace', [259.7, 783.6, 24.9, 7.6])]},
}


MEDALS = {
    'trey': [('third', 101.7, 384.1, 14.9), ('third', 155.0, 384.2, 14.7), ('third', 207.9, 382.9, 15.9), ('third', 261.1, 384.0, 14.7), ('weeklyHigh', 416.1, 382.8, 16.0)],
    'potter': [('third', 102.0, 336.8, 17.9), ('third', 151.6, 347.5, 17.5), ('third', 201.8, 337.1, 17.8), ('weeklyHigh', 303.2, 380.7, 19.3)],
    'taylor': [('third', 102.4, 311.6, 13.4), ('third', 146.4, 310.5, 14.1), ('third', 190.4, 310.3, 14.2), ('third', 234.3, 311.0, 14.0), ('third', 278.5, 311.5, 13.2), ('weeklyHigh', 357.6, 314.2, 15.3)],
    'waivers': [('third', 96.8, 398.3, 15.8), ('third', 147.1, 398.4, 15.7), ('weeklyHigh', 227.6, 399.3, 18.5)],
    'twood': [('third', 132.9, 397.5, 15.6), ('weeklyHigh', 193.9, 397.5, 15.7)],
    'shain': [('third', 115.5, 382.3, 18.6), ('weeklyHigh', 188.9, 383.0, 17.7)],
    'cody': [('weeklyHigh', 259.3, 344.4, 16.1)],
    'ian': [('weeklyHigh', 264.9, 300.3, 15.0)],
    'galt': [('third', 127.4, 343.2, 18.4), ('weeklyHigh', 199.9, 343.3, 18.3)],
    'hudson': [('weeklyHigh', 167.7, 417.4, 15.3)],
}

# Caddy suits: last place caddies for that season's champion (first done after 2023). season, name box, year box, tap area.
CADDY = {
    'cody': (2023, [346.6, 478.5, 74.4, 27], [346.6, 511, 74.4, 17], [308, 360, 152, 278]),
    'shain': (2024, [355.2, 445.7, 56.5, 21.4], [355.2, 473, 56.5, 14], [321, 351, 122.6, 206]),
    'galt': (2025, [322.7, 910.7, 45.7, 17.4], [322.7, 933, 45.7, 11.5], [295.3, 834.6, 99, 166.3]),
}


def main():
    out = {'_about': 'Name plates in the finished locker pictures: [{t: award, b: [left, top, width, height]}] in pixels of the 518 px wide base picture. '
                     'Built by tools/build_plates.py. The site writes each season\'s year on the plates of that award, oldest first, in reading order.'
                     " A caddy suit is {t: 'caddy', year, b: name box, y: year box, h: tap area}: the site writes that season's champion on it."}
    for slug, spec in SPEC.items():
        _, _, found = candidates(slug)
        plates = []
        for t, idx in spec.items():
            if t == 'extra':
                for tt, box in idx:
                    plates.append({'t': tt, 'b': box})
                continue
            for i in idx:
                plates.append({'t': t, 'b': found[i]['box']})
        for t, cx, cy, r in MEDALS.get(slug, []):
            plates.append({'t': t, 'b': [round(cx - 0.65 * r, 1), round(cy - 0.32 * r, 1), round(1.3 * r, 1), round(0.64 * r, 1)]})
        plates.sort(key=lambda p: (round((p['b'][1] + p['b'][3]) / 60), p['b'][0]))   # reading order, shelf by shelf
        if slug in CADDY:
            yr, b, y, h = CADDY[slug]
            plates.append({'t': 'caddy', 'year': yr, 'b': b, 'y': y, 'h': h})
        out[slug] = plates
        print(slug, len(plates), 'plates from', len(found), 'found')
    with open(OUT, 'w') as f:
        json.dump(out, f, indent=1, ensure_ascii=False)


if __name__ == '__main__':
    main()
