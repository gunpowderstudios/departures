/* Tim’s Timetable installation & always-on display. No native install needed. */
(function(){
'use strict';
var root=document.documentElement,display=false,awake=false,lock=null,requesting=false,prompt=null,wasFull=false,awakeError=false,dockTimer=null,dockVisible=false;
function el(id){return document.getElementById(id);}
function read(k){try{return localStorage.getItem('trainspot-display-'+k)==='1';}catch(e){return false;}}
function record(k,v){try{localStorage.setItem('trainspot-display-'+k,v?'1':'0');}catch(e){}}
function standalone(){return navigator.standalone===true||!!(window.matchMedia&&(window.matchMedia('(display-mode: standalone)').matches||window.matchMedia('(display-mode: fullscreen)').matches));}
function full(){return !!(document.fullscreenElement||document.webkitFullscreenElement);}
function wantsLock(){return awake||display;}
function status(){
 var msg=lock&&!lock.released?'Screen awake':wantsLock()?(navigator.wakeLock?(awakeError?'Screen lock unavailable — check device sleep settings.':'Requesting screen lock…'):'Use the device’s Auto-Lock or screen timeout settings.'): 'Screen follows device sleep settings.';
 el('displayStatus').textContent=msg;
 var hint=el('displayHint'),parts=[];
 if(display&&!full()&&!standalone())parts.push('For a borderless board, install from the browser menu or Home Screen.');
 if(display&&(!navigator.wakeLock||awakeError))parts.push('Set screen timeout manually to keep the board visible.');
 hint.textContent=parts.join(' ');hint.hidden=!parts.length;
}
function releaseLock(){
 if(lock){var old=lock;lock=null;try{var p=old.release();if(p&&p.catch)p.catch(function(){});}catch(e){}}
 status();
}
function syncLock(){
 if(!wantsLock()||document.hidden){releaseLock();return;}
 if(lock&&!lock.released||requesting||!navigator.wakeLock){status();return;}
 requesting=true;awakeError=false;status();
 navigator.wakeLock.request('screen').then(function(s){
  requesting=false;
  if(!wantsLock()||document.hidden){try{s.release().catch(function(){});}catch(e){}status();return;}
  lock=s;
  s.addEventListener('release',function(){if(lock===s){lock=null;awakeError=true;status();}});
  status();
 }).catch(function(){requesting=false;awakeError=true;status();});
}
function updateInstall(){
 var installed=standalone()||el('installBtn').getAttribute('data-installed')==='1';
 el('installBtn').disabled=installed;
 el('installBtn').textContent=installed?'App installed':'Install app';
}
window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();prompt=e;updateInstall();});
window.addEventListener('appinstalled',function(){prompt=null;el('installBtn').setAttribute('data-installed','1');updateInstall();});
el('installBtn').onclick=function(){
 if(prompt){var p=prompt;prompt=null;try{var result=p.prompt();if(result&&result.catch)result.catch(function(){el('installHelp').open=true;});if(p.userChoice)p.userChoice.then(updateInstall,updateInstall);}catch(e){el('installHelp').open=true;}}
 else{el('installHelp').open=true;el('installHelp').scrollIntoView({block:'nearest'});}
};
function dialogOpen(){
 return el('overlay').className.indexOf('open')>=0||el('locationOverlay').className.indexOf('open')>=0;
}
function hideDock(){
 clearTimeout(dockTimer);dockTimer=null;
 dockVisible=false;root.classList.remove('dock-visible');el('displayMenuBtn').setAttribute('aria-expanded','false');el('settingsBtn').setAttribute('aria-expanded','false');
}
function scheduleDock(){
 clearTimeout(dockTimer);
 dockTimer=setTimeout(function(){
  if(dialogOpen()){scheduleDock();return;}
  hideDock();
 },8000);
}
function showDock(){
 dockVisible=true;root.classList.add('dock-visible');el(display?'displayMenuBtn':'settingsBtn').setAttribute('aria-expanded','true');scheduleDock();
}
// The cog is the only entry to the display controls; nearby buttons stay live.
el('displayMenuBtn').onclick=el('settingsBtn').onclick=function(){if(dockVisible)hideDock();else showDock();};
document.addEventListener('click',function(e){
 if(dialogOpen()||!dockVisible)return;
 var t=e.target;
 while(t&&t!==document){
  if(t.id==='displayMenuBtn'||t.id==='settingsBtn'||t.id==='displayMenu'){scheduleDock();return;}
  t=t.parentNode;
 }
 hideDock();
},true);
[['menuLive','liveBtn'],['menuRefresh','refreshBtn'],['menuPrev','prevPage'],['menuNext','nextPage'],['menuLocation','locationBtn']].forEach(function(pair){
 el(pair[0]).onclick=function(){if(pair[0]==='menuLocation')hideDock();el(pair[1]).onclick();};
});
var openSettings=el('menuSettings').onclick;el('menuSettings').onclick=function(){hideDock();openSettings();};
document.addEventListener('change',function(){if(dockVisible)scheduleDock();});
document.addEventListener('focusin',function(){if(dockVisible)scheduleDock();});
function applyDisplay(on){
 display=on;hideDock();root.classList.toggle('display-mode',on);(on?el('displayStopGroup'):el('busQuick')).appendChild(el('busStop'));el('exitDisplay').hidden=!on;record('mode',on);
 syncLock();status();
}
function startDisplay(){
 if(display)return;
 if(el('overlay').className.indexOf('open')>=0)el('cancelBtn').click();
 el('liveBtn').click();applyDisplay(true);
 var fn=root.requestFullscreen||root.webkitRequestFullscreen;
 if(!full()&&fn){try{var p=fn.call(root);if(p&&p.catch)p.catch(status);}catch(e){status();}}
}
function stopDisplay(){
 applyDisplay(false);
 var fn=document.exitFullscreen||document.webkitExitFullscreen;
 if(full()&&fn){try{var p=fn.call(document);if(p&&p.catch)p.catch(function(){});}catch(e){}}
 el('settingsBtn').focus();
}
function fullChanged(){
 var active=full();if(wasFull&&!active&&display)applyDisplay(false);
 wasFull=active;status();
}
el('displayBtn').onclick=startDisplay;
el('settingsDisplayBtn').onclick=startDisplay;
el('exitDisplay').onclick=stopDisplay;
el('keepAwake').onchange=function(){awake=this.checked;record('awake',awake);syncLock();};
document.addEventListener('fullscreenchange',fullChanged);
document.addEventListener('webkitfullscreenchange',fullChanged);
document.addEventListener('visibilitychange',function(){if(document.hidden){hideDock();releaseLock();}else syncLock();});
window.addEventListener('pageshow',syncLock);
window.addEventListener('pagehide',releaseLock);
document.addEventListener('keydown',function(e){
 if(el('overlay').className.indexOf('open')>=0||el('locationOverlay').className.indexOf('open')>=0)return;
 if(e.target&&/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName))return;
 if(e.ctrlKey||e.metaKey||e.altKey||e.repeat)return;
 var key=(e.key||'').toLowerCase();
 if(dockVisible)scheduleDock();
 if(key==='f'||e.keyCode===70){e.preventDefault();if(display)stopDisplay();else startDisplay();}
 else if(key==='escape'||e.keyCode===27){if(dockVisible)hideDock();else if(display&&!full())stopDisplay();}
});
// Check for updates: asks the server for the newest page, clears cached copies and reloads from the server.
function updateMsg(t){var n=el('updateStatus');if(n)n.textContent=t;}
el('menuUpdate').onclick=function(){
 var current=((document.querySelector('.version-stamp')||{}).textContent||'').replace(/\s/g,'');
 updateMsg('Checking for updates…');
 var x=new XMLHttpRequest();x.open('GET','index.html?check='+Date.now(),true);x.timeout=15000;
 try{x.setRequestHeader('Cache-Control','no-cache');}catch(e){}
 x.onload=function(){
  var m=x.status===200&&/aria-label="App version">(v[0-9.]+)</.exec(x.responseText),latest=m&&m[1];
  if(!latest){updateMsg('Could not check just now. Try again soon.');return;}
  updateMsg(latest===current?'Up to date ('+latest+'). Reloading from the server…':'Update '+latest+' found. Installing…');
  function go(){location.href=location.pathname+'?updated='+Date.now();}
  try{
   if(window.caches&&caches.keys)caches.keys().then(function(keys){return Promise.all(keys.map(function(k){return caches.delete(k);}));}).then(go,go);
   else setTimeout(go,600);
  }catch(e){setTimeout(go,600);}
 };
 x.onerror=x.ontimeout=function(){updateMsg('Could not reach the server. Check your connection.');};
 try{x.send();}catch(e){updateMsg('Could not check just now. Try again soon.');}
};
if(location.search.indexOf('updated=')>=0&&window.history&&history.replaceState){try{history.replaceState(null,'',location.pathname);}catch(e){}}
awake=read('awake');el('keepAwake').checked=awake;applyDisplay(read('mode'));updateInstall();
if('serviceWorker' in navigator){navigator.serviceWorker.register('./sw.js').catch(function(){});}
})();
