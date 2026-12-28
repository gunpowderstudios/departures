/* Optional experimental background Web Push. No GPS, addresses or account data leave this module. */
(function(){
 'use strict';
 var API='https://tt-journey-alerts.tim-c02.workers.dev',KEY='tt-journey-alert-v1';
 var panel=document.getElementById('journeyAlerts'),message,actions,offer=null,busy=false,active=null,boardedCount=0,ownedOffer=null;
 if(!panel)return;
 message=document.createElement('p');message.className='hint';message.setAttribute('role','status');message.setAttribute('aria-live','polite');panel.appendChild(message);
 actions=document.createElement('div');actions.className='alert-actions';panel.appendChild(actions);
 function read(){try{var s=JSON.parse(localStorage.getItem(KEY)||'null');return s&&typeof s.token==='string'&&s.expires>Date.now()?s:null;}catch(e){return null;}}
 function save(s){localStorage.setItem(KEY,JSON.stringify(s));}
 function clear(){try{localStorage.removeItem(KEY);}catch(e){}active=null;ownedOffer=null;}
 function supported(){return window.isSecureContext&&'Notification' in window&&typeof window.PushManager==='function'&&'serviceWorker' in navigator&&window.crypto&&typeof window.crypto.getRandomValues==='function'&&typeof window.fetch==='function';}
 function apple(){return /iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);}
 function standalone(){return navigator.standalone===true||(window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches);}
 function button(label,fn){var b=document.createElement('button');b.type='button';b.textContent=label;b.disabled=busy;b.onclick=fn;actions.appendChild(b);}
 function render(note){
  panel.hidden=!active&&!offer&&!note;actions.textContent='';
  if(active){
   message.textContent=note||(active.pending?'Alert setup not confirmed. Stop alerts to clear it.':'Journey alerts on · automatically stop after your trip. No GPS shared.');
   button('Stop alerts',stop);return;
  }
  if(!offer){message.textContent=note||'';return;}
  if(!supported()||(apple()&&!standalone())){
   message.textContent=note||(apple()?'For phone notifications, install Tim’s Timetable on your Home Screen and open it there. Older devices can use the on-screen guide.':'Background notifications are unavailable on this browser. The on-screen guide still works.');return;
  }
  message.textContent=note||'Optional reminders and confirmed train changes. The alert server keeps ride times, public rail stops and a push subscription until 30 minutes after arrival. No GPS.';
  if(window.Notification.permission==='denied'){message.textContent=note||'Notifications are blocked. Allow them in your device or browser settings to enable alerts.';return;}
  button('Enable journey alerts',enable);
 }
 function bytes(v){var s=atob(v.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-v.length%4)%4));var a=new Uint8Array(s.length);for(var i=0;i<s.length;i++)a[i]=s.charCodeAt(i);return a;}
 function token(){var a=new Uint8Array(32);crypto.getRandomValues(a);return btoa(String.fromCharCode.apply(null,a)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');}
 function api(path,data){
  var controller=window.AbortController?new AbortController():null,t=controller?setTimeout(function(){controller.abort();},10000):null;
  return fetch(API+path,{method:data?'POST':'GET',headers:data?{'Content-Type':'application/json'}:{},body:data?JSON.stringify(data):undefined,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',signal:controller?controller.signal:undefined}).then(function(r){return r.json().then(function(j){if(!r.ok){var e=new Error(j.error||'Alerts unavailable');e.rejected=r.status>=400&&r.status<500;throw e;}return j;});}).then(function(j){clearTimeout(t);return j;},function(e){clearTimeout(t);throw e;});
 }
 function sw(){return navigator.serviceWorker.register('./sw.js').then(function(){return navigator.serviceWorker.ready;});}
 function enable(){
  if(busy||active||!offer||!supported())return;
  var legs=offer.slice(),chosen=offer;busy=true;render('Enabling alerts…');
  // Permission must be requested from the user's tap, especially on iOS.
  var permission;
  try{permission=Notification.permission==='granted'?Promise.resolve('granted'):Notification.requestPermission();}catch(e){permission=Promise.reject(e);}
  var subscription,created=false;
  Promise.resolve(permission).then(function(p){
   if(p!=='granted')throw new Error('Notifications were not allowed.');
   if(offer!==chosen)throw new Error('Journey changed. Start it again.');
   return api('/config');
  }).then(function(config){
   if(!config.publicKey)throw new Error('Journey alerts are not configured.');
   return sw().then(function(reg){return reg.pushManager.getSubscription().then(function(s){
    if(s)return s;
    created=true;return reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes(config.publicKey)});
   });});
  }).then(function(s){
   subscription=s;
   if(offer!==chosen)throw new Error('Journey changed. Start it again.');
   // Keep a stop-capability locally even if a request succeeds but its response is lost.
   var pending={token:token(),expires:legs[legs.length-1].arrive+30*60000,pending:true};save(pending);active=pending;ownedOffer=chosen;
   return api('/subscribe',{token:active.token,subscription:s.toJSON?s.toJSON():s,legs:legs,boarded:boardedCount});
  }).then(function(result){
   active.expires=result.expires;active.pending=false;save(active);busy=false;render('Journey alerts on. You can lock your phone.');
   if(offer!==chosen)stop();else if(boardedCount>0)api('/boarded',{token:active.token,count:boardedCount}).catch(function(){});
  }).catch(function(e){
   busy=false;
   if(e.rejected&&active)clear();
   if(created&&subscription&&!active)subscription.unsubscribe().catch(function(){});
   render(active?'Could not confirm alerts. Tap Stop alerts to clear the request.':(e.rejected||e.message==='Notifications were not allowed.'?e.message:'Journey alerts could not be enabled. The on-screen guide still works.'));
  });
 }
 function stop(){
  if(busy||!active)return;var current=active;busy=true;render('Stopping alerts…');
  api('/stop',{token:current.token}).then(function(){
   // Server deletion is sufficient. Wait before enabling another trip so we do not unsubscribe a new one.
   var release=supported()?navigator.serviceWorker.getRegistration().then(function(r){return r&&r.pushManager.getSubscription();}).then(function(s){if(s)return s.unsubscribe();}).catch(function(){}):Promise.resolve();
   return release.then(function(){clear();busy=false;render('Journey alerts stopped.');});
  }).catch(function(){busy=false;render('Could not confirm stop. Try again when connected; alerts expire automatically.');});
 }
 active=read();render();
 window.TTJourneyAlerts={
  offer:function(legs){offer=legs&&legs.length?legs:null;boardedCount=0;render();},
  end:function(){var owned=offer&&ownedOffer===offer;offer=null;if(owned&&active&&!busy)stop();else render();},
  boarded:function(count){boardedCount=Math.max(boardedCount,count);if(active&&offer&&ownedOffer===offer&&!active.pending&&count>0)api('/boarded',{token:active.token,count:count}).catch(function(){});}
 };
 // Reflect an expired or stopped alert if the planner is revisited in another tab.
 function sync(){var fresh=read();if(!active||!fresh||fresh.token!==active.token)ownedOffer=null;active=fresh;render();}
 window.addEventListener('storage',function(e){if(e.key===KEY&&!busy)sync();});
 document.addEventListener('visibilitychange',function(){if(!document.hidden&&!busy)sync();});
})();
