// Serves a player picture from our own origin: /api/img?u=<picture url>.
//
// The PlayersList tab links pictures hosted all over the web (eBay, Google
// image thumbnails, Amazon, card sites...). Many of those hosts refuse or
// break images when the request comes from a visitor's browser on another
// site (hotlink protection, referrer rules, content blockers, iOS Safari),
// so some players showed up as a blank card. Here Netlify fetches the picture
// server-side, with no referrer, and serves it from the same origin. Netlify's
// CDN then keeps a copy, so each picture is fetched from its host rarely.
//
// This is not an open proxy: it only fetches a URL that is currently written
// in the PlayersList tab of the league sheet, and only returns real raster
// images. The page falls back to the original URL if this endpoint fails.

const SHEET_ID = '1Ocy-T5q_4vBebcP7xmrymC1pEQ_D9O9vhzb-mntfpYw';
const TAB_NAMES = ['PlayersList', 'Players List', 'PLAYERSLIST'];

const ALLOWLIST_TTL_MS = 5 * 60 * 1000;
const RELOAD_MIN_MS = 20 * 1000;
const FETCH_TIMEOUT_MS = 10000;
const MAX_BYTES = 8 * 1024 * 1024;

let allowed = null; // Set of picture URLs from the sheet
let allowedAt = 0;
let allowedLoading = null;

async function fetchTab(name) {
  const url = 'https://docs.google.com/spreadsheets/d/' + SHEET_ID +
    '/gviz/tq?tqx=out:json&headers=1&sheet=' + encodeURIComponent(name);
  const res = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (!res.ok) throw new Error('Google returned ' + res.status);
  const text = await res.text();
  const match = text.match(/google\.visualization\.Query\.setResponse\(([\s\S]*)\)/);
  if (!match) throw new Error('Could not parse the sheet response');
  const json = JSON.parse(match[1]);
  if (json.status === 'error' || !json.table) throw new Error('Sheet query failed');
  return json.table;
}

async function loadAllowed() {
  for (const name of TAB_NAMES) {
    try {
      const table = await fetchTab(name);
      const urls = new Set();
      // Without a header row, Google reads the first player's row as labels.
      for (const c of table.cols || []) {
        const v = typeof c.label === 'string' ? c.label.trim() : '';
        if (/^https?:\/\//i.test(v)) urls.add(v);
      }
      for (const r of table.rows || []) {
        for (const cell of r.c || []) {
          const v = cell && typeof cell.v === 'string' ? cell.v.trim() : '';
          if (/^https?:\/\//i.test(v)) urls.add(v);
        }
      }
      if (urls.size) return urls;
    } catch (_) {
      // try the next tab name
    }
  }
  throw new Error('Could not read the PlayersList tab');
}

async function getAllowed(force) {
  if (!force && allowed && Date.now() - allowedAt < ALLOWLIST_TTL_MS) return allowed;
  if (!allowedLoading) {
    allowedLoading = loadAllowed()
      .then((set) => { allowed = set; allowedAt = Date.now(); return set; })
      .finally(() => { allowedLoading = null; });
  }
  try {
    return await allowedLoading;
  } catch (err) {
    if (allowed) return allowed; // stale list beats no list
    throw err;
  }
}

// Raster formats only (never SVG, which can carry script). Used when a host
// labels an image as application/octet-stream or similar.
function sniffImageType(b) {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b.length > 6 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return 'image/gif';
  if (b.length > 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
      b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
  if (b.length > 12 && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70 &&
      /^(avif|avis)$/.test(String.fromCharCode(b[8], b[9], b[10], b[11]))) return 'image/avif';
  return '';
}

const RASTER = /^image\/(jpeg|jpg|png|gif|webp|avif|bmp)$/i;

function fail(status, message) {
  return new Response(message, {
    status,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      // Short, so a host that was down for a minute isn't remembered for long.
      'Cache-Control': 'public, max-age=60',
      'Netlify-CDN-Cache-Control': 'public, s-maxage=60',
    },
  });
}

export default async (req) => {
  const target = new URL(req.url).searchParams.get('u') || '';
  if (!/^https?:\/\//i.test(target) || target.length > 2048) return fail(400, 'Bad picture URL');

  let list;
  try {
    list = await getAllowed();
  } catch (err) {
    console.error('img: allowlist unavailable:', err);
    return new Response('Picture list unavailable', {
      status: 502,
      headers: { 'Cache-Control': 'no-store' },
    });
  }
  // A URL just pasted into the sheet won't be in a list read minutes ago:
  // re-read the sheet once (at most every 20 seconds) before refusing it.
  if (!list.has(target.trim()) && Date.now() - allowedAt > RELOAD_MIN_MS) {
    try { list = await getAllowed(true); } catch (_) { /* keep the list we have */ }
  }
  if (!list.has(target.trim())) return fail(404, 'Not a known player picture');

  let upstream;
  try {
    upstream = await fetch(target, {
      redirect: 'follow',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: {
        // Some hosts turn away requests that don't look like a browser.
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
        'Accept': 'image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8',
      },
    });
  } catch (err) {
    console.error('img: fetch failed for ' + target + ':', err && err.message);
    return fail(502, 'Picture host did not answer');
  }
  if (!upstream.ok) return fail(404, 'Picture host returned ' + upstream.status);

  const declared = Number(upstream.headers.get('content-length') || 0);
  if (declared > MAX_BYTES) return fail(502, 'Picture too large');
  const bytes = new Uint8Array(await upstream.arrayBuffer());
  if (bytes.length > MAX_BYTES || bytes.length === 0) return fail(502, 'Picture too large or empty');

  let type = (upstream.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (!RASTER.test(type)) type = sniffImageType(bytes);
  if (!type) return fail(502, 'Not an image');

  return new Response(bytes, {
    headers: {
      'Content-Type': type,
      'X-Content-Type-Options': 'nosniff',
      // Browsers keep it a day; the CDN keeps it a month, and refreshes in
      // the background after that rather than making a visitor wait.
      'Cache-Control': 'public, max-age=86400',
      'Netlify-CDN-Cache-Control': 'public, durable, s-maxage=2592000, stale-while-revalidate=604800',
    },
  });
};

export const config = {
  path: '/api/img',
  method: 'GET',
};
