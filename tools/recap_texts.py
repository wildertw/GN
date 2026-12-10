"""Add a "Texts of the week" page to the end of each week's recap fragment.

Run after rebuilding any week fragment: python3 tools/recap_texts.py
It replaces any earlier copy of the page, and the first time a week gets one it
adds that page to the week's count in pages.json.
"""
import html, json, re, pathlib

ROOT = pathlib.Path(__file__).resolve().parents[1] / 'GN-site' / 'recap'
IMG = '/recap/img/texts/'
MGR = {'Rex': 'hardee', 'Ian': 'baro', 'Waivers': 'waivers', 'Shain': 'collins', 'Clod': 'clod',
       'Lee': 'galt', 'Hud': 'hudson', 'Wood': 'wood', 'Potter': 'potter', 'Trey': 'wilder'}

# (sender, text, images, note). images: list of (src, alt, w, h).
TEXTS = {
    2: [('Rex', '“Slop drop” was an understatement', [], '')],
    3: [('Ian', 'Potter with the Corolla is fitting. You should’ve said missing the hubcap too. Carol had that Corolla forever.', [], '')],
    4: [('Waivers', 'Trey espn glitched out on me I meant to play Monangai instead of McLaurin can you update that for me thanks',
         [(IMG + 'wk04-waivers-text.webp', 'Screenshot of a text thread between Waivers and Cody: Waivers asks if Trey can swap Monangai in for McLaurin after an ESPN glitch, Cody says that’s cool and that he may pretend not to know about it in the group chat as a goof.', 700, 1411)], ''),
        ('Shain', 'Big fantasy weekend for me boys. I scored OVER 100 points and I’m UP on Rex going into MNF.\n\nI just need Shough, Bijan and Olave to score less than 9 combined! 🤞', [], '')],
    5: [('Shain', 'Yea it’s ok Josh and Lee. This is the adversity God wants for me', [], ''),
        ('Clod', 'I feel I’m like I’m in the middle of an episode of Dark Side of the Ring… where it’s been good, then it slips a little, there’s a brief moment of hopeful revival…. Then all hell breaks loose and the wheels fall completely off', [], '')],
    6: [('Ian', 'Trey hating on Josh Jacob’s and Tyreek… they up for sale.  But like Facebook, no low balls I know what I got.', [], '')],
    7: [('Lee', 'Nice win Shain. I blame John Harbaugh and his terrible coaching decisions for this loss.', [], ''),
        ('Lee', 'It’s Cocktober', [], ''),
        ('Waivers', 'Panthers vs Bucs this week\n\nBucs = Buccaneers\n\nBuccaneers = pirates\n\nAnd what do pirates want?\nThat’s right trey, pirates want gold\nWhere do you find gold?', [], ''),
        ('Clod', 'A ship?!', [], ''),
        ('Waivers', 'At the end of a rainbow obviously\nWhat is it sitting in\nA Pot\nPotter\nPotters at the end of a rainbow\nPotter, therefor, is a homosexual\nCase closed', [], '')],
    8: [('Hud', 'Just saying I was a single dad for two weeks and fantasy fb was the least of my worries. It was nice to somehow win with the goose egg this week', [], ''),
        ('Rex', 'Are you talking about the MVP of the Turkey bowl of 2012?', [], ''),
        ('Wood', 'Thanks for the props e. I’m pretty proud of my name this year', [], 'His first text of the year.'),
        ('Ian', 'Fuck Tony pollard', [], '')],
    9: [('Clod', 'I used flex seal today actually.', [], '')],
    10: [('Shain', 'Making this my profile pic',
          [('/writeups/img/week9-2026-will-ferrell-cinematic-universe/dvd/collins.jpg', 'DVD cover: Shain Collins as Mugatu in Zoolander', 400, 600)], ''),
         ('Potter', 'Mugatu stole the show', [], ''),
         ('Shain', 'I’m jealous. It’s gotta be so sick to see you’re playing me next', [], '')],
    11: [('Rex', 'At least I’m not a JT', [], ''),
         ('Shain', 'I love how you and AI continue to come up with creative ways of pointing out I’m bad at fantasy football. Keep up the good work!', [], '')],
    12: [('Waivers', 'You and me just been cutting down trees, tending the land, doin real man stuff and not having time to focus on these frivolities',
          [(IMG + 'wk12-lumberjacks.webp', 'Two men in flannel shirts cutting up a fallen tree, one with an axe and one with a chainsaw.', 1000, 667),
           (IMG + 'wk12-second-tree.webp', 'Meme: an aide whispers to a man in a suit, captioned “Sir, a second tree has hit the ground.”', 1000, 667)], ''),
         ('Shain', 'Your cardiologist would only approve about 35 minutes of log sawing before getting after that turkey, Mark', [], ''),
         ('Potter', 'Shain always comes through. Except in FF points', [], '')],
    13: [('Shain', 'Here’s Trey grinding into the wee hours of the night on the weekly write up',
          [(IMG + 'wk13-write-up-grind.webp', 'A man in pajamas in bed at night working on three laptops while his wife sleeps beside him and a dog licks his foot.', 600, 1075)], ''),
         ('Potter', 'I would expect this from some that’s about to waivers themselves into the playoffs', [], ''),
         ('Shain', 'I lost all emotion a long time ago', [], ''),
         ('Potter', 'Waivers congratulations on making it to the finals if Wood doesn’t have Gibbs. You really waivers’d your way into another one. Like a Lamprey',
          [(IMG + 'wk13-lamprey.webp', 'A lamprey with a smiling man’s face edited into its round, toothed mouth.', 700, 883)], '')],
}

START, END = '<!-- texts-of-the-week -->', '<!-- /texts-of-the-week -->'

def msg(sender, text, imgs, note):
    body = html.escape(text, quote=False).replace('\n', '<br>')
    figs = ''
    if imgs:
        cls = 'tw-imgs two' if len(imgs) > 1 else 'tw-imgs'
        figs = '<div class="%s">%s</div>' % (cls, ''.join(
            '<img src="%s" alt="%s" width="%d" height="%d" loading="lazy" decoding="async">' % (s, html.escape(a), w, h)
            for s, a, w, h in imgs))
    return ('<div class="tw-msg"><p class="tw-who"><span class="mgr mgr-%s">%s</span>%s</p><div class="tw-bub">%s</div>%s</div>'
            % (MGR[sender], sender, ' <span class="tw-note">%s</span>' % note if note else '', body, figs))

def page(week, msgs):
    many = sum(len(t) for _, t, _, _ in msgs) > 900 or sum(bool(i) for _, _, i, _ in msgs) > 1
    return ('%s\n<article class="page tpl-texts tpl-w2">\n  <div class="page-body flow">\n'
            '    <p class="eyebrow">Week %d &middot; The group chat</p>\n    <h2 class="sec">Texts of the week</h2>\n'
            '    <div class="tw-chat%s">%s</div>\n  </div>\n</article>\n%s\n'
            % (START, week, ' cols2' if many else '', ''.join(msg(*m) for m in msgs), END))

manifest_path = ROOT / 'pages.json'
manifest = json.loads(manifest_path.read_text())
bumped = []
for week, msgs in TEXTS.items():
    f = ROOT / 'sections' / ('week-%02d.html' % week)
    s = f.read_text(encoding='utf-8')
    had = START in s
    s = re.sub(re.escape(START) + r'.*?' + re.escape(END) + r'\n?', '', s, flags=re.S).rstrip('\n') + '\n\n'
    f.write_text(s + page(week, msgs), encoding='utf-8')
    if not had:
        for sec in manifest['sections'] if isinstance(manifest, dict) and 'sections' in manifest else manifest:
            if isinstance(sec, dict) and sec.get('id') == 'week-%d' % week:
                sec['count'] += 1
                bumped.append(week)
if bumped:
    manifest_path.write_text(json.dumps(manifest, indent=1, ensure_ascii=True) + '\n')
print('texts pages written; counts bumped for weeks', bumped)
