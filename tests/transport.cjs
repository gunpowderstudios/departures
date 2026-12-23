// Run with node tests/transport.cjs
const assert=require('node:assert/strict');
const window={};
let requests=[];
function XMLHttpRequest(){this.open=(m,url)=>this.url=url;this.send=()=>requests.push(this);}
function reply(data){const x=requests.shift();x.status=200;x.responseText=JSON.stringify(data);x.onload();}
function run(source){new Function('window','XMLHttpRequest',source)(window,XMLHttpRequest);}
run(require('node:fs').readFileSync('transport-engine.js','utf8'));
run(require('node:fs').readFileSync('global-board.js','utf8'));
const engine=window.TTTransport,board=window.GlobalBoard;
let n=0;
engine.read('stations.json',()=>n++);engine.read('stations.json',()=>n++);
assert.equal(requests.length,1);reply([]);assert.equal(n,2);
const now=Date.now(),at=new Date(now).toISOString(),bus={id:'1',op:'A',line:'7',lat:1,lon:1,at};
assert.equal(engine.vehicles([bus,bus,{...bus,id:'2',at:'2000-01-01'}],{},[],()=>20,now).length,1);
assert.equal(engine.vehicles([bus],{},[],()=>1300,now).length,0);
let result;
board.search('belgium','',{lat:51.217,lon:4.421},(err,list)=>{result=list;});
reply({station:[{id:'BE.NMBS.008821006',locationX:'4.421',locationY:'51.217',name:'Antwerp'}]});
assert.equal(result[0].name,'Antwerp');
board.board('belgium',result[0].code,(err,list)=>{result=list;});
const row={station:'Brussels',vehicle:'BE.NMBS.IC1',time:Math.floor(now/1000)+300,delay:'60',platform:'2'};
reply({departures:{departure:[row,row,{...row,vehicle:'IC2',delay:null},{...row,vehicle:'IC3',canceled:'1'}]}});
assert.equal(result.length,3);
assert.equal(result.map(x=>x.quality).sort().join(','),'cancelled,prediction,scheduled');
assert.equal(result.filter(x=>x.line==='IC1')[0].forecast-result.filter(x=>x.line==='IC1')[0].scheduled,60000);


// Board links are independent of the recipient's saved network.
const networks={gb:{},berlin:{},norway:{},ch:{},bay_area:{},localfeed:{}};
assert.deepEqual(engine.sharedLink('?station=btn&mode=buses',networks),{network:'gb',station:'BTN',name:'',regional:true});
assert.deepEqual(engine.sharedLink('?bus=410&ids=490001234A,490001234A,bad!&n=Cypress+Road',networks),{network:'gb',bus:'410',name:'Cypress Road',ids:['490001234A']});
assert.deepEqual(engine.sharedLink('?network=norway&station=NSR%3AStopPlace%3A59872&n=Oslo+S',networks),{network:'norway',station:'NSR:StopPlace:59872',name:'Oslo S'});
assert.equal(engine.sharedLink('?network=localfeed&station=1',networks),null);
assert.equal(engine.sharedLink('?network=constructor&station=1',networks),null);
assert.equal(engine.sharedLink('?station=SE192DS',networks),null);

// Never accept absent coordinates, invalid time fields, or expired predictions as live.
const dep={scheduled:now+60000,forecast:now+120000,kind:'rail',dest:'London',uid:'A'};
const normalized=engine.services([dep,{...dep},{...dep,uid:'B',forecast:NaN},{...dep,uid:'C',scheduled:null},{...dep,uid:'D',forecast:now-60000}],now);
assert.equal(normalized.length,2);
assert.equal(normalized[0].quality,'scheduled');
assert.equal(normalized[0].forecast,null);
assert.equal(normalized[1].quality,'prediction');
assert.equal(engine.vehicles([{...bus,lat:null},{...bus,lon:190},{...bus,at:new Date(now+120000).toISOString()}],{},[],()=>20,now).length,0);
assert.equal(engine.vehicles([bus],{},[{lat:null,lon:1,name:'Invalid stop'},{lat:1,lon:1,name:'Confirmed stop'}],()=>20,now)[0].stop,'Confirmed stop');
// A proxy rate limit must not double the load by retrying directly.
window.__ttVia=url=>'proxy/'+url;
let error;
engine.read('test-429',err=>{error=err;});
const limited=requests.shift();limited.status=429;limited.onload();
assert.equal(error,'HTTP 429');assert.equal(requests.length,0);
// A failed proxy gets one direct retry.
engine.read('test-fallback',err=>{error=err;});
const failed=requests.shift();failed.onerror();assert.equal(requests.length,1);
assert.equal(requests[0].url,'test-fallback');reply([]);assert.equal(error,null);

// London timetable times: 24+ hour trips, weekdays, duplicates, and UTC/BST clock changes.
run(require('node:fs').readFileSync('bus-times.js','utf8'));
const bt=window.BusTimes;
function entry(name,mins){return {sid:'S',line:'410',stop:'A',stopName:'Cypress Road',routes:[{schedules:[{name,times:[{mins,path:[{id:'P',name:'Crystal Palace'}]}]}]}]};}
let w=Date.UTC(2026,11,23,23,50);
let e=entry('Weekdays',25*60);
let times=bt.merge([], [e,e], w);
assert.equal(times[0].arrival,Date.UTC(2026,11,24,1));
assert.equal(times.filter(t=>t.arrival===Date.UTC(2026,11,24,1)).length,1);
assert.equal(bt.merge([],[entry('Daily',90)],Date.UTC(2026,2,29,0)).some(t=>t.arrival<Date.UTC(2026,2,30)),false);
assert.equal(bt.merge([],[entry('Daily',90)],Date.UTC(2026,9,25,0)).some(t=>t.arrival<Date.UTC(2026,9,26)),false);
console.log('Transport regression tests passed.');

// Worldwide geocoder fixtures: ambiguity is qualified with country, invalid locations omitted.
const place=(name,country,countrycode,coordinates)=>({properties:{name,country,countrycode},geometry:{coordinates}});
assert.deepEqual(engine.places({features:[place('Cork','Ireland','IE',[-8.4756,51.8985]),place('Cork','Ireland','IE',[-8.4756,51.8985]),place('Cork','Canada','CA',[-63,45]),place('Invalid','Ireland','IE',[null,53])]}).map(p=>[p.label,p.country]),[['Cork, Ireland','IE'],['Cork, Canada','CA']]);
assert.deepEqual(engine.places(null),[]);

// Map navigation replaces every location-specific transport field before any new lookup.
const edb=engine.stationContext('EDB','Edinburgh',{lat:55.951902,lon:-3.19042},{rail:[{code:'HYM',name:'Haymarket'}],bus:[{route:'100',name:'Edinburgh stop',ids:['EDB1'],letters:{EDB1:'A'},names:{EDB1:'Edinburgh stop'}}],transit:{Trams:[{sid:'OLD'}]}});
const ox=engine.stationContext('OXF','Oxford',{lat:51.753549,lon:-1.270037});
const switched={...edb,...ox};assert.equal(switched.station,'OXF');assert.equal(switched.regionalPoint.label,'Oxford');assert.deepEqual(switched.busRoutes,[]);assert.deepEqual(switched.busStops,{});assert.deepEqual(switched.busStopIds,{});assert.deepEqual(switched.stopLetters,{});assert.deepEqual(switched.stopNames,{});assert.deepEqual(switched.transit,{});assert.deepEqual(switched.railFavourites,[{code:'OXF',name:'Oxford'}]);
const loaded=engine.stationContext('OXF','Oxford',{lat:51.753549,lon:-1.270037},{rail:[{code:'OXF',name:'Oxford'},{code:'DID',name:'Didcot Parkway'}],bus:[],transit:{}});assert.equal(loaded.regionalPoint.lon,-1.270037);assert.equal(loaded.busRoute,'');assert.deepEqual(loaded.railFavourites.map(r=>r.code),['OXF','DID']);
const london=engine.stationContext('VIC','London Victoria',{lat:51.495,lon:-0.145},{bus:[{route:'tram',name:'Tram',ids:[]},{route:'24',name:'Victoria',ids:['VIC1']}]});assert.equal(london.busRoute,'24');assert.deepEqual(london.busStopIds['24'],['VIC1']);
console.log('Map location context checks passed.');

assert.equal(engine.retrySeconds('120',now),120);assert.equal(engine.retrySeconds('',now),120);assert.equal(engine.retrySeconds(new Date(now+180000).toUTCString(),now),180);assert.equal(engine.retrySeconds('1',now),60);
const etaOnly=board.service('1','Central',null,new Date(now+120000).toISOString(),'X',false,[],'bus','Test','ETA');assert.equal(etaOnly.hasSchedule,false);assert.equal(etaOnly.forecast,etaOnly.scheduled);
const confirmed=board.service('1','Central',new Date(now+120000).toISOString(),new Date(now+120000).toISOString(),'X',false,[],'bus','Test','SCHED');assert.equal(confirmed.hasSchedule,true);

// Clear text is opt-in and persisted without changing the default retro style.
const flags=new Set(),prefs=new Map();const doc={documentElement:{classList:{toggle:(key,on)=>on?flags.add(key):flags.delete(key),contains:key=>flags.has(key)}}};const storage={getItem:k=>prefs.get(k)||null,setItem:(k,v)=>prefs.set(k,v)};const ui={addEventListener:()=>{}};new Function('window','document','localStorage',require('node:fs').readFileSync('accessibility.js','utf8'))(ui,doc,storage);assert.equal(ui.TTReadable.get(),false);ui.TTReadable.set(true);assert.ok(flags.has('readable-text'));assert.equal(storage.getItem('tt-readable-text'),'on');ui.TTReadable.set(false);assert.ok(!flags.has('readable-text'));
console.log('Clear text preference checks passed.');
