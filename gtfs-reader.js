/* Local, timetable-only GTFS reader. No feed data is uploaded. */
'use strict';
var archive,entries={},stops=new Map(),trips=new Map(),routes=new Map(),agency,zone,dates,frequency=new Set(),current;
function u16(v,n){return v.getUint16(n,true);}
function u32(v,n){return v.getUint32(n,true);}
async function openZip(file){
 if(!self.DecompressionStream)throw Error('Local ZIP timetables require a recent browser.');
 archive=file;var start=Math.max(0,file.size-65557),tail=new DataView(await file.slice(start).arrayBuffer()),n=tail.byteLength-22;
 while(n>=0&&u32(tail,n)!==0x06054b50)n--;
 if(n<0||u16(tail,n+10)>2000||u32(tail,n+12)>8000000)throw Error('Choose a standard GTFS Schedule ZIP.');
 var count=u16(tail,n+10),pos=u32(tail,n+16),v=new DataView(await file.slice(pos,pos+u32(tail,n+12)).arrayBuffer());
 for(var i=0,j=0;i<count;i++){
  if(u32(v,j)!==0x02014b50)throw Error('Invalid ZIP directory.');
  var len=u16(v,j+28),name=new TextDecoder().decode(new Uint8Array(v.buffer,j+46,len)).split('/').pop().toLowerCase();
  if(/^(agency|calendar|calendar_dates|routes|trips|stops|stop_times|frequencies)\.txt$/.test(name)){
   entries[name]={pos:u32(v,j+42),size:u32(v,j+20),method:u16(v,j+10),raw:u32(v,j+24)};
  }
  j+=46+len+u16(v,j+30)+u16(v,j+32);
 }
}
async function csv(name,fn,optional){
 var e=entries[name+'.txt'];if(!e){if(optional)return;throw Error('Missing '+name+'.txt');}
 if(e.raw>420000000)throw Error('This feed is too large. Try a smaller regional timetable.');
 var head=new DataView(await archive.slice(e.pos,e.pos+30).arrayBuffer()),a=e.pos+30+u16(head,26)+u16(head,28);
 var stream=archive.slice(a,a+e.size).stream();
 if(e.method===8)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'));else if(e.method!==0)throw Error('Unsupported ZIP compression.');
 var reader=stream.getReader(),decoder=new TextDecoder(),headers,line=[],field='',quoted=false,after=false,total=0;
 function row(){
  line.push(field);field='';
  if(!headers)headers=line.map(function(x){return x.trim();});
  else if(line.length>1){var obj=Object.create(null);for(var k=0;k<headers.length;k++)obj[headers[k]]=line[k]||'';fn(obj);}
  line=[];
 }
 while(true){
  var chunk=await reader.read();if(chunk.done)break;total+=chunk.value.length;if(total>420000000)throw Error('Feed too large.');
  var str=decoder.decode(chunk.value,{stream:true});
  for(var i=0;i<str.length;i++){
   var c=str[i];
   if(quoted){if(c==='"'){quoted=false;after=true;}else field+=c;continue;}
   if(c==='"'){if(after)field+='"';quoted=true;after=false;continue;}
   after=false;if(c===','){line.push(field);field='';}else if(c==='\n')row();else if(c!=='\r')field+=c;
  }
 }
 field+=decoder.decode();if(field||line.length)row();
}
function localParts(time){
 var p={};new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).formatToParts(new Date(time)).forEach(function(x){p[x.type]=+x.value;});
 return Date.UTC(p.year,p.month-1,p.day,p.hour%24,p.minute,p.second);
}
function days(){
 var now=localParts(Date.now()),base=Math.floor(now/86400000)*86400000;
 return [-1,0,1].map(function(d){
  var wall=base+d*86400000,date=new Date(wall),noon=wall+43200000;
  return {date:date.toISOString().slice(0,10).replace(/-/g,''),key:['sunday','monday','tuesday','wednesday','thursday','friday','saturday'][date.getUTCDay()],start:wall+noon-localParts(noon),active:new Set()};
 });
}
async function init(file){
 await openZip(file);
 await csv('agency',function(r){if(zone&&r.agency_timezone!==zone)throw Error('Choose a single-time-zone feed.');zone=r.agency_timezone;agency=agency||r.agency_name;});
 if(!zone)throw Error('No agency timezone.');dates=days();
 await csv('calendar',function(r){dates.forEach(function(d){if(r.start_date<=d.date&&r.end_date>=d.date&&r[d.key]==='1')d.active.add(r.service_id);});},true);
 await csv('calendar_dates',function(r){dates.forEach(function(d){if(d.date===r.date){if(r.exception_type==='1')d.active.add(r.service_id);else if(r.exception_type==='2')d.active.delete(r.service_id);}});},true);
 if(!dates.some(function(d){return d.active.size;}))throw Error('No active services for these dates. Check the feed dates.');
 await csv('routes',function(r){routes.set(r.route_id,[r.route_short_name||r.route_long_name||r.route_id,({0:'tram',1:'metro',2:'rail',3:'bus',4:'ferry',5:'cablecar',6:'gondola',7:'funicular',11:'bus',12:'rail'})[r.route_type]||'']);});
 await csv('frequencies',function(r){frequency.add(r.trip_id);},true);
 await csv('trips',function(r){if(!frequency.has(r.trip_id)&&dates.some(function(d){return d.active.has(r.service_id);}))trips.set(r.trip_id,[r.service_id,r.trip_headsign,...(routes.get(r.route_id)||[r.route_id,""])]);});
 await csv('stops',function(r){if(!r.location_type||r.location_type==='0'||r.location_type==='1')stops.set(r.stop_id,[r.stop_name,r.parent_station,r.platform_code||r.stop_code,r.stop_lat,r.stop_lon]);});
 postMessage({type:'ready',zone:zone,agency:agency,count:stops.size,frequency:frequency.size});
}
function search(q,geo){
 var found=[],s=q.toLowerCase();
 stops.forEach(function(v,id){
  if(!v[0]||v[1]&&stops.has(v[1]))return;
  var k=v[0].toLowerCase().indexOf(s),rank=k;
  if(geo){if(!v[3]||!v[4])return;rank=Math.pow((+v[3]-geo.lat),2)+Math.pow((+v[4]-geo.lon)*Math.cos(geo.lat*Math.PI/180),2);}
  else if(k<0)return;
  found.push({code:id,name:v[0],rank:rank,lat:+v[3],lon:+v[4]});
 });
 postMessage({type:'matches',list:found.sort(function(a,b){return a.rank-b.rank;}).slice(0,12)});
}
async function board(id){
 var visits=[],last=new Map(),now=Date.now();current=id;
 await csv('stop_times',function(r){
  var trip=trips.get(r.trip_id),s=stops.get(r.stop_id);if(!trip||!s)return;
  var seq=+r.stop_sequence;
  if(!trip[1]||r.stop_id===id||s[1]===id||last.has(r.trip_id)){
   if(!last.has(r.trip_id)||last.get(r.trip_id)[0]<seq)last.set(r.trip_id,[seq,s[0]]);
  }
  if((r.stop_id!==id&&s[1]!==id)||r.pickup_type==='1'||!/^\d+:\d\d:\d\d$/.test(r.departure_time))return;
  var t=r.departure_time.split(':'),delta=(+t[0]*3600 + +t[1]*60 + +t[2])*1000;
  dates.forEach(function(d){var ms=d.start+delta;if(d.active.has(trip[0])&&ms>=now&&ms<now+86400000)visits.push({uid:r.trip_id,seq:seq,line:trip[2],kind:trip[3],dest:r.stop_headsign||trip[1],scheduled:ms,forecast:null,track:s[2],stops:[]});});
 });
 if(current!==id)return;
 var paths=new Map();
 visits.forEach(function(v){paths.set(v.uid,[]);});
 if(paths.size)await csv('stop_times',function(r){
  var path=paths.get(r.trip_id),stop=stops.get(r.stop_id);
  if(path&&stop&&r.drop_off_type!=='1')path.push([+r.stop_sequence,stop[0]]);
 });
 if(current!==id)return;
 paths.forEach(function(path){path.sort(function(a,b){return a[0]-b[0];});});
 visits.forEach(function(v){v.stops=paths.get(v.uid).filter(function(p){return p[0]>v.seq;}).map(function(p){return p[1];});});
 postMessage({type:'board',id:id,list:visits.filter(function(v){var end=last.get(v.uid);if(!end||v.seq>=end[0])return false;v.dest=v.dest||end[1];return true;}).sort(function(a,b){return a.scheduled-b.scheduled;})});
}
onmessage=async function(e){var d=e.data;try{if(d.file)await init(d.file);else if(d.id)await board(d.id);else search(d.q,d.geo);}catch(err){postMessage({type:'error',message:err.message});}};
