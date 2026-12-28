/* Tim’s Timetable shell cache. Never cache live transport API responses. */
'use strict';
var CACHE='trainspotting-shell-v16.0.30';
var STATIC=['./index.html','./disruptions.js?v=1.0.1','./fuzzy.js?v=16.0.20','./planner-readability.css?v=1.0.2','./ui.css?v=1.0.14','./accessibility.css?v=1.0.0','./accessibility.js?v=1.0.0','./tablet.html','./make-your-own/','./led.html','./led-preview.js?v=1.0.0','./led/font.json','./og-image-v2.png','./map.html','./rail-map.js?v=16.0.13','./map-world.json','./map-uk.json','./map-hubs.json','./iconfit.js?v=1.0.0','./dotmatrix.css?v=16.0.21','./transport-engine.js?v=16.0.3','./global-board.js?v=16.0.0','./gtfs-reader.js?v=1.13.27','./bus-times.js?v=1.11.0','./geo.js?v=1.0.0','./trip.html','./trip.js?v=16.0.30','./journey-alerts.js?v=16.0.30','./manifest.webmanifest','./display.js?v=1.8.3','./thermos.js?v=16.0.3','./share.js?v=16.0.29','./feeds.js?v=1.1.0','./station-sounds.js?v=1.8.11','./trainspotting.png','./icon-512.png','./apple-touch-icon.png','./favicon.png','./stations.json','./favicon.ico','./favicon-48.png','./retro-led-tight.ttf','./retro-key.wav','./retro-space.wav','./station-silence.wav','./station-chime.mp3','./station-bell.mp3','./station-click.wav','./station-preview.mp3','./retro-typing.mp3'];
var scope=self.registration.scope;
self.addEventListener('install',function(event){
 event.waitUntil(caches.open(CACHE).then(function(cache){
  // Reload the shell to avoid caching a previous release.
  return cache.addAll(STATIC.map(function(path){return new Request(new URL(path,scope).href,{cache:'reload'});}));
 }).then(function(){return self.skipWaiting();}));
});
self.addEventListener('activate',function(event){
 event.waitUntil(caches.keys().then(function(keys){
  return Promise.all(keys.filter(function(k){return k.indexOf('trainspotting-shell-')===0&&k!==CACHE;}).map(function(k){return caches.delete(k);}));
 }).then(function(){return self.clients.claim();}));
});
self.addEventListener('fetch',function(event){
 var r=event.request;
 if(r.method!=='GET'||r.url.indexOf(scope)!==0||r.headers.get('range'))return;
 var path=new URL(r.url).pathname;
 var tripPath=new URL('./trip.html',scope).pathname;
 var mapPath=new URL('./map.html',scope).pathname;
 var tabletPath=new URL('./tablet.html',scope).pathname;
 var makePath=new URL('./make-your-own/',scope).pathname;
 var ledPath=new URL('./led.html',scope).pathname;
 var makeIndex=new URL('./make-your-own/index.html',scope).pathname;
 var isNav=r.mode==='navigate'&&(path===new URL(scope).pathname||path===new URL('./index.html',scope).pathname||path===tripPath||path===mapPath||path===tabletPath||path===makePath||path===makeIndex||path===ledPath);
 var navKey=new URL(path===tripPath?'./trip.html':path===mapPath?'./map.html':path===tabletPath?'./tablet.html':path===makePath||path===makeIndex?'./make-your-own/':path===ledPath?'./led.html':'./index.html',scope).href;
 var staticAsset=STATIC.some(function(path){return new URL(path,scope).href===r.url;});
 if(!isNav&&!staticAsset)return;
 // Sounds, fonts and images are the same for a whole release, so serve them straight from the cache: no waiting on the network.
 if(staticAsset&&/\.(mp3|wav|ttf|png|ico)$/.test(path)){
  event.respondWith(caches.match(r).then(function(cached){
   return cached||fetch(r).then(function(response){if(response.ok){var copy=response.clone();caches.open(CACHE).then(function(c){c.put(r,copy);}).catch(function(){});}return response;});
  }));
  return;
 }
 // Network first for the page, so updates arrive and live APIs always bypass the cache.
 event.respondWith(fetch(r).then(function(response){
  if(!response.ok)throw new Error('Network response '+response.status);
  var copy=response.clone();
  return caches.open(CACHE).then(function(cache){return cache.put(isNav?navKey:r,copy);}).catch(function(){}).then(function(){return response;});
 }).catch(function(){
  return caches.match(isNav?navKey:r).then(function(cached){return cached||Response.error();});
 }));
});

// Background alerts only arrive for an explicitly subscribed journey.
self.addEventListener('push',function(event){
 var p;try{p=event.data&&event.data.json();}catch(e){}
 if(!p||typeof p.title!=='string'||typeof p.body!=='string'||typeof p.tag!=='string')return;
 event.waitUntil(self.registration.showNotification(p.title.slice(0,150),{
  body:p.body.slice(0,300),tag:p.tag.slice(0,64),icon:new URL('./icon-512.png',scope).href,badge:new URL('./favicon-48.png',scope).href
 }));
});
self.addEventListener('notificationclick',function(event){
 event.notification.close();
 var page=new URL('./trip.html',scope).href;
 event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(function(list){
  for(var i=0;i<list.length;i++)if(list[i].url.split('?')[0]===page&&list[i].focus)return list[i].focus();
  return self.clients.openWindow(page);
 }));
});
