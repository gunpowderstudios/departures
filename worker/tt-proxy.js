/* Tim's Timetable feed proxy (Cloudflare Worker "tt-proxy").
 * Passes GET requests for a fixed list of public feeds, caches good answers for a short time,
 * adds the TfL key (a Worker secret called TFL_KEY, never in this repo) and allows only timstimetable.com.
 * No logging, no cookies, no accounts. */
const ROUTES = {
  trainiac: { base: 'https://api.traini.ac/', ttl: 20 },
  tfl: { base: 'https://api.tfl.gov.uk/', ttl: 20, tfl: true },
  postcodes: { base: 'https://api.postcodes.io/', ttl: 86400 },
  photon: { base: 'https://photon.komoot.io/', ttl: 3600 },
  overpass: { base: 'https://overpass-api.de/api/interpreter', ttl: 1800, single: true }
};
const ORIGINS = ['https://timstimetable.com', 'https://www.timstimetable.com'];
function cors(req) {
  const o = req.headers.get('Origin');
  const h = { 'Vary': 'Origin' };
  if (o && (ORIGINS.includes(o) || /^http:\/\/localhost:\d+$/.test(o))) {
    h['Access-Control-Allow-Origin'] = o;
    h['Access-Control-Allow-Methods'] = 'GET, OPTIONS';
    h['Access-Control-Expose-Headers'] = 'Retry-After';
    h['Access-Control-Max-Age'] = '86400';
  }
  return h;
}
export default {
  async fetch(req, env) {
    const c = cors(req);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: c });
    if (req.method !== 'GET') return new Response('Method not allowed', { status: 405, headers: c });
    const u = new URL(req.url);
    if (u.pathname === '/') return new Response('tt-proxy ok', { headers: c });
    const parts = u.pathname.split('/').filter(Boolean);
    const r = ROUTES[parts[0]];
    if (!r) return new Response('Not found', { status: 404, headers: c });
    const o = req.headers.get('Origin');
    if (o && !c['Access-Control-Allow-Origin']) return new Response('Forbidden', { status: 403, headers: c });
    const rest = parts.slice(1).join('/');
    const target = new URL(r.single ? r.base : r.base + rest);
    u.searchParams.forEach((v, k) => { if (k !== 'app_key') target.searchParams.append(k, v); });
    if (r.tfl && env.TFL_KEY) target.searchParams.set('app_key', env.TFL_KEY);
    const upstream = await fetch(target.toString(), {
      headers: { 'Accept': 'application/json', 'User-Agent': 'TimsTimetable-proxy/1.0 (timstimetable.com)' },
      cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': r.ttl, '300-599': 0 } }
    });
    const h = new Headers(c);
    h.set('Content-Type', upstream.headers.get('Content-Type') || 'application/json');
    const ra = upstream.headers.get('Retry-After'); if (ra) h.set('Retry-After', ra);
    h.set('Cache-Control', upstream.ok ? 'public, max-age=' + Math.min(r.ttl, 60) : 'no-store');
    return new Response(upstream.body, { status: upstream.status, headers: h });
  }
};
