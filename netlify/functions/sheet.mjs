// Serves one tab of the "Greenville Natives Stats and Records" Google Sheet
// to the site, from Netlify's CDN cache.
//
// Before this, every visit downloaded ten tabs straight from Google, several
// of them tens of thousands of rows wide, and the page showed nothing until
// the last one arrived. Here Netlify fetches a tab, keeps only the columns
// the site reads, and caches the result: visitors get a small, compressed
// copy from the nearest edge, and Google is asked again at most every few
// minutes (stale-while-revalidate keeps that refresh off the visitor's clock).
//
// The site falls back to reading Google directly if this endpoint fails, so
// a problem here slows the page down rather than breaking it.

const SHEET_ID = '1Ocy-T5q_4vBebcP7xmrymC1pEQ_D9O9vhzb-mntfpYw';

// Same normalisation as normalizeCsvHeader() in GN-site/index.html, so a
// column is kept whenever the page's getRowValue() could have matched it.
const norm = (s) => String(s ?? '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');

// Each tab the site reads. `gid` tabs are fetched by id and `names` tabs by
// name (first that returns rows wins), exactly as the page did before.
// `keep` lists the column labels the page's parse*Rows() functions look for;
// a tab without `keep` is small and is passed through whole.
const TABS = {
  yby: { gid: 2011731131 },
  playoffs: { gid: 881244753 },
  records: { gid: 166394726 },
  toc: { gid: 1298114778 },
  careerStats: { gid: 688037255 },
  regularSeason: {
    names: ['REGULAR SEASON', 'Regular Season', 'RegularSeason', 'Regular_Season'],
    keep: ['YEAR', 'Year', 'Week', 'TEAM', 'Team', 'Manager', 'POINTS FOR', 'PF', 'Points For',
      'W / L', 'WL', 'W/L', 'PA', 'DIFF', 'Diff', 'Opponent', 'OPPONENT'],
  },
  draft: {
    names: ['Draft', 'DRAFT'],
    keep: ['Year', 'Round_Pick', 'Round Pick', 'Round', 'Pick', 'Position', 'Postion', 'Tm', 'NFL Team',
      'TEAM', 'Team', 'Manager', 'Player', 'Fantasy Points', 'FantPt', 'VBD', 'PosRank', 'OvRank',
      'Keeper', 'keeper', 'KEEPER'],
  },
  yearly: {
    names: ['YEARLYPlayerStats', 'YEARLY PLAYER STATS', 'YearlyPlayerStats'],
    keep: ['Year', 'PlayerCleaned', 'Player', 'PPR', 'FantPt', 'Fantasy Points', 'PosRank', 'OvRank'],
  },
  weekly: {
    names: ['WEEKLYPLAYERStats&Projections', 'WEEKLYPLAYERStats', 'WeeklyPlayerStats&Projections'],
    keep: ['Year', 'Week', 'Manager', 'TEAM', 'Opponent', 'PlayerNoSuffix', 'PlayerCleaned', 'Player',
      'PlayerScore_Actual', 'Actual', 'Points', 'PlayerScore_Projected', 'Projected', 'Active/Bench',
      'Active_Bench', 'Roster_slot', 'PlayerRosterSlot', 'Player_Team_Pos', 'PlayerTeamPos'],
  },
  players: {
    names: ['PlayersList', 'Players List', 'PLAYERSLIST'],
    keep: ['Player', 'Team', 'PictureURL', 'Picture Url', 'Picture URL', 'J'],
    // If the tab loses its header row (a sort that included row 1, say),
    // Google treats the first player as the header and no column matches.
    // Fall back to the tab's fixed layout: B is the player, D the NFL team,
    // J the picture URL.
    byPosition: { B: 'Player', D: 'Team', J: 'PictureURL' },
    // Picture edits should show up quickly, and this tab is small enough to
    // fetch from Google on a visitor's clock now and then.
    cdnCache: 'public, durable, s-maxage=60, stale-while-revalidate=120',
  },
};

async function fetchGviz(query) {
  const url = 'https://docs.google.com/spreadsheets/d/' + SHEET_ID + '/gviz/tq?tqx=out:json&' + query;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Google returned ' + res.status);
  const text = await res.text();
  const match = text.match(/google\.visualization\.Query\.setResponse\(([\s\S]*)\)/);
  if (!match) throw new Error('Could not parse the sheet response');
  const json = JSON.parse(match[1]);
  if (json.status === 'error' || !json.table) throw new Error('Sheet query failed');
  return json.table;
}

// Turns a gviz table into { cols: [label...], rows: [[value...]] }, keeping
// only wanted columns, dropping the formatted copy of each value (the page
// only reads .v) and dropping rows with nothing in them.
function compactTable(table, keep) {
  const wanted = keep ? new Set(keep.map(norm).filter(Boolean)) : null;
  const idx = [];
  table.cols.forEach((c, i) => {
    const label = c.label;
    if (!label) return; // the page skips unlabelled columns too
    if (wanted && !wanted.has(norm(label))) return;
    idx.push(i);
  });
  const cols = idx.map((i) => table.cols[i].label);
  const rows = [];
  for (const r of table.rows || []) {
    const cells = r.c || [];
    let any = false;
    const out = idx.map((i) => {
      const cell = cells[i];
      const v = cell && cell.v !== null && cell.v !== undefined ? cell.v : null;
      if (v !== null && String(v).trim() !== '') any = true;
      return v;
    });
    if (any) rows.push(out);
  }
  return { cols, rows };
}

// Used when a tab's header row is missing: name the columns by their letter
// (gviz column ids are A, B, C...) and put the first row, which Google took
// for the header, back in as data.
function positionalTable(table, byPosition) {
  const cols = table.cols || [];
  const named = cols.map((c) => ({ ...c, label: byPosition[c.id] || '' }));
  const firstRow = { c: cols.map((c) => (c.label ? { v: c.label } : null)) };
  return { cols: named, rows: [firstRow, ...(table.rows || [])] };
}

function hasWantedColumn(table, keep) {
  const wanted = new Set(keep.map(norm).filter(Boolean));
  return (table.cols || []).some((c) => c.label && wanted.has(norm(c.label)) && norm(c.label) !== 'j');
}

async function loadTab(def) {
  if (def.gid) return fetchGviz('gid=' + def.gid);
  for (const name of def.names) {
    try {
      const table = await fetchGviz('headers=1&sheet=' + encodeURIComponent(name));
      if (table.rows && table.rows.length > 0) return table;
    } catch (_) {
      // try the next name
    }
  }
  throw new Error('No sheet tab found for: ' + def.names.join(', '));
}

export default async (req, context) => {
  const key = context.params.tab;
  const def = Object.prototype.hasOwnProperty.call(TABS, key) ? TABS[key] : null;
  if (!def) {
    return new Response('Unknown tab', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
  try {
    let table = await loadTab(def);
    if (def.byPosition && !hasWantedColumn(table, def.keep)) {
      console.warn('sheet ' + key + ': header row missing, reading columns by position');
      table = positionalTable(table, def.byPosition);
    }
    const data = compactTable(table, def.keep);
    return new Response(JSON.stringify(data), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        // Browsers re-check after a minute.
        'Cache-Control': 'public, max-age=60',
        // Netlify's CDN keeps it fresh for 5 minutes, then keeps serving the
        // cached copy for up to a week while it refreshes in the background.
        // Tabs can ask for a shorter window with `cdnCache`.
        'Netlify-CDN-Cache-Control': def.cdnCache || 'public, durable, s-maxage=300, stale-while-revalidate=604800',
      },
    });
  } catch (err) {
    console.error('sheet ' + key + ':', err);
    return new Response(JSON.stringify({ error: String(err.message || err) }), {
      status: 502,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }
};

export const config = {
  path: '/api/sheet/:tab',
  method: 'GET',
};
