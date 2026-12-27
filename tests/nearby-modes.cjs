// Regression: real passenger stops, not subway entrances or distant network infrastructure.
const assert=require('node:assert/strict'),fs=require('node:fs');
const window={};
for(const f of ['transport-engine.js','bus-times.js'])new Function('window',fs.readFileSync(f,'utf8'))(window);
const T=window.TTTransport;
assert.equal(T.closeModeDistance(1063),false); // Norwood Junction to nearest tram platform
assert.equal(T.closeModeDistance(25),true); // East Croydon interchange
for(const d of [null,undefined,NaN,-1,801,'100'])assert.equal(T.closeModeDistance(d),false);
assert.equal(T.closeModeDistance(800),true);
assert.equal(T.mappedMode({railway:'subway_entrance',subway:'yes'}),'');
assert.equal(T.mappedMode({railway:'subway_entrance',name:'Norwood Junction'}),'');
assert.equal(T.mappedMode({highway:'footway',public_transport:'platform',subway:'yes'}),'');
assert.equal(T.mappedMode({railway:'station',station:'subway'}),'Metro');
assert.equal(T.mappedMode({railway:'station',train:'yes'}),'Rail');
assert.equal(T.mappedMode({railway:'tram_stop'}),'Tram');
assert.equal(T.mappedMode({railway:'station',station:'light_rail'}),'Tram');
assert.equal(T.mappedMode({amenity:'ferry_terminal'}),'Ferry');
const points=[{id:'near',d:600},{id:'far',d:1800},{id:'unknown'}];
for(const k of ['Trams','Tube','Metro','DLR','River','Ferries','Cable cars'])
 assert.deepEqual(T.localModeStops(k,points).map(x=>x.id),['near'],k);
for(const k of ['Trains','Buses'])assert.deepEqual(T.localModeStops(k,points),points,k);
const croydon=T.stationContext('ECR','East Croydon',{lat:51.375,lon:-0.092},{tram:{distance:25},bus:[{route:'tram',name:'East Croydon'}]});
assert.equal(croydon.tramDistance,25);
assert.equal(T.stationContext('OXF','Oxford',{lat:51.75,lon:-1.27}).tramDistance,null);
assert.equal(T.stationContext('NWD','Norwood Junction',null,{tram:{distance:1063}}).tramDistance,null);
const platforms=[{stationNaptan:'940GZZCRECR',naptanId:'9400ZZCRECR1',commonName:'East Croydon Tram Stop'},{stationNaptan:'940GZZCRECR',naptanId:'9400ZZCRECR2',commonName:'East Croydon Tram Stop'}];
assert.deepEqual(T.tramParents(platforms),[{sid:'940GZZCRECR',name:'East Croydon'}]);
assert.deepEqual(T.tramParents([{stopType:'NaptanMetroPlatform',id:'platform'}]),[]);
const status=description=>[{id:'tram',lineStatuses:[{statusSeverityDescription:description}]}];
assert.equal(T.tramStatus(status('Suspended')).closed,true);
assert.equal(T.tramStatus(status('Part Closure')).closed,false);
assert.equal(T.tramStatus(status('Good Service')).note,'');
assert.equal(T.tramStatus([]).known,false);
// Exercise the exact production fallback function with both TfL directions and
// exact published journeys. Use a fixed UTC winter clock for reproducibility.
const html=fs.readFileSync('index.html','utf8');
const fallback=html.slice(html.indexOf('function tramTimetableFallback('),html.indexOf('function busLoad('));
function scenario(description,stops=platforms,failDirection='',stale=false){
 const now=Date.UTC(2026,11,27,12,0),requests=[],out=[];
 const data=dest=>({stations:[{id:dest,name:dest}],timetable:{routes:[{stationIntervals:[{id:1,intervals:[{stopId:dest}]}],schedules:[{name:'Daily',knownJourneys:[{hour:'12',minute:'15',intervalId:1}]}]}]}});
 const fn=new Function('TTTransport','window','request','success','notice','groupBuses','token','timetableCache','Date',fallback+';tramTimetableFallback(1,arguments[9]);');
 fn(T,window,(url,cb)=>{requests.push(url);if(url.includes('/Status'))cb(description?null:'offline',status(description));else if(url.endsWith(failDirection)&&failDirection)cb('HTTP 404');else cb(null,data(url.endsWith('inbound')?'Wimbledon':'Beckenham Junction'));},
 (rows,live,msg)=>out.push({rows,live,msg}),()=>{},rows=>rows,stale?2:1,{}, {now:()=>now},stops);
 return {requests,out};
}
const good=scenario('Good Service');
assert.equal(good.requests.length,3);assert.ok(good.requests.every(x=>!x.includes('9400ZZCRECR')));
assert.deepEqual(good.out[0].rows.slice(0,2).map(x=>x.destination).sort(),['Beckenham Junction','Wimbledon']);
assert.ok(good.out[0].rows.every(x=>x.scheduled));assert.equal(good.out[0].live,false);
assert.match(good.out[0].msg,/Scheduled trams only/);
assert.equal(scenario('Suspended').out[0].rows.length,0);
assert.match(scenario('Part Closure').out[0].msg,/Check affected routes/);
assert.match(scenario('').out[0].msg,/Service status unavailable/);
assert.match(scenario('Good Service',platforms,'outbound').out[0].msg,/Some timetables unavailable/);
assert.equal(scenario('Good Service',platforms,'',true).out.length,0);
assert.equal(scenario('Good Service',[]).out[0].rows.length,0);
console.log('Nearby transport and tram fallback checks passed.');
