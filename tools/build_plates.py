#!/usr/bin/env python3
"""Write GN-site/data/plates.json: where each name plate is in each locker picture, and which award it belongs to.

    python3 tools/build_plates.py

Plates are found by tools/find_plates.py (box = [left, top, width, height] in pixels of the 518 px wide base picture).
SPEC says, per locker, which found plates are which award (by their number in find_plates' list) and lists the few
plates the finder misses (pale gold or tilted ones) by hand. DROP lists false finds.
Award names are the `auto` names used in js/trophy-case.js: champion (wooden football), regSeasonBest (crown),
runnerUp (silver cup), pointsLeader (golden football), lastPlace (red dragon).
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
    'trey':   {'champion': [0, 1], 'regSeasonBest': [2, 3, 4, 5], 'pointsLeader': [6, 7],
                'extra': [('runnerUp', [82.0, 1045.7, 22.9, 11.2]), ('runnerUp', [160.5, 1045.7, 22.9, 11.2])]},
    'potter': {'champion': [0, 2, 8], 'regSeasonBest': [4], 'pointsLeader': [5],
                'extra': [('champion', [127.2, 183.6, 41.2, 14.9]), ('champion', [181.6, 767.0, 43.5, 15.9]), ('pointsLeader', [424.0, 268.6, 22.2, 8.3]),
                          ('runnerUp', [81.4, 585.1, 25.6, 10.6])]},
    'taylor': {'extra': [('champion', [88.0, 192.6, 37.5, 23.2]), ('champion', [83.5, 1036.8, 35.2, 21.8]), ('regSeasonBest', [176.3, 215.6, 21.0, 6.8]),
                          ('regSeasonBest', [281.5, 868.1, 21.0, 6.8]), ('pointsLeader', [329.5, 215.6, 21.9, 7.1]), ('pointsLeader', [360.3, 539.3, 21.9, 7.1]),
                          ('runnerUp', [300.4, 410.8, 18.8, 7.0]), ('runnerUp', [346.1, 682.7, 19.7, 7.3])]},
    'waivers': {'regSeasonBest': [0, 1, 2], 'champion': [3], 'pointsLeader': [4, 5], 'runnerUp': [6, 7, 8]},
    'twood':  {'regSeasonBest': [0], 'runnerUp': [1],
                'extra': [('champion', [84, 261, 48, 28]), ('pointsLeader', [263, 294, 23, 9]), ('pointsLeader', [309.5, 294, 23, 9]),
                          ('pointsLeader', [355.5, 294, 23, 9]), ('runnerUp', [112.8, 961.7, 18.3, 8.9])]},
    'shain':  {'regSeasonBest': [2], 'pointsLeader': [3],
                'extra': [('runnerUp', [92.3, 279.9, 30.5, 11.6]), ('runnerUp', [177.0, 279.9, 31.5, 11.6])]},
    'cody':   {'champion': [0, 1], 'regSeasonBest': [2, 3], 'pointsLeader': [4, 5, 6]},
    'ian':    {'champion': [0, 2, 3],
                'extra': [('champion', [197.5, 1026.2, 32.6, 17.4]), ('regSeasonBest', [275.9, 191.3, 22.6, 8.6]), ('regSeasonBest', [280.5, 1039.2, 21.5, 8.3])]},
    'galt':   {'pointsLeader': [3], 'runnerUp': [0, 1],
                'extra': [('regSeasonBest', [256.7, 191.9, 25.6, 11.6]), ('runnerUp', [192.9, 191.3, 25.2, 9.3])]},
    'hudson':  {'runnerUp': [0, 1], 'pointsLeader': [2]},
}


# Last place dragons: `python3 tools/add_locker_props.py --boxes` prints these. Their plates are turned DRAGON_TURN degrees.
DRAGON_TURN = -5
DRAGONS = {
    'cody': [[345.4, 782.3, 25.9, 12.7], [394.9, 782.3, 25.9, 12.7]],
    'galt': [[432.0, 624.7, 30.0, 14.7]],
    'hudson': [[161.1, 782.3, 25.9, 12.7], [211.2, 782.3, 25.9, 12.7], [261.4, 782.3, 25.9, 12.7]],
    'ian': [[422.0, 777.5, 31.8, 15.6]],
    'potter': [[445.9, 1052.5, 26.3, 12.9]],
    'shain': [[160.8, 780.5, 27.4, 13.4], [215.6, 780.5, 27.4, 13.4], [66.5, 1051.5, 27.4, 13.4]],
    'taylor': [[416.5, 677.3, 29.3, 14.3]],
    'trey': [[427.7, 781.5, 29.6, 14.5]],
    'twood': [[407.4, 839.8, 36.7, 18.0]],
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
                     ' r: degrees the plate is turned.'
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
        for b in DRAGONS.get(slug, []):
            plates.append({'t': 'lastPlace', 'b': b, 'r': DRAGON_TURN})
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
