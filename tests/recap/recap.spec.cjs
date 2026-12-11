// Run: node tests/recap/recap.spec.cjs
// Serves GN-site statically and drives the magazine with Playwright.
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '../../GN-site');
const TOTAL = JSON.parse(fs.readFileSync(path.join(ROOT, 'recap/pages.json'), 'utf8')).sections.reduce((a, s) => a + (s.count || 1), 0);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.svg': 'image/svg+xml' };

function serve() {
  return new Promise(res => {
    const s = http.createServer((req, rsp) => {
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p);
      if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rsp.writeHead(404); return rsp.end(); }
      rsp.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(rsp);
    }).listen(0, () => res(s));
  });
}

const results = [];
async function test(name, fn) {
  try { await fn(); results.push([true, name]); console.log('  ok   ' + name); }
  catch (e) { results.push([false, name]); console.log('  FAIL ' + name + '\n       ' + (e.message || e).split('\n')[0]); }
}

(async () => {
  const server = await serve();
  const base = `http://localhost:${server.address().port}/recap/`;
  const browser = await chromium.launch();
  const errors = [];

  async function open(hash, opts = {}) {
    const ctx = await browser.newContext({
      viewport: { width: opts.w || 1400, height: opts.h || 900 },
      reducedMotion: opts.reduced ? 'reduce' : 'no-preference',
      hasTouch: !!opts.touch,
    });
    await ctx.route(/\/(statmuse|nflcdn|logocdn)\//, r => r.abort());
    if (opts.block) await ctx.route(opts.block, r => r.fulfill({ status: 404, body: '' }));
    if (opts.scroll) await ctx.addInitScript(() => localStorage.setItem('recap-mode', 'scroll'));
    else await ctx.addInitScript(() => localStorage.setItem('recap-mode', 'page'));
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await page.goto(base + (hash || ''));
    await page.waitForFunction(() => window.Recap && window.Recap.ready);
    return { page, ctx };
  }
  const cur = p => p.evaluate(() => Recap.current());
  const shown = p => p.evaluate(() => [...document.querySelectorAll('#book .page[data-n]')].map(e => +e.dataset.n));
  const settle = p => p.waitForTimeout(450);

  // ---------- Task 1 ----------
  await test('total matches the manifest', async () => {
    const { page, ctx } = await open();
    assert.strictEqual(await page.evaluate(() => Recap.total), TOTAL);
    assert.strictEqual(await page.locator('#totalPages').innerText(), String(TOTAL));
    await ctx.close();
  });
  await test('#/page/57 goes to 57 (page mode shows 56-57, current 56)', async () => {
    const { page, ctx } = await open('#/page/57');
    await settle(page);
    assert.deepStrictEqual(await shown(page), [56, 57]);
    assert.strictEqual(await cur(page), 56);
    await ctx.close();
  });
  await test('texts picture taps open full size; arrows stay put; Escape closes', async () => {
    const { page, ctx } = await open('#/page/101');
    await settle(page);
    const before = await cur(page);
    const thumb = page.locator('.page:not([hidden]) a.tw-zoom').first();
    const href = await thumb.getAttribute('href');
    await thumb.click();
    const dlg = page.locator('dialog.zoom');
    await dlg.waitFor({ state: 'visible' });
    assert.ok((await dlg.locator('img').getAttribute('src')).endsWith(href.split('/').pop()));
    assert.ok((await dlg.locator('img').getAttribute('alt')).length > 10, 'enlarged picture keeps its description');
    await page.keyboard.press('ArrowRight');
    assert.strictEqual(await cur(page), before, 'page did not turn behind the picture');
    await page.keyboard.press('Escape');
    await dlg.waitFor({ state: 'hidden' });
    assert.ok(await page.evaluate(() => document.activeElement.classList.contains('tw-zoom')), 'focus returns to the thumbnail');
    await thumb.click();
    await dlg.waitFor({ state: 'visible' });
    await page.locator('.zoom-close').click();
    await dlg.waitFor({ state: 'hidden' });
    await ctx.close();
  });
  await test('#/week-1 goes to first Week 1 page', async () => {
    const { page, ctx } = await open('#/week-1');
    const start = await page.evaluate(() => Recap.pages.find(p => p.sectionId === 'week-1').n);
    await settle(page);
    assert.ok((await shown(page)).includes(start));
    await ctx.close();
  });
  for (const bad of ['#/page/999', '#/page/abc', '#/page/0', '#/nonsense']) {
    await test(`${bad} falls back to page 1`, async () => {
      const { page, ctx } = await open(bad);
      await settle(page);
      assert.strictEqual(await cur(page), 1);
      assert.deepStrictEqual(await shown(page), [1]);
      await ctx.close();
    });
  }
  await test('unbuilt page shows Coming soon', async () => {
    const { page, ctx } = await open('#/playoffs');
    await settle(page);
    assert.ok(/Coming soon/i.test(await page.locator('#book').innerText()));
    await ctx.close();
  });

  // ---------- Task 2 ----------
  await test('cover and last page are single; 4 pairs with 5', async () => {
    let { page, ctx } = await open('#/page/1'); await settle(page); assert.deepStrictEqual(await shown(page), [1]); await ctx.close();
    ({ page, ctx } = await open('#/page/' + TOTAL)); await settle(page); assert.deepStrictEqual(await shown(page), [TOTAL]); await ctx.close();
    ({ page, ctx } = await open('#/page/5')); await settle(page);
    assert.deepStrictEqual(await shown(page), [4, 5]); assert.strictEqual(await cur(page), 4); await ctx.close();
  });
  await test('phone width shows exactly one page', async () => {
    const { page, ctx } = await open('#/page/5', { w: 420, h: 800 });
    await settle(page);
    assert.deepStrictEqual(await shown(page), [5]);
    await ctx.close();
  });
  await test('arrow keys move by one spread', async () => {
    const { page, ctx } = await open('#/page/4');
    await settle(page);
    await page.keyboard.press('ArrowRight'); await settle(page);
    assert.deepStrictEqual(await shown(page), [6, 7]);
    await page.keyboard.press('ArrowLeft'); await settle(page);
    assert.deepStrictEqual(await shown(page), [4, 5]);
    await ctx.close();
  });
  await test('swipe left advances', async () => {
    const { page, ctx } = await open('#/page/4', { w: 420, h: 800, touch: true });
    await settle(page);
    await page.evaluate(() => {
      const st = document.getElementById('stage');
      const mk = (t, x) => new TouchEvent(t, { bubbles: true, changedTouches: [new Touch({ identifier: 1, target: st, clientX: x, clientY: 300 })], touches: t === 'touchend' ? [] : [new Touch({ identifier: 1, target: st, clientX: x, clientY: 300 })] });
      st.dispatchEvent(mk('touchstart', 300)); st.dispatchEvent(mk('touchend', 100));
    });
    await settle(page);
    assert.deepStrictEqual(await shown(page), [5]);
    await ctx.close();
  });
  await test('resize desktop -> phone keeps the page', async () => {
    const { page, ctx } = await open('#/page/57');
    await settle(page);
    await page.setViewportSize({ width: 420, height: 800 }); await settle(page);
    assert.deepStrictEqual(await shown(page), [56]);
    await page.setViewportSize({ width: 1400, height: 900 }); await settle(page);
    assert.deepStrictEqual(await shown(page), [56, 57]);
    await ctx.close();
  });

  // ---------- Task 3 ----------
  await test('scroll mode: one equal slot per page, goTo(57), mount bound', async () => {
    const { page, ctx } = await open('', { scroll: true });
    const info = await page.evaluate(() => {
      const s = [...document.querySelectorAll('#scroll .slot')];
      return { n: s.length, same: new Set(s.map(e => e.offsetHeight)).size };
    });
    assert.strictEqual(info.n, TOTAL); assert.strictEqual(info.same, 1);
    await page.evaluate(() => Recap.goTo(57)); await settle(page);
    assert.strictEqual(await cur(page), 57);
    const mounted = await page.evaluate(() => document.querySelectorAll('#scroll .page[data-n]').length);
    assert.ok(mounted <= 14 && mounted >= 1, 'mounted=' + mounted);
    await ctx.close();
  });
  await test('mode toggle keeps position (page -> scroll -> page)', async () => {
    const { page, ctx } = await open('#/page/57');
    await settle(page);
    await page.click('#modeBtn'); await settle(page);
    assert.strictEqual(await page.evaluate(() => Recap.mode()), 'scroll');
    assert.ok(Math.abs((await cur(page)) - 57) <= 1);
    await page.click('#modeBtn'); await settle(page);
    assert.strictEqual(await page.evaluate(() => Recap.mode()), 'page');
    assert.ok((await shown(page)).some(n => n >= 56 && n <= 57));
    await ctx.close();
  });
  await test('rapid navigation leaves no duplicates / stale pages', async () => {
    const { page, ctx } = await open('#/page/2');
    for (let i = 0; i < 20; i++) await page.keyboard.press('ArrowRight');
    for (let i = 0; i < 3; i++) { await page.click('#modeBtn'); }
    await settle(page); await settle(page);
    const n = await page.evaluate(() => {
      const els = [...document.querySelectorAll('.page[data-n]')].map(e => e.dataset.n);
      return { len: els.length, uniq: new Set(els).size };
    });
    assert.strictEqual(n.len, n.uniq, 'duplicates');
    assert.ok(n.len <= 14);
    await ctx.close();
  });

  // ---------- Task 4 ----------
  await test('contents drawer lists sections and navigates', async () => {
    const { page, ctx } = await open();
    await page.click('#tocBtn');
    const href = await page.locator('#toc a', { hasText: 'Week 1' }).first().getAttribute('href');
    assert.strictEqual(href, '#/week-1');
    await page.locator('#toc a', { hasText: 'Week 1' }).first().click(); await settle(page);
    const start = await page.evaluate(() => Recap.pages.find(p => p.sectionId === 'week-1').n);
    assert.ok((await shown(page)).includes(start));
    assert.strictEqual(await page.locator('#toc a', { hasText: /Advertisement/ }).count(), 0);
    await ctx.close();
  });
  await test('jump box clamps / ignores bad input', async () => {
    const { page, ctx } = await open();
    await page.fill('#jump', '57'); await page.press('#jump', 'Enter'); await settle(page);
    assert.ok([56, 57].includes(await cur(page)));
    await page.fill('#jump', '999'); await page.press('#jump', 'Enter'); await settle(page);
    assert.strictEqual(await cur(page), TOTAL);
    await page.fill('#jump', ''); await page.press('#jump', 'Enter'); await settle(page);
    assert.strictEqual(await cur(page), TOTAL);
    await ctx.close();
  });
  await test('live region announces page', async () => {
    const { page, ctx } = await open('#/page/57'); await settle(page);
    assert.ok(new RegExp('Page 56.*of ' + TOTAL).test(await page.locator('#live').innerText()));
    await ctx.close();
  });
  await test('reduced motion: no turn animation class', async () => {
    const { page, ctx } = await open('#/page/4', { reduced: true }); await settle(page);
    await page.keyboard.press('ArrowRight');
    assert.strictEqual(await page.locator('#book.turn-next, #book.turn-prev').count(), 0);
    await ctx.close();
  });
  await test('failed fragment fetch falls back to placeholder, nav still works', async () => {
    const { page, ctx } = await open('#/week-1', { block: /sections\/week-01\.html/ });
    await settle(page);
    assert.ok(/Coming soon/i.test(await page.locator('#book').innerText()));
    await page.keyboard.press('ArrowRight'); await settle(page);
    assert.ok((await shown(page)).length >= 1);
    await ctx.close();
  });

  // ---------- Task 5 ----------
  await test('cover + contents page', async () => {
    let { page, ctx } = await open('#/page/1');
    assert.ok(/2026\s+Season\s+Recap/i.test(await page.locator('#book').innerText()));
    await ctx.close();
    ({ page, ctx } = await open('#/page/2')); await settle(page);
    const link = page.locator('#book [data-fill="contents"] a', { hasText: 'Week 1' }).first();
    assert.strictEqual(await link.getAttribute('href'), '#/week-1');
    await link.click(); await settle(page);
    const start = await page.evaluate(() => Recap.pages.find(p => p.sectionId === 'week-1').n);
    assert.ok((await shown(page)).includes(start));
    await ctx.close();
  });

  // ---------- Tasks 6+: finished weeks ----------
  const WEEKS = [
    { id: 'week-1', n: 6, must: ['Hardee Sets the Standard', '170.2', '155.8', '135.3', '109.2', '107.1', '104.9', '96.5', '88.7', '86.2', '72.3', 'Rectangle Pizza Friday', 'The Fruit Cup', 'Caleb Williams', 'Keeper foundations pay off'] },
    { id: 'week-2', n: 5, must: ['“Slop drop” was an understatement', 'Used Sedan', '130.6', '127.6', '58.8', '61.4%', '264.7', 'Tier 1: Front row', 'Tier 4: Bring a trailer', 'Chrysler 300 With a Bentley Grille', 'Chevy Cavalier, Parts Only', 'Power rankings after Week 2'] },
    { id: 'week-3', n: 5, must: ['Theme Park Rides', '156.1', '67.2', '124.5', '107.5', 'Power rankings after Week 3', 'Launched Roller Coaster', 'Pedal-Powered Aerial Cars', 'The back lot', '61.9 percent'] },
    { id: 'week-4', n: 6, must: ['Mascot Power Rankings', 'Nobody ordered this', '160.7', '109.4', 'Colonel Sanders', 'The Arby’s Oven Mitt', 'Best four-week starts, all time', 'How often teams made it', 'The way back from 0'] },
    { id: 'week-5', n: 6, must: ['The Heavyweight', 'UNDISPUTED 2010', 'Brock Lesnar', 'Stefan Struve', '178.9', '723.2', 'Right leg hospital', 'Most points through five weeks, all time', 'Top 10 single-game scores', 'All-time head-to-head win streaks', 'Active streaks through Week 5', 'We have not played yet'] },
    { id: 'week-6', n: 6, must: ['Songs of the', '17 Seasons. 10 Managers.', 'Mrs. Robinson', 'Paint It Black', 'At Last', '837.1', '133.1', 'league-leading 22nd career head-to-head win', 'The End', 'check your lineups before kickoff'], cut: ['Week 7:', 'But Week 7 brings', 'Season to date'] },
    { id: 'week-7', n: 9, must: ['Potter, therefor, is a homosexual', 'Hud-astrophe', 'WWF &gt; WCW'.replace('&gt;', '>'), 'Started a player ruled out before kickoff', 'Starters who scored 0 or worse', 'Week 7 final', '115.6', '86.2', 'Caddy Bowl watch', 'The tag team ladder', 'Swanton Bomb', 'Goat trotted off', 'DAMN!', 'The road to the final four', 'Caddy Bowl odds', 'The draft, revisited', 'Quentin Johnston'], cut: ['Week 7 awards', 'Ass Kicking Award', 'Week 8 previews', 'How the odds were calculated', 'Week 8 preview'] },
    { id: 'week-8', n: 7, must: ['As Seen on', 'three easy payments of $19.95', 'Operators are standing by. The playoffs aren’t.', 'The product lineup', 'Bowflex', 'Potty Putter', '1,072.5', 'Week 8 recap', 'Standings and the playoff picture', 'The road to the final four', 'Caddy Bowl odds', 'cannot return a shitty fantasy football season'], cut: ['Week 8 awards', 'Week 9 matchup preview', 'How the odds were calculated', 'Potter gets the next workout', 'Hud comes calling in Week 9', 'Week 9 preview'] },
    { id: 'week-9', n: 5, must: ['The Will Ferrell', 'kind of a big deal', 'The casting call', 'Anchorman', 'Zoolander', '316.0 points, the third-highest-scoring regular-season matchup', 'brainwash a male model', 'Week 9 recap', 'Buzzer Beater'], cut: ['Week 10 preview', 'Next week brings', 'Potter awaits in Week 10', 'Potter gets E in Week 10', 'next opponent is Trey', 'The Taylor Bowl is next', 'Another loss against Hud', 'Another victory against Galt'] },
    { id: 'week-10', n: 7, must: ['The Villains', 'Taylor Bowl, 169–57.6', 'Hermania Bot', 'Lord Farquaad? More like', 'Two wins clinch', 'Opponents’ best weeks', 'record-setting 2015 season', 'a league record Shain might be willing to surrender'], cut: ['Week 11 previews', 'Now Rex arrives with an identical', 'Now he gets Hud'] },
  { id: 'week-11', n: 5, must: ['Roll the tape', 'Hermania Bot opens the record book', 'I will always love you', 'Historical top five and bottom five', 'Clod still owns the RB1 record', 'Keep the Faith', 'Week 11 results'], cut: ['Week 12 previews', 'Hud leads 15–12', 'I won the first one'] },
  { id: 'week-12', n: 10, must: ['Shain always comes through. Except in FF points', 'It’s officially December, boys', 'The naughty and nice list', 'I lived with Taylor for many, many years', 'Career Double-Up Victories', 'Somebody get this man a fucking Turbo Man', 'If the Playoffs Started Today', 'Merry Christmas to all, and may your team not suck', 'Yippee-ki-yay, Taylor motherfucker'], cut: ['Week 13 previews', 'Ricky Bobby Award', 'Potter is the next filthy animal', 'Git-R-Done against Waivers', 'ruin Hud’s fucking Christmas', 'John McClane now gets Ernest'] },
  { id: 'week-13', n: 5, must: ['after 13 weeks of football, the cut has officially been made', 'Clod and Shain could score 400 points apiece', 'Beating Potter in the playoffs.', 'Like a Lamprey', 'Good luck to everybody still playing for something.', 'Mario Golf has a pretty good single-player mode'], cut: ['The Final Four', 'Semifinal No. 1', 'From the Green Jacket to the White Jumpsuit', 'The Last Three Rounds'] },
    { id: 'caddy-bowl', n: 8, must: ['That history supposedly began in 2014 with “The Maddy.”', 'Lou Reed’s “Perfect Day”', 'There are no recordings, no credible witnesses', 'introduced the Caddy Punishment', 'The other gets to carry his golf bag.', 'Lose that game, and there are no excuses left.', 'the bag.'], cut: [] },
    { id: 'teams', n: 20, must: ['The Teams', 'Dirty Mike and the Boys', 'One Win Short, Again', '72–45', '1,491.3', 'CeeDee Lamb', '109.6 more than a typical WR starter', 'For a man literally named Waivers', 'Mario Golf has a pretty good single-player mode', 'Owned by Potter, 11–16', '123–109', 'Luigi Finds His Clubs', 'What Chane?', 'From the Title Game to the Clubhouse', 'Still tRyan', 'The Spoiler', 'Justin the tool man Taylor', 'Then the lefty got his clubs back', 'Then today was a good day', 'knocked me out of first place', 'Ja’Marr Chase', '2017, 2020, 2021, 2023', '’11 Wk 4 vs Hud', '’14 3rd place vs Trey', '’24 Wk 11 vs Ian', '’23 Wk 3 vs Lee'], cut: [] },
  ];
  for (const wk of WEEKS) {
    await test(`${wk.id}: ${wk.n} pages, no overflow, key content, nothing cut-list`, async () => {
      const { page, ctx } = await open('', { scroll: true });
      const info = await page.evaluate(async (id) => {
        const w = Recap.pages.filter(p => p.sectionId === id);
        const out = { n: w.length, bad: [], text: '', heads: [] };
        for (const p of w) {
          const el = await Recap.mountForTest(p.n);
          const body = el.querySelector('.page-body');
          if (!body) { out.bad.push(p.n + ':nobody'); continue; }
          // Measure with every photo loaded: a late image can push text out of a column.
          await Promise.all([...el.querySelectorAll('img')].map(i => { i.loading = 'eager'; return i.decode().catch(() => {}); }));
          await new Promise(r => requestAnimationFrame(r));
          for (const c of body.querySelectorAll('.body.cols')) {
            if (c.scrollWidth > c.clientWidth + 1 || c.scrollHeight > c.clientHeight + 1) out.bad.push(p.n + ' clipped column');
          }
          if (body.scrollHeight > body.clientHeight + 1 || body.scrollWidth > body.clientWidth + 1) out.bad.push(p.n + ` ${body.scrollWidth}x${body.scrollHeight} > ${body.clientWidth}x${body.clientHeight}`);
          out.text += el.innerText + '\n';
          out.heads.push(...[...el.querySelectorAll('.item h3')].map(h => h.innerText.trim()));
        }
        return out;
      }, wk.id);
      assert.strictEqual(info.n, wk.n);
      assert.deepStrictEqual(info.bad, [], 'overflow: ' + info.bad.join('; '));
      for (const s of wk.must) assert.ok(info.text.includes(s), 'missing ' + s);
      for (const s of ['Superlatives', 'starting nine', 'Bench watch', 'matchup previews', 'Next Up', ...(wk.cut || [])])
        assert.ok(!new RegExp(s, 'i').test(info.text), 'should be cut: ' + s);
      assert.strictEqual(new Set(info.heads).size, info.heads.length, 'duplicate manager entries');
      await ctx.close();
    });
  }

  assert.deepStrictEqual(errors, [], 'console/page errors: ' + errors.join(' | '));
  await browser.close(); server.close();
  const failed = results.filter(r => !r[0]).length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
