/* Optional stop-board requires TRANSPORT_APP_ID and TRANSPORT_APP_KEY as Worker
 * secrets and ENABLE_NEXTBUSES=yes. Before enabling on a public deployment,
 * set provider usage limits and edge rate limits. Never put secrets in Pages. */
/* Tim's Timetable feed proxy (Cloudflare Worker "tt-proxy").
 * Passes GET requests for a fixed list of public feeds, caches good answers for a short time,
 * adds the TfL key (secret TFL_KEY) and the Bus Open Data key (secret BODS_KEY, or BOD_KEY) - never in this repo - and allows only timstimetable.com.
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
const json = (o, c, ttl) => new Response(JSON.stringify(o), { headers: { ...c, 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=' + ttl } });
const tag = (seg, t) => { const m = seg.match(new RegExp('<(?:\\w+:)?' + t + '>([^<]*)</(?:\\w+:)?' + t + '>')); return m ? m[1] : ''; };
/* Live bus positions (England) from the Bus Open Data Service, SIRI-VM, as small JSON. Positions only, not stop times. */
async function buses(u, req, env, c) {
  const key = env.BODS_KEY || env.BOD_KEY;
  if (!key) return json({ error: 'not configured' }, c, 0);
  const b = (u.searchParams.get('bbox') || '').split(',').map(Number);
  if (b.length !== 4 || b.some(isNaN)) return json({ error: 'bad bbox' }, c, 0);
  const [x0, y0, x1, y1] = b;
  if (x0 < -8.7 || x1 > 2 || y0 < 49.8 || y1 > 60.9 || x1 - x0 > 0.08 || y1 - y0 > 0.06 || x1 <= x0 || y1 <= y0) return json({ error: 'bbox out of range' }, c, 0);
  const url = 'https://data.bus-data.dft.gov.uk/api/v1/datafeed/?boundingBox=' + [x0, y0, x1, y1].join(',') + '&api_key=' + encodeURIComponent(key);
  const up = await fetch(url, { cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 15, '300-599': 0 } } });
  if (!up.ok) return json({ error: 'upstream ' + up.status }, c, 0);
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
 if(!/^[0-9]{3}[a-z0-9]{4,16}$/i.test(code))return json({error:'Invalid stop'},c,0);
 if(env.ENABLE_NEXTBUSES!=='yes'||!env.TRANSPORT_APP_ID||!env.TRANSPORT_APP_KEY)return json({enabled:false},c,0);
 const response=await fetch('https://transportapi.com/v3/uk/bus/stop/'+code+'/live.json?group=no&nextbuses=yes&limit=12',{
 headers:{'X-App-Id':env.TRANSPORT_APP_ID,'X-App-Key':env.TRANSPORT_APP_KEY,Accept:'application/json'},cf:{cacheEverything:true,cacheTtlByStatus:{'200':30,'400-599':0}}});
 if(!response.ok)return json({error:'No stop feed'},c,0);
 const body=await response.json(),all=body.departures&&body.departures.all;
 if(!Array.isArray(all))return json({error:'No stop feed'},c,0);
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
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: c });
    if (req.method !== 'GET') return new Response('Method not allowed', { status: 405, headers: c });
    const u = new URL(req.url);
    if (u.pathname === '/') return new Response('tt-proxy ok', { headers: c });
    const parts = u.pathname.split('/').filter(Boolean);
    if(parts[0]==='capabilities')return json({nextBuses:!!(env.ENABLE_NEXTBUSES==='yes'&&env.TRANSPORT_APP_ID&&env.TRANSPORT_APP_KEY)},c,300);
    if(parts[0]==='stop-board'){
      if(!c['Access-Control-Allow-Origin'])return new Response('Forbidden',{status:403});
      try{return await stopBoard(u,env,c);}catch(e){return json({error:'Unavailable'},c,0);}
    }
    if (parts[0] === 'buses') { const o0 = req.headers.get('Origin'); if (o0 && !c['Access-Control-Allow-Origin']) return new Response('Forbidden', { status: 403, headers: c }); return buses(u, req, env, c); }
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
