/* Public transport adapters. All strings from providers are rendered as text. */
(function(root){
'use strict';
var localWorker=null,localInfo=null,onSearch,onBoard,selected,cache=[],hkList=null,providers={
 belgium:{name:'Belgium · SNCB/NMBS',zone:'Europe/Brussels',home:'BE.NMBS.008821006',label:'Antwerp-Central',credit:'iRail · SNCB/NMBS',url:'https://irail.be/',example:'Brussels, Antwerp, Gent'},
 localfeed:{name:'Local timetable',zone:'UTC',credit:'GTFS Schedule',url:'https://mobilitydatabase.org/',example:'Search this timetable'},
 berlin:{name:'Berlin & Brandenburg',zone:'Europe/Berlin',home:'900003201',label:'Berlin Hauptbahnhof',credit:'BVG · transport.rest',url:'https://v6.bvg.transport.rest/',example:'Alexanderplatz'},
 norway:{name:'Norway',zone:'Europe/Oslo',home:'NSR:StopPlace:59872',label:'Oslo S',credit:'Entur',url:'https://entur.no/',example:'Oslo S'},
 hongkong:{name:'Hong Kong · KMB & Long Win buses',zone:'Asia/Hong_Kong',home:'',label:'',credit:'KMB / Long Win · DATA.GOV.HK',url:'https://data.gov.hk/en-data/dataset/hk-td-tis_21-etakmb',example:'Nathan Road'}
};
var bvg='https://v6.bvg.transport.rest/',hk='https://data.etabus.gov.hk/v1/transport/kmb/',entur='https://api.entur.io/';
function get(url,done,body){
 var x=new XMLHttpRequest();x.open(body?'POST':'GET',url,true);x.timeout=18000;
 if(url.indexOf(entur)===0)x.setRequestHeader('ET-Client-Name','gunpowderstudios-trainspotting');
 if(body)x.setRequestHeader('Content-Type','application/json');
 x.onload=function(){var data;try{data=JSON.parse(x.responseText);}catch(e){done('Transport data unavailable.');return;}
 if(x.status!==200||!data||data.errors||data.error){done(x.status===429?'Request limit reached. Please try later.':'The network could not return data for this stop.');return;}done(null,data);};
 x.onerror=x.ontimeout=function(){done('Could not reach this network.');};try{x.send(body?JSON.stringify(body):null);}catch(e){done('Connection unavailable.');}return x;
}
function point(code,name,lat,lon,zone){return {code:String(code||''),name:name||'',lat:Number(lat),lon:Number(lon),zone:zone||''};}
function clean(list){var used=Object.create(null);return list.filter(function(x){if(!x.code||!x.name||used[x.code])return false;used[x.code]=true;return true;}).slice(0,10);}
function search(key,q,geo,done){
 var enc=encodeURIComponent(q),lat=geo&&geo.lat.toFixed(3),lon=geo&&geo.lon.toFixed(3);
 if(key==='belgium')return root.TTTransport.read('https://api.irail.be/stations/?format=json&lang=en',function(err,data){
  if(err||!data||!Array.isArray(data.station))return done(err||'Station list unavailable.');
  var query=q.toLowerCase().replace(/[- ]/g,'');
  var found=data.station.filter(function(x){return /^BE\.NMBS\./.test(x.id)&&x.name&&x.locationX&&x.locationY&&(geo||[x.name,x.standardname].join(' ').toLowerCase().replace(/[- ]/g,'').indexOf(query)>=0);}).map(function(x){
   var p=point(x.id,x.name,x.locationY,x.locationX);if(geo)p.rank=Math.pow(p.lat-geo.lat,2)+0.4*Math.pow(p.lon-geo.lon,2);return p;
  });
  if(geo)found=found.filter(function(p){return p.rank<0.0324;}).sort(function(a,b){return a.rank-b.rank;});
  done(null,clean(found));
 });
 if(key==='localfeed'){if(!localWorker||!localInfo)return done('Load a GTFS ZIP first.');onSearch=done;localWorker.postMessage({q:q,geo:geo});return;}
 if(key==='berlin')return get(bvg+(geo?'locations/nearby?latitude='+lat+'&longitude='+lon+'&distance=1800':'locations?query='+enc+'&poi=false&addresses=false')+'&results=10',function(err,a){
  if(err||!Array.isArray(a))return done(err||'No stops found.');
  done(null,clean(a.map(function(x){var p=x.location||{};return point(x.id,x.name,p.latitude,p.longitude);})));
 });
 if(key==='norway')return get(entur+'geocoder/v1/'+(geo?'reverse?point.lat='+lat+'&point.lon='+lon+'&boundary.circle.radius=2':'autocomplete?text='+enc)+'&layers=venue&size=10',function(err,a){
  if(err)return done(err);done(null,clean((a.features||[]).map(function(x){var p=x.properties||{},g=x.geometry.coordinates;return point(p.id,p.label||p.name,g[1],g[0]);}).filter(function(x){return /^NSR:StopPlace:/.test(x.code);})));
 });
 if(key==='hongkong'){
  function match(){var term=q.toLowerCase();var list=hkList.filter(function(x){return geo?Math.abs(x.lat-geo.lat)<.025&&Math.abs(x.lon-geo.lon)<.025:x.name.toLowerCase().indexOf(term)>=0||x.code===q;});
   if(geo){function distance(x){return Math.pow(x.lat-geo.lat,2)+Math.pow((x.lon-geo.lon)*.925,2);}list.sort(function(a,b){return distance(a)-distance(b);});}
   done(null,clean(list));
  }
  if(hkList){match();return;}
  return get(hk+'stop',function(err,a){if(err)return done(err);hkList=(a.data||[]).map(function(x){return point(x.stop,x.name_en+' · '+x.name_tc,x.lat,x.long);});match();});
 }
 done('Choose a network.');
}
function service(line,dest,planned,actual,track,cancelled,stops,kind,agency,uid){
 var sched=Date.parse(planned),when=Date.parse(actual),hasSchedule=isFinite(sched);
 if(!isFinite(sched))sched=when;if(!isFinite(sched))return null;
 return {line:line||'',dest:dest||'—',hasSchedule:hasSchedule,scheduled:sched,forecast:isFinite(when)?when:null,track:track||'',cancelled:!!cancelled,stops:stops||[],kind:kind||'',agency:agency||'',uid:uid||''};
}
function board(key,id,done){
 function send(list){done(null,root.TTTransport.services(list,Date.now()));}
 if(key==='belgium')return root.TTTransport.read('https://api.irail.be/liveboard/?format=json&lang=en&arrdep=departure&id='+encodeURIComponent(id),function(err,data){
  if(err||!data||!data.departures)return done(err||'No Belgian rail data returned.');
  send((data.departures.departure||[]).map(function(x){
   var t=Number(x.time)*1000;if(!isFinite(t)||String(x.left)==='1')return null;
   var delay=Number(x.delay),real=x.delay!=null&&isFinite(delay);
   return service(String(x.vehicle||'').split('.').pop(),x.station,new Date(t).toISOString(),real?new Date(t+delay*1000).toISOString():null,x.platform,String(x.canceled)==='1',[],'rail','SNCB/NMBS',x.departureConnection);
  }));
 });
 if(key==='localfeed'){
  if(!localWorker||!localInfo)return done('Choose your local timetable again.');
  if(selected===id&&cache.length&&cache.some(function(r){return r&&r.scheduled>Date.now()+3600000;})){send(cache);return;}
  selected=id;cache=[];onBoard=function(err,list){if(err)return done(err);cache=list;send(list);};localWorker.postMessage({id:id});return;
 }
 if(key==='berlin')return get(bvg+'stops/'+encodeURIComponent(id)+'/departures?duration=100&results=40&stopovers=true',function(err,data){
  if(err)return done(err);send((data.departures||[]).map(function(d){var l=d.line||{},stops=d.nextStopovers||[];return service(l.name,d.direction,d.plannedWhen,d.delay!=null?d.when:null,d.platform||d.plannedPlatform,d.cancelled,stops.filter(function(x){return !x.cancelled&&x.stop;}).map(function(x){return x.stop.name;}),l.product,(l.operator||{}).name,d.tripId);}));
 });
 if(key==='norway')return get(entur+'journey-planner/v3/graphql',function(err,a){
  if(err||!a.data||!a.data.stopPlace)return done(err||'Stop unavailable.');
  send(a.data.stopPlace.estimatedCalls.map(function(c){var j=c.serviceJourney||{},l=j.line||{};return service(l.publicCode,(c.destinationDisplay||{}).frontText||l.name,c.aimedDepartureTime,c.realtime?c.expectedDepartureTime:null,(c.quay||{}).publicCode,c.cancellation,[],l.transportMode,'Entur',j.id);}));
 },{query:'query Board($id:String!){stopPlace(id:$id){estimatedCalls(timeRange:10800,numberOfDepartures:40){aimedDepartureTime expectedDepartureTime realtime cancellation quay{publicCode} destinationDisplay{frontText} serviceJourney{id line{publicCode name transportMode}}}}}',variables:{id:id}});
 if(key==='hongkong')return get(hk+'stop-eta/'+encodeURIComponent(id),function(err,a){
  if(err)return done(err);send((a.data||[]).map(function(d){return service(d.route,d.dest_en||d.dest_tc,null,d.eta,'',false,[],'bus',d.co);}));
 });
 done('Unsupported network.');
}
function importFile(file,cb){
 if(!root.Worker||!root.DecompressionStream)return cb('Use a current browser to read a local ZIP.');
 var w=new Worker('gtfs-reader.js?v=1.13.27'),ready=false;
 w.onerror=function(){if(!ready)cb('Could not load the timetable reader.');else if(onBoard)onBoard('Could not read this timetable.');w.terminate();};
 w.onmessage=function(e){var d=e.data;
  if(d.type==='error'){if(!ready){w.terminate();cb(d.message);}else if(onBoard)onBoard(d.message);return;}
  if(d.type==='ready'){if(localWorker)localWorker.terminate();localWorker=w;ready=true;localInfo=d;selected=null;cache=[];providers.localfeed.zone=d.zone;providers.localfeed.name=d.agency||'Local timetable';cb(null,d);}
  if(d.type==='board'&&d.id===selected&&onBoard)onBoard(null,d.list);
  if(d.type==='matches'&&onSearch)onSearch(null,d.list);
 };
 w.postMessage({file:file});
}
root.GlobalBoard={importFile:importFile,providers:providers,search:search,board:board,point:point,clean:clean,service:service};
})(window);