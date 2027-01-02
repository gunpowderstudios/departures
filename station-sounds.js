/* Gentle station sounds. Supports both synthesised and compatible file audio. */
(function(){
'use strict';
var storageKey='trainspot-sound-v1',pref={style:'both',lastStyle:'both',volume:35,quiet:true,ambient:false,engine:'auto'};
var ctx=null,baseline=null,failed=false,pending=false,mediaReady=false,forceFile=false,typingActive=false,typingFile=false,typingHour=0,keyBuffers={},keyLoading=false,typingPCM={},pcmLoading=false,typingBlobUrl=null,fileAttempt=0;
/* Preload the ding and the two key sounds as soon as the page opens, so nothing waits on the network when a train arrives. */
var raw={},warm={},SOUND_FILES=['station-chime.mp3','retro-key.wav','retro-space.wav'];
SOUND_FILES.forEach(function(path){
 try{var x=new XMLHttpRequest();x.open('GET',path,true);x.responseType='arraybuffer';x.onload=function(){if(x.status===200&&x.response&&x.response.byteLength>44){raw[path]=x.response;if(path!=='station-chime.mp3'&&typeof fillPCM==='function')fillPCM();if(typeof decodeRaw==='function')decodeRaw();}};x.send();}catch(e){}
 try{var a=new Audio();a.preload='auto';a.src=path;warm[path]=a;}catch(e){}
});
function el(id){return document.getElementById(id);}
function styleOK(v){return v==='off'||v==='chime'||v==='click'||v==='both';}
try{var saved=JSON.parse(localStorage.getItem(storageKey)||'null');if(saved&&typeof saved==='object'){
 if(styleOK(saved.style))pref.style=saved.style==='off'?'off':'both';
 if(isFinite(Number(saved.volume)))pref.volume=Math.max(0,Math.min(100,Number(saved.volume)));
 if(typeof saved.quiet==='boolean')pref.quiet=saved.quiet;
 if(typeof saved.ambient==='boolean')pref.ambient=saved.ambient;
}}catch(e){}
function save(){try{localStorage.setItem(storageKey,JSON.stringify(pref));}catch(e){}}
var media=el('stationAudio');
function isIPad(){return /iPad|iPhone|iPod/i.test(navigator.userAgent||'')||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);}
function useFile(){return pref.engine==='file'||(pref.engine==='auto'&&(isIPad()||forceFile||!(window.AudioContext||window.webkitAudioContext)));}
function running(){return useFile()?mediaReady:!!(ctx&&(!ctx.state||ctx.state==='running'));}
function filePlay(kind,customPath){
 if(pref.volume<=0)return;
 var path=customPath||(kind==='typingAlert'?'station-chime.mp3':kind==='prime'?'station-silence.wav':kind==='typing'?'retro-typing.mp3':kind==='both'?'station-preview.mp3':kind==='click'?'station-click.wav':'station-bell.mp3');
 var attempt=++fileAttempt;media.loop=kind==='typing'&&!customPath;
 function reject(){if(attempt!==fileAttempt)return;if(customPath&&typingFile&&typingBlobUrl===customPath){filePlay('typing');return;}mediaReady=false;failed=kind!=='prime';status();}
 try{
  if(media.getAttribute('src')!==path)media.setAttribute('src',path);
  try{media.currentTime=0;}catch(e){}
  try{media.volume=pref.volume/100;}catch(e){}
  var p=media.play();
  if(p&&p.then)p.then(function(){if(attempt!==fileAttempt)return;mediaReady=true;failed=false;status();},reject);
 }catch(e){reject();}
}
media.addEventListener('playing',function(){mediaReady=true;failed=false;status();});
media.addEventListener('error',function(){if(typingFile&&typingBlobUrl&&media.getAttribute('src')===typingBlobUrl){filePlay('typing');return;}mediaReady=false;failed=media.getAttribute('src')!=='station-silence.wav';status();});
function fallback(){failed=true;if(pref.engine==='auto')forceFile=true;status();}

function status(){
 var enabled=pref.style!=='off',on=enabled&&running();
 var label=enabled?'Sound on':'Sound off';
 ['soundBtn','displaySound'].forEach(function(id){var b=el(id);b.textContent=label;b.setAttribute('aria-pressed',String(enabled));b.title=enabled?'Mute station sounds':'Enable station sounds';});
 ['headerSound','displaySoundIcon'].forEach(function(id){var b=el(id);b.setAttribute('aria-pressed',String(enabled));b.setAttribute('aria-label',enabled?'Mute station sounds':'Enable station sounds');b.title=enabled?'Mute station sounds':'Enable station sounds';});
 el('soundStyle').value=pref.style;
 el('soundVolume').value=String(pref.volume);
 el('soundVolumeLabel').textContent=pref.volume+'%';
 el('soundQuiet').checked=pref.quiet;
 el('soundAmbient').checked=pref.ambient;ambSync(); el('soundEngine').value=pref.engine;
 el('soundStatus').textContent=failed?'Audio could not start. Tap Test sound again, try Compatible audio files, or check your device volume.':pref.style==='off'?'Sounds are off. Test sound previews the current volume.':running()?(useFile()?'Compatible audio ready. Use device volume if needed.':'Station sounds are enabled. Changes apply immediately.'):'Sound is enabled. Tap the board once to activate audio on this device.';
}
function play(kind,offset){
 if(!running()||pref.volume<=0)return;
 if(useFile()){filePlay(kind);return;}
 var t=ctx.currentTime+.018+(offset||0),v=pref.volume/100;
 function gainAt(g,when,peak,end){
  g.gain.setValueAtTime(.0001,when);
  g.gain.exponentialRampToValueAtTime(Math.max(.0002,peak*v),when+.018);
  g.gain.exponentialRampToValueAtTime(.0001,when+end);
 }
 function bell(hz,when){
  var o=ctx.createOscillator(),g=ctx.createGain(),o2=ctx.createOscillator(),g2=ctx.createGain();
  o.type='sine';o.frequency.value=hz;gainAt(g,when,.22,.54);o.connect(g);g.connect(ctx.destination);
  o2.type='sine';o2.frequency.value=hz*2.01;gainAt(g2,when,.035,.28);o2.connect(g2);g2.connect(ctx.destination);
  o.start(when);o.stop(when+.55);o2.start(when);o2.stop(when+.29);
 }
 function clack(when){
  var n=Math.max(1,Math.floor(ctx.sampleRate*.06)),buf=ctx.createBuffer(1,n,ctx.sampleRate),a=buf.getChannelData(0);
  for(var i=0;i<n;i++){var f=i/n;a[i]=(Math.random()*2-1)*Math.pow(1-f,4);}
  var src=ctx.createBufferSource(),g=ctx.createGain(),filter=ctx.createBiquadFilter();
  src.buffer=buf;filter.type='bandpass';filter.frequency.value=820;filter.Q.value=.75;
  g.gain.setValueAtTime(.17*v,when);src.connect(filter);filter.connect(g);g.connect(ctx.destination);src.start(when);
 }
 try{if(kind==='click'){clack(t);clack(t+.085);}else{bell(440,t);bell(587.33,t+.22);}}catch(e){fallback();}
}
function unlock(preview){
 var AC=window.AudioContext||window.webkitAudioContext;
 if(useFile()){if(preview||!mediaReady)filePlay(preview?(pref.style==='off'?pref.lastStyle:pref.style):'prime');return;}
 if(!AC){fallback();return;}
 if(pending)return;
 try{
  if(!ctx||ctx.state==='closed'){ctx=new AC();ctx.onstatechange=status;keyBuffers={};keyLoading=false;loadKeys();}
  failed=false;
  function done(){pending=false;if(!running()){fallback();return;}failed=false;status();if(preview&&running()){
   var selected=pref.style==='off'?pref.lastStyle:pref.style;
   if(selected==='click'&&flapsOn())flapPreview();else play(selected==='click'?'click':'chime');
   if(selected==='both'){if(flapsOn())setTimeout(flapPreview,850);else play('click',.85);}
  }}
  if(!running()&&ctx.resume){pending=true;var p=ctx.resume();if(p&&p.then){p.then(done,function(){pending=false;fallback();});}else done();}
  else done();
 }catch(e){pending=false;failed=true;status();}
}
// First load silently prepares audio. Browsers with autoplay restrictions
// can finish activation during the user's first click.
function primeStartup(){
 if(pref.style==='off'||pref.volume<=0)return;
 if(useFile()){filePlay('prime');return;}
 try{
  var AC=window.AudioContext||window.webkitAudioContext;
  if(!ctx||ctx.state==='closed'){ctx=new AC();ctx.onstatechange=status;keyBuffers={};keyLoading=false;loadKeys();}
  status();
 }catch(e){fallback();if(useFile())filePlay('prime');}
}
document.addEventListener('click',function(e){
 if(pref.style==='off'||pref.volume<=0||running()||pending)return;
 var t=e.target;
 while(t&&t!==document){
  if(['headerSound','displaySoundIcon','soundBtn','displaySound','soundTest','soundStyle','soundEngine','soundVolume','soundQuiet'].indexOf(t.id)>=0)return;
  t=t.parentNode;
 }
 unlock(false);
},true);
// Background station sounds: optional and off by default. Browsers need a tap before sound can start,
// so after a reload it resumes on the first tap. It pauses when the tab is hidden and in quiet hours.
var amb=null;
function ambQuiet(){var h=new Date().getHours();return pref.quiet&&(h>=21||h<6);}
function ambVol(){return Math.max(0,Math.min(1,pref.volume/100*.6));}
function ambSync(){
 var want=pref.ambient&&pref.style!=='off'&&pref.volume>0&&!document.hidden&&!ambQuiet();
 if(want){
  if(!amb){try{amb=new Audio('station-ambience.mp3');amb.loop=true;amb.preload='auto';}catch(e){return;}}
  try{amb.volume=ambVol();if(amb.paused){var p=amb.play();if(p&&p.catch)p.catch(function(){});}}catch(e){}
 }else if(amb&&!amb.paused){try{amb.pause();}catch(e){}}
}
document.addEventListener('click',function(){if(pref.ambient&&(!amb||amb.paused))ambSync();},true);
document.addEventListener('keydown',function(){if(pref.ambient&&(!amb||amb.paused))ambSync();},true);
document.addEventListener('visibilitychange',ambSync);
setInterval(ambSync,60000);
// First visit: the first tap plays the ding and two key taps once, so new visitors hear what the board sounds like.
// Browsers only allow sound after a tap, so it cannot play on load. Quiet hours are respected.
(function(){
 var flag='trainspot-welcome-sound-v1';
 try{if(localStorage.getItem(flag))return;}catch(e){return;}
 function first(e){
  document.removeEventListener('click',first,true);document.removeEventListener('keydown',first,true);
  try{localStorage.setItem(flag,'1');}catch(x){}
  var hour=new Date().getHours();
  if(pref.style==='off'||pref.volume<=0||(pref.quiet&&(hour>=21||hour<6)))return;
  var t=e&&e.target;while(t&&t!==document){if(['headerSound','displaySoundIcon','soundBtn','displaySound','soundTest','soundStyle'].indexOf(t.id)>=0)return;t=t.parentNode;}
  // The ding, then a key tap and a space-bar tap.
  if(!pref.ambient){try{var bg=new Audio('station-ambience.mp3'),bv=Math.min(1,ambVol()*1.5),t0=Date.now();bg.volume=0;var bp=bg.play();if(bp&&bp.catch)bp.catch(function(){});
   var iv=setInterval(function(){var el2=(Date.now()-t0)/1000,f=el2<1?el2:el2>8?Math.max(0,(10-el2)/2):1;try{bg.volume=Math.max(0,Math.min(1,bv*f));}catch(x){}if(el2>=10){clearInterval(iv);try{bg.pause();}catch(x){}}},100);}catch(x){}}
  [['station-chime.mp3',0],['retro-key.wav',650],['retro-space.wav',900]].forEach(function(x){
   setTimeout(function(){try{var a=warm[x[0]]||new Audio(x[0]);try{a.currentTime=0;}catch(z){}a.volume=Math.max(0,Math.min(1,pref.volume/100*(x[1]?1.4:1)));var p=a.play();if(p&&p.catch)p.catch(function(){});}catch(err){}},x[1]);
  });
 }
 document.addEventListener('click',first,true);document.addEventListener('keydown',first,true);
})();
function toggle(){
 if(pref.style!=='off'){typingEnd();flapStop();}
 if(pref.style!=='off'){pref.lastStyle=pref.style;pref.style='off';try{media.pause();}catch(e){}save();status();return;}
 if(pref.style==='off'){pref.style=pref.lastStyle;save();}
 unlock(true);status();
}
el('soundBtn').onclick=toggle;el('displaySound').onclick=toggle;el('headerSound').onclick=toggle;el('displaySoundIcon').onclick=toggle;
el('soundStyle').onchange=function(){typingEnd();pref.style=styleOK(this.value)?this.value:'off';if(pref.style!=='off'){pref.lastStyle=pref.style;unlock(false);}save();status();};
el('soundVolume').oninput=function(){pref.volume=Math.max(0,Math.min(100,Number(this.value)||0));if(pref.volume===0)typingEnd();save();el('soundVolumeLabel').textContent=pref.volume+'%';};
el('soundAmbient').onchange=function(){pref.ambient=this.checked;save();ambSync();status();};
el('soundQuiet').onchange=function(){pref.quiet=this.checked;save();status();};
el('soundTest').onclick=function(){unlock(true);};
el('soundEngine').onchange=function(){typingEnd();pref.engine=this.value;forceFile=false;failed=false;mediaReady=false;try{media.pause();}catch(e){}save();status();};
document.addEventListener('visibilitychange',function(){status();});
/* Reuse the actual Ask Reeves samples. Compatible iPads use a short loop of those clicks. */
function keyPath(name){return name==='alert'?'station-chime.mp3':'retro-'+name+'.wav';}
function decodeRaw(){
 if(!ctx||!ctx.decodeAudioData)return;
 ['key','space','alert'].forEach(function(name){
  var path=keyPath(name);if(keyBuffers[name]||!raw[path]||decoding[name])return;decoding[name]=true;
  try{ctx.decodeAudioData(raw[path].slice(0),function(b){keyBuffers[name]=b;},function(){decoding[name]=false;});}catch(e){decoding[name]=false;}
 });
}
var decoding={};
function loadKeys(){
 if(keyLoading||!ctx||!ctx.decodeAudioData)return;keyLoading=true;decoding={};
 ['key','space','alert'].forEach(function(name){
  var path=keyPath(name);
  if(raw[path]){decodeRaw();return;}
  try{var x=new XMLHttpRequest();x.open('GET',path,true);x.responseType='arraybuffer';x.onload=function(){if(x.status===200&&x.response){raw[path]=x.response;decodeRaw();}};x.send();}catch(e){}
 });
}
function fillPCM(){['key','space'].forEach(function(name){var r=raw['retro-'+name+'.wav'];if(r&&!typingPCM[name]&&r.byteLength>44)typingPCM[name]=new Uint8Array(r.slice(0));});}
/* Assemble each destination's compatible audio with the correct actual key sample
   for every character. A timed click loop remains available on older browsers. */
function loadTypingPCM(){
 if(pcmLoading||!window.Blob||!(window.URL||window.webkitURL))return;pcmLoading=true;fillPCM();
 ['key','space'].forEach(function(name){
  if(typingPCM[name])return;try{var x=new XMLHttpRequest();x.open('GET','retro-'+name+'.wav',true);x.responseType='arraybuffer';
   x.onload=function(){if(x.status===200&&x.response&&x.response.byteLength>44)typingPCM[name]=new Uint8Array(x.response);};x.send();
  }catch(e){}
 });
}
function makeTypingAudio(label){
 var key=typingPCM.key,space=typingPCM.space,URLApi=window.URL||window.webkitURL;
 if(!key||!space||!label||!URLApi||!URLApi.createObjectURL)return null;
 try{
  var chars=String(label).slice(0,120),step=3969;
  var total=chars.length*step*2,bytes=new Uint8Array(44+total),view=new DataView(bytes.buffer);
  bytes.set(key.subarray(0,44),0);view.setUint32(4,36+total,true);view.setUint32(40,total,true);
  for(var i=0;i<chars.length;i++){
   var clip=chars.charAt(i)===' '?space:key;
   bytes.set(clip.subarray(44,44+step*2),44+i*step*2);
  }
  return URLApi.createObjectURL(new window.Blob([bytes],{type:'audio/wav'}));
 }catch(e){return null;}
}
function canType(hour){return !document.hidden&&pref.volume>0&&(pref.style==='click'||pref.style==='both')&&running()&&!(pref.quiet&&(hour>=21||hour<6));}
function typingStart(hour,label){
 typingEnd();typingHour=hour;if(!canType(hour))return;
 typingActive=true;
 if(useFile()){typingFile=true;loadTypingPCM();typingBlobUrl=makeTypingAudio(label);filePlay('typing',typingBlobUrl);}else loadKeys();
}
function typingKey(space){
 if(!typingActive||typingFile||!canType(typingHour))return;
 var b=keyBuffers[space?'space':'key']||keyBuffers.key;if(!b)return;
 try{var src=ctx.createBufferSource(),g=ctx.createGain();src.buffer=b;g.gain.value=pref.volume/100;src.connect(g);g.connect(ctx.destination);src.start(ctx.currentTime);}catch(e){}
}
function typingEnd(){
 typingActive=false;
 if(typingFile){typingFile=false;++fileAttempt;try{media.loop=false;media.pause();media.currentTime=0;}catch(e){}if(typingBlobUrl){try{(window.URL||window.webkitURL).revokeObjectURL(typingBlobUrl);}catch(e){}typingBlobUrl=null;try{media.setAttribute('src','station-preview.mp3');}catch(e){}}}
}
/* Train Flip's split-flap board: one soft tick each time a flap falls (flaps.js calls flap()). Many flaps falling together blend into a flutter,
   because ticks are at least 24ms apart. Compatible audio can only play a file, so there it loops a short flutter until the flaps stop. */
var flapBuffers=[],flapLast=0,flapFile='',flapLooping=false,flapTimer=0;
function flapsOn(){return !!(window.TTFlaps&&window.TTFlaps.active());}
// A tick is muffled noise that starts fast and dies away within 45ms.
function flapWave(rate,brightness){
 var n=Math.floor(rate*.045),out=[],low=0,smooth=1-Math.exp(-2*Math.PI*brightness/rate);
 for(var i=0;i<n;i++){low+=((Math.random()*2-1)-low)*smooth;out.push(low*Math.min(1,i/(rate*.0015))*Math.pow(1-i/n,3));}
 var peak=out.reduce(function(m,x){return Math.max(m,Math.abs(x));},.001);
 return out.map(function(x){return x/peak;});
}
function flapLoop(){
 if(flapFile||!window.Blob||!(window.URL||window.webkitURL))return flapFile;
 try{
  var rate=22050,n=Math.floor(rate*1.2),mix=[],view=new DataView(new ArrayBuffer(44+n*2)),i,t;
  for(i=0;i<n;i++)mix.push(0);
  for(t=0;t<1.2;t+=.03+Math.random()*.015){var level=.12+Math.random()*.1,start=Math.floor(t*rate);flapWave(rate,1300+Math.random()*900).forEach(function(x,j){mix[(start+j)%n]+=x*level;});}
  ['RIFF','WAVE','fmt ','data'].forEach(function(s,k){for(var j=0;j<4;j++)view.setUint8([0,8,12,36][k]+j,s.charCodeAt(j));});
  view.setUint32(4,36+n*2,true);view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,rate,true);view.setUint32(28,rate*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);view.setUint32(40,n*2,true);
  for(i=0;i<n;i++)view.setInt16(44+i*2,Math.max(-1,Math.min(1,mix[i]))*32767,true);
  flapFile=(window.URL||window.webkitURL).createObjectURL(new window.Blob([view.buffer],{type:'audio/wav'}));
 }catch(e){}
 return flapFile;
}
function flapStop(){
 clearTimeout(flapTimer);if(!flapLooping)return;flapLooping=false;
 if(media.getAttribute('src')!==flapFile)return;
 ++fileAttempt;try{media.loop=false;media.pause();media.setAttribute('src','station-preview.mp3');}catch(e){}
}
function flapTick(){
 if(useFile()){
  if(!flapLooping){
   // A chime may be using the player; let it finish.
   if(!media.paused||!flapLoop())return;
   flapLooping=true;filePlay('flap',flapFile);media.loop=true;
  }
  clearTimeout(flapTimer);flapTimer=setTimeout(flapStop,220);return;
 }
 var now=ctx.currentTime;if(now>=flapLast&&now-flapLast<.024)return;flapLast=now;
 try{
  if(!flapBuffers.length||flapBuffers[0].sampleRate!==ctx.sampleRate)flapBuffers=[1200,1500,1800,2200].map(function(b){var w=flapWave(ctx.sampleRate,b),buf=ctx.createBuffer(1,w.length,ctx.sampleRate);var d=buf.getChannelData(0);for(var i=0;i<w.length;i++)d[i]=w[i];return buf;});
  var src=ctx.createBufferSource(),g=ctx.createGain();src.buffer=flapBuffers[Math.floor(Math.random()*flapBuffers.length)];
  g.gain.value=pref.volume/100*(.14+Math.random()*.12);src.connect(g);g.connect(ctx.destination);src.start(now);
 }catch(e){}
}
function flap(hour){if(canType(hour))flapTick();}
// Turning the sound on, or Test sound, gives a second of flapping.
function flapPreview(){var left=26,iv=setInterval(function(){if(!left--||!running()||pref.volume<=0){clearInterval(iv);return;}flapTick();},38);}
function snapshot(mode,rows,count){
 var map=Object.create(null),first=null,visible=[];
 rows.forEach(function(d,i){
  var item,key;
  if(mode==='bus'){
   key=d.soundId||'';
   item={key:key,at:Number(d.arrival),status:'forecast',platform:''};
  }else{
   var t=d.departs||{},e=t.estimate||{},p=d.platform||{},train=d.train||{},dest=d.destination||{};
   key=t.scheduled?[train.uid||train.headcode||'',t.scheduled,dest.name||''].join('|'):'';
   item={key:key,at:Date.parse(e.at||t.scheduled),status:e.type||'no_information',platform:p.type==='known'?String(p.number||''):'',delay:typeof t.delay_minutes==='number'?t.delay_minutes:null};
  }
  if(i===0&&key)first=item;
  if(!key||map[key])return;
  map[key]=item;if(i<count)visible.push(item);
 });
 return {mode:mode,map:map,first:first,visible:visible};
}
function compare(old,next,now){
 if(!old||old.mode!==next.mode)return '';
 var changed=next.visible.some(function(b){
  var a=old.map[b.key];if(!a)return false;
  if(next.mode==='bus')return isFinite(a.at)&&isFinite(b.at)&&b.at-a.at>=180000;
  if(a.status!==b.status&&(a.status==='cancelled'||b.status==='cancelled'||b.status==='delayed_no_estimate'))return true;
  if(a.platform&&b.platform&&a.platform!==b.platform)return true;
  if(a.delay!==null&&b.delay!==null&&Math.abs(a.delay-b.delay)>=3)return true;
  return a.delay===null&&b.delay!==null&&b.delay>=5;
 });
 if(changed)return 'change';
 var a=old.first,b=next.first;
 if(a&&(!b||a.key!==b.key)&&!next.map[a.key]&&a.status!=='cancelled'&&isFinite(a.at)&&a.at<=now+90000&&a.at>=now-300000)return 'advance';
 return '';
}
function typingAlert(hour){
 if(document.hidden||pref.volume<=0||!running()||(pref.style!=='both'&&pref.style!=='chime')||(pref.quiet&&(hour>=21||hour<6)))return 0;
 if(useFile()){filePlay('typingAlert');return 3300;}
 var buffer=keyBuffers.alert;
 if(buffer){try{var source=ctx.createBufferSource(),gain=ctx.createGain();source.buffer=buffer;gain.gain.value=pref.volume/100;source.connect(gain);gain.connect(ctx.destination);source.start(ctx.currentTime);return Math.ceil(buffer.duration*1000)+100;}catch(e){}}
 // If decoding is unavailable, fall back to the original chime.
 play('chime');return 950;
}
window.TrainspotSounds={
 typingAlert:typingAlert,
 reset:function(){baseline=null;typingEnd();},typingStart:typingStart,typingKey:typingKey,typingEnd:typingEnd,flap:flap,
 update:function(mode,rows,opts){
  if(!opts.fresh){baseline=null;return;}
  var next=snapshot(mode,rows,opts.count||6),event=opts.continuous?compare(baseline,next,opts.now):'';
  baseline=next;
  if(!event||document.hidden||pref.style==='off'||!running()||(pref.quiet&&(opts.hour>=21||opts.hour<6)))return;
  if(event==='advance'){if(!opts.typing&&!flapsOn()&&(pref.style==='click'||pref.style==='both'))play('click');}
  else if(!opts.typing||pref.style==='click')play(pref.style==='click'?'click':'chime');
  return event;
 }
};
if(useFile())loadTypingPCM();
status();
primeStartup();
})();
