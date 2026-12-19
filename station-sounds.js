/* Gentle station sounds. Deliberately opt-in, generated on the device. */
(function(){
'use strict';
var storageKey='trainspot-sound-v1',pref={style:'off',lastStyle:'both',volume:35,quiet:true};
var ctx=null,baseline=null,failed=false,pending=false;
function el(id){return document.getElementById(id);}
function styleOK(v){return v==='off'||v==='chime'||v==='click'||v==='both';}
try{var saved=JSON.parse(localStorage.getItem(storageKey)||'null');if(saved&&typeof saved==='object'){
 if(styleOK(saved.style))pref.style=saved.style;
 if(styleOK(saved.lastStyle)&&saved.lastStyle!=='off')pref.lastStyle=saved.lastStyle;
 if(isFinite(Number(saved.volume)))pref.volume=Math.max(0,Math.min(100,Number(saved.volume)));
 if(typeof saved.quiet==='boolean')pref.quiet=saved.quiet;
}}catch(e){}
function save(){try{localStorage.setItem(storageKey,JSON.stringify(pref));}catch(e){}}
function running(){return !!(ctx&&(!ctx.state||ctx.state==='running'));}
function status(){
 var enabled=pref.style!=='off',on=enabled&&running();
 var label=on?'Sound on':enabled?'Enable sound':'Sound off';
 ['soundBtn','displaySound'].forEach(function(id){var b=el(id);b.textContent=label;b.setAttribute('aria-pressed',String(on));b.title=on?'Mute station sounds':'Enable station sounds';});
 el('soundStyle').value=pref.style;
 el('soundVolume').value=String(pref.volume);
 el('soundVolumeLabel').textContent=pref.volume+'%';
 el('soundQuiet').checked=pref.quiet;
 el('soundStatus').textContent=failed?'Audio is unavailable. Try tapping Test sound or check your device volume.':pref.style==='off'?'Sounds are off. Test sound previews the current volume.':running()?'Station sounds are enabled. Changes apply immediately.':'Tap Sound or Test sound to enable audio on this device.';
}
function play(kind,offset){
 if(!running()||pref.volume<=0)return;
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
 try{if(kind==='click'){clack(t);clack(t+.085);}else{bell(440,t);bell(587.33,t+.22);}}catch(e){failed=true;status();}
}
function unlock(preview){
 var AC=window.AudioContext||window.webkitAudioContext;
 if(!AC){failed=true;status();return;}
 if(pending)return;
 try{
  if(!ctx||ctx.state==='closed'){ctx=new AC();ctx.onstatechange=status;}
  failed=false;
  function done(){pending=false;failed=!running();status();if(preview&&running()){
   var selected=pref.style==='off'?pref.lastStyle:pref.style;
   play(selected==='click'?'click':'chime');
   if(selected==='both')play('click',.85);
  }}
  if(!running()&&ctx.resume){pending=true;var p=ctx.resume();if(p&&p.then){p.then(done,function(){pending=false;failed=true;status();});}else done();}
  else done();
 }catch(e){pending=false;failed=true;status();}
}
function toggle(){
 if(pref.style!=='off'&&running()){pref.lastStyle=pref.style;pref.style='off';save();status();return;}
 if(pref.style==='off'){pref.style=pref.lastStyle;save();}
 unlock(true);status();
}
el('soundBtn').onclick=toggle;el('displaySound').onclick=toggle;
el('soundStyle').onchange=function(){pref.style=styleOK(this.value)?this.value:'off';if(pref.style!=='off'){pref.lastStyle=pref.style;unlock(false);}save();status();};
el('soundVolume').oninput=function(){pref.volume=Math.max(0,Math.min(100,Number(this.value)||0));save();el('soundVolumeLabel').textContent=pref.volume+'%';};
el('soundQuiet').onchange=function(){pref.quiet=this.checked;save();status();};
el('soundTest').onclick=function(){unlock(true);};
document.addEventListener('visibilitychange',function(){status();});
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
window.TrainspotSounds={
 reset:function(){baseline=null;},
 update:function(mode,rows,opts){
  if(!opts.fresh){baseline=null;return;}
  var next=snapshot(mode,rows,opts.count||6),event=opts.continuous?compare(baseline,next,opts.now):'';
  baseline=next;
  if(!event||document.hidden||pref.style==='off'||!running()||(pref.quiet&&(opts.hour>=23||opts.hour<6)))return;
  if(event==='advance'){if(pref.style==='click'||pref.style==='both')play('click');}
  else play(pref.style==='click'?'click':'chime');
 }
};
status();
})();
