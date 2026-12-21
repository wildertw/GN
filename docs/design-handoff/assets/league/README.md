# League batch (ChatGPT C2): ACCEPTED AS-IS by the user and installed in the site

`tools/trophy_assets.py qa`: all 5 FAIL the style bible: 21-27 main colors (limit 18), plus the champion is 552 px (the keyed limit is 720, so that is only a resize).
What is wrong: glossy gradients, wood-grain texture, soft highlights. The bible wants one base + one hard shadow + one cream highlight per color.
What is right: identity (wood football trophy on stepped base, crown with green gem, golden football, gold-seat toilet, lightning medal), blank plates, transparent background.
Sizes received are small (crown 290 px, golden football 159, weekly-high 118). They work at cabinet scale; larger is safer for retina.

`_test-raw-vs-posterized-in-cody.png`: left = raw art in the Cody v2 locker, right = my 14-color posterize. Raw looks richer; posterize looks muddy. Neither is truly flat, so a redraw is the right fix.
