// Worker contract tests: upstreams are stubbed, no credentials or live traffic.
const assert=require('node:assert/strict'),fs=require('node:fs');
const source=fs.readFileSync('worker/tt-proxy.js','utf8');
(async()=>{
 const worker=(await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))).default;
 const calls=[];let next=()=>new Response(JSON.stringify({ok:true}),{headers:{'Content-Type':'application/json'}});
 global.fetch=async(url,opts)=>{calls.push({url,opts});return next();};
 const origin='https://timstimetable.com';
 const req=(path,env={},headers={Origin:origin})=>worker.fetch(new Request('https://worker.example'+path,{headers}),env);
 const limiter={limit:async()=>({success:true})};
 let r=await req('/tfl/StopPoint/490001216E/Arrivals?z=2&a=1&app_key=caller',{TFL_KEY:'server-secret',TT_RATE_LIMITER:limiter});
 assert.equal(r.status,200);assert.equal(new URL(calls[0].url).searchParams.get('app_key'),'server-secret');
 assert.equal(calls[0].url.includes('caller'),false);assert.match(calls[0].url,/a=1&z=2/);
 assert.equal(calls[0].opts.cf.cacheTtlByStatus['200-299'],10);
 assert.equal(r.headers.get('Access-Control-Allow-Origin'),origin);
 assert.equal(r.headers.get('Cache-Control'),'no-store');
 assert.match(r.headers.get('X-TT-Server-Time'),/^\d{13}$/);
 assert.match(r.headers.get('Access-Control-Expose-Headers'),/X-TT-Server-Time/);
 for(const url of ['/tfl/StopPoint?lat=51.4&lon=-0.1','/tfl/StopPoint/?lat=51.4&lon=-0.1']){
  r=await req(url);assert.equal(r.status,200);assert.equal(calls.at(-1).opts.cf.cacheTtlByStatus['200-299'],300);
 }
 const guarded=calls.length;
 for(const [path,env] of [['/tfl/StopPoint/Search',{TFL_KEY:'server-only'}],['/buses?bbox=-0.1,51.3,-0.09,51.31',{BODS_KEY:'server-only'}]]){
  r=await req(path,env,{});assert.equal(r.status,503);assert.equal(r.headers.get('Retry-After'),'60');
 }
 assert.equal(calls.length,guarded);
 r=await req('/trainiac/v1/departures/NWD',{},{});assert.equal(r.status,200);
 r=await req('/tfl/Line/410/Route/Sequence/inbound');assert.equal(r.status,200);assert.equal(calls.at(-1).opts.cf.cacheTtlByStatus['200-299'],600);
 for(const path of ['/trainiac/v1/departures/NWD?limit=8','/trainiac/v1/journey/NWD/CRW?limit=8','/trainiac/v1/stations?network=bay_area','/tfl/Journey/JourneyResults/1001216/to/1000138?timeIs=departing','/tfl/StopPoint/Search?query=Norwood','/tfl/Line/Mode/national-rail,overground/Status','/postcodes/postcodes/SW1A1AA/autocomplete','/photon/api/?q=Cork','/overpass?data='+encodeURIComponent('[out:json][timeout:12];node(around:100,51,0);out;')]){
   r=await req(path);assert.equal(r.status,200,path);
 }
 r=await req('/postcodes/postcodes/sw1a1aa');assert.equal(r.status,200);assert.match(calls.at(-1).url,/postcodes\/SW1A%201AA$/);
 const before=calls.length;
 for(const path of ['/tfl/unsupported','/trainiac/v1/private','/tfl/StopPoint/%2Fother/Arrivals','/trainiac/v1/departures/NWD?limit=1&limit=2','/overpass?data=anything','/constructor','/buses/not-a-route']){
   r=await req(path);assert.ok(r.status>=400,path);
 }
 assert.equal(calls.length,before);
 r=await req('/tfl/StopPoint/Search',{}, {Origin:'https://untrusted.example'});assert.equal(r.status,403);
 r=await req('/trainiac/v1/departures/NWD',{TT_RATE_LIMITER:{limit:async()=>({success:false})}});assert.equal(r.status,429);assert.equal(r.headers.get('Retry-After'),'60');assert.equal(calls.length,before);
 next=()=>new Response('busy',{status:429,headers:{'Retry-After':'90'}});
 r=await req('/tfl/StopPoint/Search');assert.equal(r.status,429);assert.equal(r.headers.get('Retry-After'),'90');assert.equal(r.headers.get('Cache-Control'),'no-store');
 r=await req('/buses?bbox=-0.1,51.3,-0.09,51.31',{BODS_KEY:'server-only',TT_RATE_LIMITER:limiter});assert.equal(r.status,429);assert.equal(r.headers.get('Retry-After'),'90');
 next=()=>new Response(JSON.stringify({relativeUri:'/Line/tram/Timetable/invalid?app_key=server-secret'}),{status:400});
 r=await req('/tfl/Line/tram/Timetable/invalid',{TFL_KEY:'server-secret',TT_RATE_LIMITER:limiter});
 assert.equal(r.status,400);assert.equal((await r.text()).includes('server-secret'),false);
 next=()=>new Response(JSON.stringify({relativeUri:'/Line/tram/Timetable/valid?app_key=server-secret'}));
 r=await req('/tfl/Line/tram/Timetable/valid',{TFL_KEY:'server-secret',TT_RATE_LIMITER:limiter});
 assert.equal(r.status,200);assert.equal((await r.json()).relativeUri.includes('server-secret'),false);
 next=()=>{throw Object.assign(new Error('aborted'),{name:'AbortError'});};
 r=await req('/trainiac/v1/departures/NWD');assert.equal(r.status,503);assert.equal(r.headers.get('Retry-After'),'60');assert.equal(r.headers.get('Cache-Control'),'no-store');
 console.log('Worker checks passed: allowlisted paths, canonical cache, key isolation, rate limits, Retry-After and timeouts.');
})().catch(err=>{console.error(err);process.exitCode=1;});
