/* Optional stop-board requires TRANSPORT_APP_ID and TRANSPORT_APP_KEY as Worker
 * secrets and ENABLE_NEXTBUSES=yes. Before enabling on a public deployment,
 * set provider usage limits and edge rate limits. Never put secrets in Pages. */
/* Tim's Timetable feed proxy (Cloudflare Worker "tt-proxy").
 * Passes GET requests for a fixed list of public feeds, caches good answers for a short time,
 * adds the TfL key (secret TFL_KEY) and the Bus Open Data key (secret BODS_KEY, or BOD_KEY) - never in this repo - and allows only timstimetable.com.
 * No application logging, cookies or accounts. CORS is not authentication: non-browser
 * LED clients are supported, so configure the required edge rate-limit binding before enabling private feed keys. */
const ROUTES = {
  trainiac: { base: 'https://api.traini.ac/', ttl: 20, path: /^v1\/(?:stations|departures\/[^/]+|journey\/[^/]+\/[^/]+)\/?$/ },
  tfl: { base: 'https://api.tfl.gov.uk/', ttl: 10, tfl: true, path: /^(?:StopPoint(?:\/[^/]+(?:\/Arrivals)?)?|Line\/[^/]+\/(?:StopPoints|Timetable\/[^/]+|Route\/Sequence\/(?:inbound|outbound))|Line\/Mode\/[^/]+\/Status|Journey\/JourneyResults\/[^/]+\/to\/[^/]+)\/?$/ },
  postcodes: { base: 'https://api.postcodes.io/', ttl: 86400, path: /^(?:postcodes|outcodes)\/[^/]+(?:\/autocomplete)?\/?$/ },
  photon: { base: 'https://photon.komoot.io/', ttl: 3600, path: /^api\/?$/ },
  overpass: { base: 'https://overpass-api.de/api/interpreter', ttl: 1800, single: true }
};
const ORIGINS = ['https://timstimetable.com', 'https://www.timstimetable.com'];
function cors(req) {
  const o = req.headers.get('Origin');
  const h = { 'Vary': 'Origin' };
  if (o && (ORIGINS.includes(o) || /^http:\/\/localhost:\d+$/.test(o))) {
    h['Access-Control-Allow-Origin'] = o;
    h['Access-Control-Allow-Methods'] = 'GET, OPTIONS';
    h['Access-Control-Expose-Headers'] = 'Retry-After, Age, Date, X-TT-Server-Time';
    h['Access-Control-Max-Age'] = '86400';
  }
  return h;
}
const json = (o, c, ttl, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...c, 'Content-Type': 'application/json', 'X-TT-Server-Time': String(Date.now()), 'Cache-Control': status >= 400 || ttl < 300 ? 'no-store' : 'public, max-age=' + Math.min(ttl, 60) } });
const error = (message, c, status, retry) => json({error: message}, retry ? {...c, 'Retry-After': retry} : c, 0, status);
// A provider that is slow or unreachable must not leave a kiosk waiting indefinitely.
async function boundedFetch(url, options, ms = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try { return await fetch(url, {...options, signal: controller.signal}); }
  finally { clearTimeout(timer); }
}
function upstreamError(response, c) {
  return error('Upstream HTTP ' + response.status, c, response.status, response.headers.get('Retry-After'));
}
function targetFor(route, segments, params) {
  let rest = segments.join('/');
  if (route.single ? segments.length !== 0 : !route.path.test(rest)) return null;
  for (const part of segments) {
    let decoded;
    try { decoded = decodeURIComponent(part); } catch (_) { return null; }
    if (decoded === '.' || decoded === '..' || /[\\/\u0000-\u001f]/.test(decoded)) return null;
  }
  if (route.base === 'https://api.postcodes.io/' && segments.length===2 && segments[0]==='postcodes') {
    const pc = decodeURIComponent(segments[1]).replace(/\s+/g,'').toUpperCase();
    if (/^(?:[A-Z]{1,2}\d[A-Z\d]?\d[A-Z]{2}|GIR0AA)$/.test(pc)) rest = 'postcodes/'+encodeURIComponent(pc.slice(0,-3)+' '+pc.slice(-3));
  }
  // Canonical query ordering shares the cache for equivalent requests, without
  // treating different stations, stops or coordinates as interchangeable.
  const target = new URL(route.single ? route.base : route.base + rest);
  const seen = new Set();
  for (const [k, v] of params) {
    if (/^(?:app_key|app_id|api_key|key|token)$/i.test(k)) continue;
    if (seen.has(k)) return null;
    seen.add(k);
    target.searchParams.append(k, v);
  }
  if (route.single && (!target.searchParams.has('data') || !/^\[out:json\]/.test(target.searchParams.get('data')))) return null;
  target.searchParams.sort();
  return target;
}
function ttlFor(route, rest) {
  if (!route.tfl) return route.ttl;
  if (/\/Route\/Sequence\/|\/StopPoints|\/Timetable\//.test(rest)) return 600;
  if (/^StopPoint(?:\/[^/]+)?\/?$/.test(rest)) return 300;
  return route.ttl;
}
const tag = (seg, t) => { const m = seg.match(new RegExp('<(?:\\w+:)?' + t + '>([^<]*)</(?:\\w+:)?' + t + '>')); return m ? m[1] : ''; };
/* Live bus positions (England) from the Bus Open Data Service, SIRI-VM, as small JSON. Positions only, not stop times. */
async function buses(u, req, env, c) {
  const key = env.BODS_KEY || env.BOD_KEY;
  if (!key) return error('not configured', c, 503);
  const b = (u.searchParams.get('bbox') || '').split(',').map(Number);
  if (b.length !== 4 || b.some(isNaN)) return error('bad bbox', c, 400);
  const [x0, y0, x1, y1] = b;
  if (x0 < -8.7 || x1 > 2 || y0 < 49.8 || y1 > 60.9 || x1 - x0 > 0.08 || y1 - y0 > 0.06 || x1 <= x0 || y1 <= y0) return error('bbox out of range', c, 400);
  const url = 'https://data.bus-data.dft.gov.uk/api/v1/datafeed/?boundingBox=' + [x0, y0, x1, y1].join(',') + '&api_key=' + encodeURIComponent(key);
  const up = await boundedFetch(url, { cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 15, '300-599': 0 } } });
  if (!up.ok) return upstreamError(up, c);
  const xml = await up.text();
  const out = [];
  (xml.match(/<VehicleActivity>[\s\S]*?<\/VehicleActivity>/g) || []).forEach(seg => {
    const lat = parseFloat(tag(seg, 'Latitude')), lon = parseFloat(tag(seg, 'Longitude'));
    if (isNaN(lat) || isNaN(lon)) return;
    const br = parseFloat(tag(seg, 'Bearing'));
    out.push({ id: tag(seg, 'VehicleRef'), line: tag(seg, 'PublishedLineName') || tag(seg, 'LineRef'), dest: tag(seg, 'DestinationName'), from: tag(seg, 'OriginName'), op: tag(seg, 'OperatorRef'), dir: tag(seg, 'DirectionRef'), lat, lon, bearing: isNaN(br) ? null : br, at: tag(seg, 'RecordedAtTime') });
  });
  return json({ generated: new Date().toISOString(), buses: out.slice(0, 150) }, c, 15);
}
// Optional NextBuses. No automatic polling or client-provided credentials.
async function stopBoard(u,env,c){
 const code=u.pathname.split('/')[2]||'';
 if(!/^[0-9]{3}[a-z0-9]{4,16}$/i.test(code))return error('Invalid stop',c,400);
 if(env.ENABLE_NEXTBUSES!=='yes'||!env.TRANSPORT_APP_ID||!env.TRANSPORT_APP_KEY)return json({enabled:false},c,0);
 const response=await boundedFetch('https://transportapi.com/v3/uk/bus/stop/'+code+'/live.json?group=no&nextbuses=yes&limit=12',{
 headers:{'X-App-Id':env.TRANSPORT_APP_ID,'X-App-Key':env.TRANSPORT_APP_KEY,Accept:'application/json'},cf:{cacheEverything:true,cacheTtlByStatus:{'200':30,'400-599':0}}});
 if(!response.ok)return upstreamError(response,c);
 const body=await response.json(),all=body.departures&&body.departures.all;
 if(!Array.isArray(all))return error('No stop feed',c,502);
 const seen=new Set(),rows=[];
 for(const x of all){
  const line=x.line||x.line_name, dest=x.direction||x.destination_name, planned=x.aimed_departure_time, expected=x.expected_departure_time;
  if(!line||!dest||!(planned||expected))continue;
  const id=JSON.stringify([line,dest,planned||expected,x.date,x.operator,x.vehicle_journey_id]);
  if(seen.has(id))continue;seen.add(id);
  rows.push({line,dest,scheduled:planned||null,forecast:expected||null,date:x.date||x.aimed_departure_date||'',quality:expected?'prediction':'scheduled'});
 }
 return json({enabled:true,rows:rows.slice(0,12)},c,30);
}
export default {
  async fetch(req, env) {
    const c = cors(req);
    const origin = req.headers.get('Origin');
    if (origin && !c['Access-Control-Allow-Origin']) return error('Forbidden', c, 403);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: c });
    if (req.method !== 'GET') return error('Method not allowed', c, 405);
    const u = new URL(req.url);
    if (u.pathname === '/') return new Response('tt-proxy ok', { headers: {...c, 'Cache-Control':'no-store'} });
    if (u.href.length > 8192) return error('Request too long', c, 414);
    const parts = u.pathname.split('/').filter(Boolean), kind = parts[0];
    if(kind==='capabilities' && parts.length===1)return json({nextBuses:!!(env.ENABLE_NEXTBUSES==='yes'&&env.TRANSPORT_APP_ID&&env.TRANSPORT_APP_KEY&&env.TT_RATE_LIMITER)},c,300);
    const r = Object.prototype.hasOwnProperty.call(ROUTES,kind)?ROUTES[kind]:null;
    if (!r && kind !== 'buses' && kind !== 'stop-board') return error('Not found', c, 404);
    if (kind==='stop-board' && (!c['Access-Control-Allow-Origin'] || parts.length!==2)) return error('Forbidden',c,403);
    if (kind==='buses' && parts.length!==1) return error('Invalid path',c,400);
    try {
      // Private API keys must never be used by an unprotected public proxy.
      // Configure a Rate Limiting binding in the Worker dashboard before deployment.
      const keyed = (r && r.tfl && env.TFL_KEY) || (kind==='buses' && (env.BODS_KEY||env.BOD_KEY)) ||
        (kind==='stop-board' && env.ENABLE_NEXTBUSES==='yes' && env.TRANSPORT_APP_ID && env.TRANSPORT_APP_KEY);
      if (keyed && !env.TT_RATE_LIMITER) return error('Feed protection not configured',c,503,'60');
      // The IP is only a rate-limit key; it is never included in our responses or logs.
      if (env.TT_RATE_LIMITER) {
        const result = await env.TT_RATE_LIMITER.limit({key: (req.headers.get('CF-Connecting-IP')||'unknown') + ':' + kind});
        if (!result.success) return error('Request limit reached',c,429,'60');
      }
      if (kind==='stop-board') return await stopBoard(u,env,c);
      if (kind==='buses') return await buses(u,req,env,c);
      const target = targetFor(r,parts.slice(1),u.searchParams);
      if (!target) return error('Unsupported feed request',c,400);
      if (r.tfl && env.TFL_KEY) target.searchParams.set('app_key', env.TFL_KEY);
      const ttl = ttlFor(r,parts.slice(1).join('/'));
      const upstream = await boundedFetch(target.toString(), {
        headers: { 'Accept': 'application/json', 'User-Agent': 'TimsTimetable-proxy/1.0 (timstimetable.com)' },
        cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': ttl, '300-599': 0 } }
      },r.single?20000:12000);
      // Never forward a provider error body: TfL can echo the credential-bearing request URL.
      if (!upstream.ok) return upstreamError(upstream, c);
      const h = new Headers(c);
      h.set('Content-Type', upstream.headers.get('Content-Type') || 'application/json');
      for (const name of ['Retry-After','Age']) {const v=upstream.headers.get(name);if(v)h.set(name,v);}
      // This clock is the Worker response time, not the upstream cache's Date.
      // Live feed caching happens at the edge and in the app, not in the browser's HTTP cache.
      h.set('X-TT-Server-Time', String(Date.now()));
      h.set('Cache-Control', upstream.ok && ttl>=300 ? 'public, max-age=' + Math.min(ttl, 60) : 'no-store');
      // A provider can also echo its request URL inside a successful JSON response.
      // Keep the response valid JSON and redact only our private credential.
      let body = upstream.body;
      if (r.tfl && env.TFL_KEY) {
        body = await upstream.text();
        for (const secret of [env.TFL_KEY, encodeURIComponent(env.TFL_KEY), new URLSearchParams({key:env.TFL_KEY}).toString().slice(4)]) {
          if (secret) body = body.split(secret).join('[redacted]');
        }
      }
      return new Response(body, { status: upstream.status, headers: h });
    } catch (e) {
      return error(e && e.name==='AbortError'?'Upstream timed out':'Feed unavailable',c,503,'60');
    }
  }
};
