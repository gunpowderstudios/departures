/* Shared data boundary. The request cache is memory-only. */
(function(root){
'use strict';
var pending=Object.create(null),cache=Object.create(null),order=[];
function read(url,cb){
 var item=cache[url];
 if(item&&item.until>Date.now()){setTimeout(function(){cb(null,JSON.parse(item.raw));},0);return;}
 if(pending[url]){pending[url].push(cb);return;}
 pending[url]=[cb];
 var proxy=root.__ttVia&&root.__ttVia(url);
 function finish(err,raw){
  var wait=pending[url];delete pending[url];
  var ttl=/stop-board/.test(url)?30:/stations\.json|irail\.be\/stations\//.test(url)?86400:/\/Arrivals|\/departures|\/liveboard/.test(url)?15:/overpass|\/StopPoint\?/.test(url)?900:60;
  if(!err&&raw.length<800000){
   var i=order.indexOf(url);if(i>=0)order.splice(i,1);
   order.push(url);cache[url]={raw:raw,until:Date.now()+ttl*1000};
   if(order.length>24)delete cache[order.shift()];
  }
  wait.forEach(function(fn){try{fn(err,err?null:JSON.parse(raw));}catch(e){setTimeout(function(){throw e;},0);}});
 }
 function start(via){
  var x=new XMLHttpRequest();
  function fail(reason){if(via&&x.status!==429)start(null);else finish(reason);}
  x.onload=function(){
   if(x.status!==200){fail('HTTP '+x.status);return;}
   try{JSON.parse(x.responseText);}catch(e){fail('Invalid data response');return;}
   finish(null,x.responseText);
  };
  x.onerror=function(){fail('Network error');};x.ontimeout=function(){fail('Request timed out');};
  try{x.open('GET',via||url,true);x.timeout=via?9000:18000;x.send();}catch(e){fail('Network error');}
 }
 start(proxy);
}
function services(list,now){
 var seen=Object.create(null);
 return list.filter(function(d){
  if(!d||!isFinite(d.scheduled)||(d.forecast||d.scheduled)<now-30000)return false;
  d.quality=d.cancelled?'cancelled':d.forecast!=null?'prediction':'scheduled';
  var key=JSON.stringify([d.uid,d.kind,d.line,d.dest,d.scheduled,d.track,d.agency,d.quality,d.forecast]);
  if(seen[key])return false;seen[key]=true;return true;
 }).sort(function(a,b){return (a.forecast||a.scheduled)-(b.forecast||b.scheduled);}).slice(0,60);
}
function vehicles(list,origin,stops,distance,now){
 var latest=Object.create(null);
 list.forEach(function(b){
  if(!b||!isFinite(b.lat)||!isFinite(b.lon))return;
  var t=Date.parse(b.at),key=JSON.stringify([b.op,b.id||[b.lat,b.lon,b.dest],b.line]);
  if(!isFinite(t)||now-t>180000||t-now>60000||latest[key]&&latest[key].t>=t)return;
  latest[key]={t:t,b:b};
 });
 var out=[];
 Object.keys(latest).forEach(function(k){
  var b=latest[k].b,d=distance(b.lat,b.lon,origin.lat,origin.lon);if(!(d<=1200))return;
  var name='–',min=250;
  stops.forEach(function(s){var m=distance(b.lat,b.lon,s.lat,s.lon);if(m<=min){min=m;name=s.name;}});
  out.push({line:b.line,dest:b.dest,d:d,stop:name,quality:'position'});
 });
 return out.sort(function(a,b){return a.d-b.d;});
}
root.TTTransport={read:read,services:services,vehicles:vehicles};
})(window);
