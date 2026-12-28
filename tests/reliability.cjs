// Shared request engine regression tests: mock transport, no live requests.
const assert=require('node:assert/strict'),fs=require('node:fs');
const requests=[],window={__ttVia:url=>url.startsWith('https://proxy-target.example/')?'https://worker.example/'+url.split('/').pop():null};
function XHR(){this.open=(method,url)=>{this.method=method;this.url=url;};this.headers={};this.setRequestHeader=(k,v)=>this.headers[k]=v;this.getResponseHeader=k=>this.responseHeaders?.[k]||null;this.send=b=>{this.body=b;requests.push(this);};}
new Function('window','XMLHttpRequest',fs.readFileSync('transport-engine.js','utf8'))(window,XHR);
const e=window.TTTransport;
function reply(status,data,headers={}){const x=requests.shift();assert.ok(x);x.status=status;x.responseText=JSON.stringify(data);x.responseHeaders=headers;x.onload();}
const wait=()=>new Promise(resolve=>setTimeout(resolve,5));
(async()=>{
 let results=[];
 const read=(url,opts)=>e.read(url,(err,data,meta)=>results.push({err,data,meta}),opts);
 read('https://proxy-target.example/board');const cancel=read('https://proxy-target.example/board');cancel.abort();
 assert.equal(requests.length,1);reply(200,{ok:1},{Age:'2'});
 assert.equal(results.length,1);assert.equal(results[0].data.ok,1);const at=results[0].meta.fetchedAt;
 read('https://proxy-target.example/board');await wait();assert.equal(requests.length,0);assert.equal(results[1].meta.fetchedAt,at);assert.equal(results[1].meta.cached,true);
 results=[];read('https://proxy-target.example/one');reply(429,{error:'busy'},{'Retry-After':'120'});
 assert.equal(requests.length,0);assert.equal(results[0].meta.retry,120);
 read('https://proxy-target.example/two');await wait();assert.equal(requests.length,0);assert.equal(results[1].meta.status,429);
 // A different provider continues to work, and errors never poison the cache.
 results=[];read('https://different.example/Arrivals');reply(200,[],{Age:'160'});assert.equal(results[0].err,'Live data is out of date');
 read('https://different.example/Arrivals');reply(200,[1]);assert.deepEqual(results[1].data,[1]);
 results=[];read('https://direct.example/choice',{allow300:true});reply(300,{choices:[]});assert.deepEqual(results[0].data,{choices:[]});
 read('https://direct.example/choice');reply(300,{choices:[]});assert.equal(results[1].meta.status,300);assert.equal(results[1].err,'HTTP 300');
 results=[];read('https://api.postcodes.io/postcodes/sw1a1aa');assert.equal(requests[0].url,'https://api.postcodes.io/postcodes/SW1A%201AA');read('https://api.postcodes.io/postcodes/SW1A%201AA');assert.equal(requests.length,1);reply(200,{result:{postcode:'SW1A 1AA'}});assert.equal(results.length,2);
 results=[];read('https://norway.example/graphql',{body:{query:'A'},headers:{'ET-Client-Name':'test'}});read('https://norway.example/graphql',{body:{query:'B'},headers:{'ET-Client-Name':'test'}});
 assert.equal(requests.length,2);assert.equal(requests[0].method,'POST');assert.equal(requests[0].headers['ET-Client-Name'],'test');reply(200,{a:1});reply(200,{b:2});assert.deepEqual(results.map(r=>r.data),[{a:1},{b:2}]);
 // A device an hour slow must not mark a genuinely fresh feed as stale.
 const server=Date.now()+3600000, generated=new Date(server-10000).toISOString();
 results=[];read('https://clock.example/board');reply(200,{generated},{'X-TT-Server-Time':String(server)});
 assert.equal(e.isFresh(generated,results[0].meta,150000),true);
 assert.equal(e.isFresh(new Date(server-180000).toISOString(),results[0].meta,150000),false);
 assert.equal(e.isFresh(generated,{...results[0].meta,offline:true},150000),false);
 read('https://clock.example/board');await wait();assert.equal(e.isFresh(generated,results[1].meta,150000),true);
 results=[];read('https://clock.example/date');reply(200,{}, {Date:new Date(server-2000).toUTCString(),Age:'2'});
 assert.equal(e.isFresh(generated,results[0].meta,150000),true);
 results=[];read('https://timeout.example/board');assert.equal(requests[0].timeout,10000);reply(200,{});
 read('https://proxy-target.example/one',{allow300:true});await wait();assert.equal(requests.length,0); // provider still cooling down
 window.__ttVia=url=>url.startsWith('https://fallback.example/')?'https://worker.example/fallback':null;
 read('https://fallback.example/board');assert.equal(requests[0].timeout,14000);requests.shift().ontimeout();assert.equal(requests[0].timeout,10000);reply(200,{});
 // A corrupted or stale successful proxy response falls back once, without bypassing a rate limit.
 results=[];read('https://fallback.example/bad');let invalid=requests.shift();invalid.status=200;invalid.responseText='<html>bad gateway</html>';invalid.onload();
 assert.equal(requests[0].url,'https://fallback.example/bad');reply(200,{recovered:true});assert.deepEqual(results[0].data,{recovered:true});
 results=[];read('https://fallback.example/departures');reply(200,[],{Age:'120'});assert.equal(requests[0].url,'https://fallback.example/departures');reply(200,[1]);assert.deepEqual(results[0].data,[1]);
 results=[];read('https://fallback.example/outage');reply(503,{});reply(503,{});assert.equal(requests.length,0);assert.equal(e.canUseSnapshot(results[0].meta),true);
 results=[];read('https://limited.example/board');reply(503,{}, {'Retry-After':'60'});assert.equal(e.canUseSnapshot(results[0].meta),false);assert.equal(requests.length,0);
 assert.equal(e.canUseSnapshot({status:404,retry:0}),false);
 const stationURL='https://api.traini.ac/v1/departures/NWD';
 assert.equal(e.validSnapshot(stationURL,{type:'error',data:[]}),false);
 assert.equal(e.validSnapshot(stationURL,{type:'ok',data:[]}),true);
 assert.equal(e.validSnapshot('https://api.tfl.gov.uk/StopPoint/123/Arrivals',{}),false);
 assert.equal(e.validSnapshot('https://api.tfl.gov.uk/Journey/JourneyResults/a/to/b',{journeys:[]}),false);
 assert.equal(e.retrySeconds('5',Date.now()),5);
 // Cache eviction preserves the most recently used entry.
 for(let i=0;i<32;i++){read('https://cache.example/stations/'+i);reply(200,{i});}
 read('https://cache.example/stations/0');await wait();assert.equal(requests.length,0);
 read('https://cache.example/stations/32');reply(200,{i:32});
 read('https://cache.example/stations/0');await wait();assert.equal(requests.length,0);
 read('https://cache.example/stations/1');assert.equal(requests.length,1);reply(200,{i:1});
 for(let i=0;i<30;i++){const delay=e.refreshDelay(60);assert.ok(delay>=60&&delay<=65);}
 console.log('Reliability checks passed: coalescing, cancellation, cache age, rate limits, source isolation, POST identity and jitter.');
})().catch(err=>{console.error(err);process.exitCode=1;});
