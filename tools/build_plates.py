#!/usr/bin/env python3
"""Write GN-site/data/plates.json: where each name plate is in each locker picture, and which award it belongs to.

    python3 tools/build_plates.py

Plates are found by tools/find_plates.py (box = [left, top, width, height] in pixels of the 518 px wide base picture).
SPEC says, per locker, which found plates are which award (by their number in find_plates' list) and lists the few
plates the finder misses (pale gold or tilted ones) by hand. DROP lists false finds.
Award names are the `auto` names used in js/trophy-case.js: champion (wooden football), regSeasonBest (crown),
runnerUp (silver cup), pointsLeader (golden football), lastPlace (toilet).
Bronze medals (third place) and the weekly-high medals have no plate, so they have none here.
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
    'taylor':  {'champion': [0, 1], 'regSeasonBest': [2, 3], 'pointsLeader': [4, 5], 'runnerUp': [6, 7],
                'extra': [('lastPlace', [396, 681, 22, 12])]},
    'waivers': {'regSeasonBest': [0, 1, 2], 'champion': [3], 'pointsLeader': [4, 5], 'runnerUp': [6, 7, 8]},
    'twood':   {'regSeasonBest': [0], 'runnerUp': [1, 2],
                'extra': [('champion', [84, 261, 48, 28]), ('pointsLeader', [263, 294, 23, 9]), ('pointsLeader', [309.5, 294, 23, 9]),
                          ('pointsLeader', [355.5, 294, 23, 9]), ('lastPlace', [388, 834, 31, 17])]},
    'shain':   {'runnerUp': [0, 1], 'regSeasonBest': [2], 'pointsLeader': [3], 'lastPlace': [4, 5, 6]},
    'cody':    {'champion': [0, 1], 'regSeasonBest': [2, 3], 'pointsLeader': [4, 5, 6], 'lastPlace': [8, 9]},
    'ian':     {'champion': [0, 1, 4, 5], 'regSeasonBest': [2, 3], 'lastPlace': [7]},
    'galt':    {'runnerUp': [0, 1, 2], 'regSeasonBest': [3], 'pointsLeader': [4], 'extra': [('lastPlace', [413, 624, 23, 11])]},
    'hudson':  {'runnerUp': [0, 1], 'pointsLeader': [2], 'lastPlace': [3, 4, 5]},
}


def main():
    out = {'_about': 'Name plates in the finished locker pictures: [{t: award, b: [left, top, width, height]}] in pixels of the 518 px wide base picture. '
                     'Built by tools/build_plates.py. The site writes each season\'s year on the plates of that award, oldest first, in reading order.'}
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
        plates.sort(key=lambda p: (round((p['b'][1] + p['b'][3]) / 60), p['b'][0]))   # reading order, shelf by shelf
        out[slug] = plates
        print(slug, len(plates), 'plates from', len(found), 'found')
    with open(OUT, 'w') as f:
        json.dump(out, f, indent=1, ensure_ascii=False)


if __name__ == '__main__':
    main()
