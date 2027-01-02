/* Train Flip's split-flap train board, like the boards at London stations in the 1970s and 80s.
   index.html builds the train page as usual, then calls TTFlaps.render(), which puts flaps over the text in each cell and in an opened train's calling points.
   TTFlaps.head() does the same for the station name, clock and next train; the clock's tick calls it every second.
   The real text stays in the page for screen readers and is only hidden from view, so everything that reads or taps a row still works.
   Trains only: buses, the other themes and Readable text never see any of this. The look is in flaps.css, which only applies under html.flaps. */
(function(){
'use strict';
var root=document.documentElement,LATE='!',DIGIT_MS=75,NAME_MS=130,ROW_MS=130,ANIMATED_ROWS=14;
var slots=[],pending=false,ruler=null,hour=new Date().getHours(),names=[],panel={key:'',lines:[]},heads=null,planned=[];
var HEADS=[['stationName','name'],['clock','time'],['seconds','secs'],['nextTime','word'],['nextDest','name']];
function active(){
 var b=document.body;
 return !!b&&root.getAttribute('data-theme')==='flip'&&!root.classList.contains('readable-text')&&(b.classList.contains('trip-page')||b.classList.contains('retro')&&!b.classList.contains('bus-mode'));
}
function still(){return document.hidden||!!(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches);}
function el(cls,parent){var e=document.createElement('span');e.className=cls;if(parent)parent.appendChild(e);return e;}

/* One flap: a top half, a bottom half, and a leaf that falls from one to the other. faces: 0 top, 1 bottom, 2 leaf front, 3 leaf back.
   A value is its text, with LATE in front when it should be yellow, so the colour always travels with the words. */
function flap(cls){
 var e=el('flap '+cls),f={el:e,v:'',run:0,faces:[]};
 function half(side,parent){f.faces.push(el('flap-text',el('flap-half flap-'+side,parent)));}
 half('up',e);half('dn',e);f.leaf=el('flap-leaf',e);half('up',f.leaf);half('dn',f.leaf);
 return f;
}
function words(v){return v.charAt(0)===LATE?v.slice(1):v;}
function late(v){return v.charAt(0)===LATE?LATE:'';}
// The text is drawn by CSS from data-v, so it never gets into the row's own text.
function paint(f,i,v){
 var x=f.faces[i],t=words(v),size='';
 x.setAttribute('data-v',t);x.className='flap-text'+(late(v)?' flap-late':'')+(t==='CANCELLED'?' flap-cancelled':'');
 if(f.room&&ruler&&t.length>1){ruler.font=f.font;var w=ruler.measureText(t).width+t.length*f.gap;if(w>f.room)size=Math.floor(f.size*f.room/w*10)/10+'px';}
 x.style.fontSize=size;
 // The gap across small letters looks like crossing out, so it's drawn fainter there.
 if(i===0)f.el.classList.toggle('flap-small',!!size&&parseFloat(size)<21);
}
function settle(f,v){f.run++;f.v=v;f.leaf.classList.remove('go');for(var i=0;i<4;i++)paint(f,i,v);}
// Fall through each value in turn. A newer change cancels an older one that is still going.
function drop(f,list,ms,wait){
 var me=++f.run,i=0;f.target=list[list.length-1];
 function next(){
  if(me!==f.run)return;
  if(i>=list.length)return;
  if(still()){settle(f,list[list.length-1]);return;}
  var from=f.v,to=list[i++];f.v=to;
  paint(f,1,from);paint(f,2,from);paint(f,0,to);paint(f,3,to);
  f.leaf.style.webkitAnimationDuration=f.leaf.style.animationDuration=ms+'ms';
  f.leaf.classList.remove('go');void f.leaf.offsetWidth;f.leaf.classList.add('go');
  if(!f.mute&&window.TrainspotSounds&&window.TrainspotSounds.flap)window.TrainspotSounds.flap(hour);
  setTimeout(function(){if(me!==f.run)return;paint(f,1,to);f.leaf.classList.remove('go');next();},ms+12);
 }
 setTimeout(next,wait);
}
// Digits count up to the new one, as the real ones did, because they can only turn one way.
function digitSteps(from,to){
 var a=words(from),b=words(to),out=[],n=/\d/.test(a)?+a:-1;
 if(!/\d/.test(b))return [to];
 while(String(n)!==b){n=(n+1)%10;out.push(late(to)+n);}
 return out;
}
// Names pass a few others from the same column on the way.
function nameSteps(from,to,pool){
 var others=pool.filter(function(p,i){return p!==to&&p!==from&&words(p)&&pool.indexOf(p)===i;}),out=[];
 while(out.length<3&&others.length)out.push(others.splice(Math.floor(Math.random()*others.length),1)[0]);
 out.push(to);return out;
}
function show(f,to,steps,ms,wait,quiet){
 var going=f.target===undefined?f.v:f.target;
 if(going===to)return;
 if(quiet||words(going)===words(to)){settle(f,to);f.target=to;return;}
 drop(f,steps(f.v,to),ms,wait);
}

function isTime(t){return /^\d\d:\d\d$/.test(t);}
// kind: 'time' is four digits with a colon, 'secs' two digits, 'name' one flap lined up left, 'word' one flap centred.
function build(kind,cls){
 var s={kind:kind,box:el('flapbox flapbox-'+kind+(cls?' '+cls:'')),flaps:[]};
 s.box.setAttribute('aria-hidden','true');
 (kind==='time'?[0,1,3,4]:kind==='secs'?[0,1]:[0]).forEach(function(k){
  if(k===3)el('flap-colon',s.box).setAttribute('data-v',':');
  var f=flap(kind==='name'?'flap-left':'');s.flaps.push(f);s.box.appendChild(f.el);
 });
 return s;
}
function showDigits(s,v,steps,wait,quiet){
 var t=words(v).replace(':','');if(s.kind==='time')s.box.classList.toggle('flapbox-blank',!t);
 s.flaps.forEach(function(f,i){show(f,t?late(v)+t.charAt(i):'',steps,DIGIT_MS,wait,quiet);});
}
function stop(s){if(s)s.flaps.forEach(function(f){f.run++;});}

/* Station name, clock and next train. The page keeps writing to the real elements; the flaps sit beside them and copy the text. */
function attachHeads(){
 if(!heads)heads=HEADS.map(function(h){
  var from=document.getElementById(h[0]),s=build(h[1],'flaphead flaphead-'+h[0]);
  from.classList.add('flap-said');from.parentNode.insertBefore(s.box,from.nextSibling);
  if(h[0]==='seconds')s.flaps.forEach(function(f){f.mute=true;});
  s.from=from;return s;
 });
 // Heights follow the size the page gives the clock and the next train's time.
 // The station name and clock are always the same size, so if a long name won't fit beside the clock, both get smaller together.
 // The numbers are parts of the flap height, from flaps.css: the clock and seconds are 3.3 wide, and a name has .22 of padding.
 function px(i){return parseFloat(window.getComputedStyle(heads[i].from).fontSize)||20;}
 var top=Math.max(38,px(1)*1.12),next=Math.max(34,px(3)*1.25),strip=heads[0].box.parentNode,row=strip.parentNode.clientWidth,letters=7.5,t=heads[0].from.textContent.trim().toUpperCase();
 pen();if(ruler){ruler.font='400 100px "Flap Condensed","Roboto Condensed","Arial Narrow",Arial,sans-serif';letters=ruler.measureText(t).width/100+t.length*.025;}
 var name=letters*.64+.22;
 if(row){
  var beside=(row-20-(parseFloat(window.getComputedStyle(strip.parentNode).columnGap)||12))/(name+3.3),stack=beside<28,date=document.getElementById('date');
  // On wider screens the date can be wider than the clock above it.
  if(date&&window.getComputedStyle(date).whiteSpace==='nowrap')beside=Math.min(beside,(row-40-date.offsetWidth)/name);
  // A very long name gets a row of its own, above the clock.
  strip.parentNode.classList.toggle('flap-stack',stack);
  top=Math.max(20,Math.min(top,stack?(row-12)/name:beside));
 }
 top=Math.floor(top);heads[0].box.style.maxWidth=Math.ceil(Math.max(7.4*top,name*top+12))+'px';
 [top,top,Math.max(20,top*.46),next,next].forEach(function(h,i){heads[i].box.style.setProperty('--flap-h',Math.round(h)+'px');});
}
function one(from,to){return [to];}
function head(){
 if(root.classList.contains('flaps')&&!active()){render();return;}
 if(!heads||!root.classList.contains('flaps'))return;
 var quiet=still();
 heads.forEach(function(s,i){
  var t=s.from.textContent.trim();
  if(s.kind==='time'||s.kind==='secs'){t=/\d/.test(t)?t:'';showDigits(s,t,function(a,b){return a?[b]:digitSteps(a,b);},0,quiet);return;}
  t=t==='—'?'':t.toUpperCase();
  var pool=i===0?Array.prototype.map.call(document.querySelectorAll('#trainQuick [data-station]'),function(b){return (b.title||b.textContent).trim().toUpperCase();}):names;
  show(s.flaps[0],t,s.kind==='name'?function(a,b){return nameSteps(a,b,pool);}:one,NAME_MS,0,quiet);
 });
}

/* The calling points of the opened train, as smaller flaps. They start blank each time a train is opened, then only move when a time changes. */
function attachPanel(body){
 var toggle=body.querySelector('.train-toggle[aria-expanded="true"]'),tr=toggle,key=toggle?toggle.getAttribute('data-focus-key'):'';
 while(tr&&tr.nodeName!=='TR')tr=tr.parentNode;
 var box=tr&&tr.nextElementSibling,lines=box&&box.querySelector('.stop-panel')?Array.prototype.slice.call(box.querySelectorAll('.stop-line:not(.stop-title)')):[];
 if(!lines.length)key='';
 if(panel.key!==key){panel.lines.forEach(function(l){stop(l.name);stop(l.time);});panel={key:key,lines:[]};}
 return lines.map(function(line,i){
  var said=line.querySelectorAll('.flap-said'),a=said[0]||line.children[0],b=said[1]||line.children[1],m=/^(.*?)\s*(\d\d:\d\d|—)$/.exec(b.textContent.trim()),l=panel.lines[i];
  var v={line:l,name:a.textContent.trim().toUpperCase(),note:m?m[1]:'',t:m?m[2]:b.textContent.trim(),bad:b.classList.contains('bad')};
  if(v.t==='—')v.t='';
  // No time, only a note such as "Delayed": the note goes on the flap.
  if(!v.t&&v.note){v.t=v.note.toUpperCase();v.note='';}
  var kind=!v.t||isTime(v.t)?'time':'word';
  if(!l)l=v.line=panel.lines[i]={name:build('name','flapbox-mini'),note:el('flap-note')};
  if(!l.time||l.time.kind!==kind){if(l.time){stop(l.time);if(l.time.box.parentNode)l.time.box.parentNode.removeChild(l.time.box);}l.time=build(kind,'flapbox-mini');}
  l.note.setAttribute('aria-hidden','true');l.note.textContent=v.note;l.note.className='flap-note'+(v.bad?' bad':'');
  a.classList.add('flap-said');b.classList.add('flap-said');
  [l.name.box,l.note,l.time.box].forEach(function(x){if(x.parentNode!==line)line.appendChild(x);});
  return v;
 });
}
function showPanel(list){
 var pool=list.map(function(v){return v.name;});
 list.forEach(function(v,i){
  var wait=i*45,quiet=still()||i>=30,t=(v.bad&&v.t?LATE:'')+v.t;
  show(v.line.name.flaps[0],v.name,function(a,b){return nameSteps(a,b,pool).slice(-2);},NAME_MS,wait,quiet);
  if(v.line.time.kind==='time')showDigits(v.line.time,t,digitSteps,wait+60,quiet);else show(v.line.time.flaps[0],t,one,NAME_MS,wait+60,quiet);
 });
}
// Find the cell's own text, and mark it so flaps.css can hide it from view.
function source(td,c){
 var said=td.querySelector('.flap-said');if(said)return said;
 said=c===1?td.querySelector('.destination-name'):null;
 if(!said){said=document.createElement('span');var t=td.firstChild;if(!t||t.nodeType!==3)t=td.insertBefore(document.createTextNode(''),t);td.replaceChild(said,t);said.appendChild(t);}
 said.classList.add('flap-said');return said;
}
// Flaps fit inside the row's normal height, so the same number of trains fits on the screen. Measured with the flaps switched off.
function measure(rows){
 root.classList.remove('flaps');
 var least=Infinity,size=24;
 rows.slice(0,ANIMATED_ROWS).forEach(function(r){var h=r.offsetHeight;if(h&&h<least)least=h;});
 if(rows.length)size=parseFloat(window.getComputedStyle(rows[0].cells[0]).fontSize)||size;
 root.classList.add('flaps');
 var h=Math.round(Math.max(28,Math.min(least-6,size*1.75)));
 var board=document.getElementById('board');board.style.setProperty('--flap-h',h+'px');
 columns(board,h);
}
// The time columns are wider than their flaps (13% and 14% of 96%), which left big gaps after Departs and Arrives. Halve those gaps; Destination takes the space.
function columns(board,h){
 var arr=document.getElementById('arrHead'),w=board.offsetWidth,five=!!arr&&arr.style.display!=='none';
 board.classList.toggle('flap-cols',five);if(!five)return;
 [['--dep-col',13],['--arr-col',14]].forEach(function(c){var col=w*c[1]/96,time=Math.min(h*2.75,col-6);board.style.setProperty(c[0],Math.round(time+Math.max(6,(col-time)/2))+'px');});
}
// Read every width first, then write, so the page is laid out once.
function pen(){if(!ruler){var c=document.createElement('canvas');ruler=c.getContext&&c.getContext('2d');}}
function fit(){
 pen();
 var all=[];function add(s){if(s)all=all.concat(s.flaps);}
 slots.forEach(function(row){row.forEach(add);});(heads||[]).forEach(add);planned.forEach(add);panel.lines.forEach(function(l){add(l.name);add(l.time);});
 all.forEach(function(f){
  f.faces[0].style.fontSize='';var w=f.el.offsetWidth;if(!w){f.room=0;return;}
  var c=window.getComputedStyle(f.faces[0],'::before'),left=f.el.classList.contains('flap-left');
  f.size=parseFloat(c.fontSize);f.gap=parseFloat(c.letterSpacing)||0;f.font=c.fontWeight+' '+f.size+'px '+c.fontFamily;
  f.room=w-(left?parseFloat(c.paddingLeft)+(!f.arrow?8:f.el.offsetHeight>40?28:25):8)-(f.tag?f.tag.offsetWidth+16:0);
 });
 all.forEach(function(f){if(f.leaf.classList.contains('go'))return;for(var i=0;i<4;i++)paint(f,i,f.v);});
}
/* Plan a trip: each journey's times and platforms (trip.html). A platform that arrives later drops into place. */
function wrap(home){
 var said=document.createElement('span');while(home.firstChild)said.appendChild(home.firstChild);
 home.appendChild(said);said.className='flap-said';return said;
}
function plan(){
 var results=document.getElementById('results'),fresh=false;if(!results)return;
 root.classList.add('flaps');
 planned=planned.filter(function(s){if(results.contains(s.home))return true;stop(s);return false;});
 function cover(home,make){
  var said=home.querySelector('.flap-said');
  if(said&&home._flaps)return;
  // The page has written new text, which replaces the flaps. Put the same ones back so they fall from the old value.
  fresh=true;said=said||wrap(home);var old=home._flaps;
  home._flaps=make(home,said,old);home._flaps.forEach(function(s){s.from=said;s.home=home;if(planned.indexOf(s)<0)planned.push(s);});
 }
 Array.prototype.forEach.call(results.querySelectorAll('.journey .times'),function(home,i){cover(home,function(h,said,old){
  var line=el('plan-times',h),list=old||[build('time'),build('time')],m=/(\d\d:\d\d)\D+(\d\d:\d\d)/.exec(said.textContent)||[];
  line.setAttribute('aria-hidden','true');line.appendChild(list[0].box);
  el('plan-arrow',line).innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h16m-6-6 6 6-6 6"/></svg>';
  line.appendChild(list[1].box);list.forEach(function(s,k){s.text=m[k+1]||'';s.wait=Math.min(i,8)*ROW_MS+k*120;});return list;
 });});
 Array.prototype.forEach.call(results.querySelectorAll('.journey .platform-value'),function(home,i){cover(home,function(h,said,old){
  var s=old?old[0]:build('word');h.appendChild(s.box);s.text=said.textContent.trim().toUpperCase();s.wait=Math.min(i,16)*60+200;return [s];
 });});
 fit();
 planned.forEach(function(s){if(s.kind==='time')showDigits(s,s.text,digitSteps,s.wait,still());else show(s.flaps[0],s.text,one,NAME_MS,s.wait,still());});
 // The route line beside each journey is drawn to match the rows' height, so ask the page to draw it again.
 if(fresh)resized();
}
function resized(){var e=document.createEvent('Event');e.initEvent('resize',false,false);window.dispatchEvent(e);}
// Elizabeth line and Overground trains have the line's name in its colour: at the right of the destination, or beside the arrival time on phones.
var LINES={XR:'Elizabeth line',LO:'Overground'};
// Tablets have less room, so there it's just "Elizabeth".
function unline(home){Array.prototype.forEach.call(home.querySelectorAll('.flap-line'),function(x){x.parentNode.removeChild(x);});}
function lineName(tr,s){
 unline(tr);var name=LINES[tr.getAttribute('data-operator')],small=window.innerWidth<=700.98;s.flaps[0].tag=null;if(!name)return;
 if(!small&&window.innerWidth<1000)name=name.replace(' line','');
 var e=el('flap-line',small?tr.cells[3]:s.box);e.setAttribute('aria-hidden','true');e.setAttribute('data-v',name);if(!small)s.flaps[0].tag=e;
}
function clear(){
 unline(document);
 slots.forEach(function(row){row.forEach(stop);});slots=[];
 panel.lines.forEach(function(l){stop(l.name);stop(l.time);});panel={key:'',lines:[]};
 planned.forEach(function(s){stop(s);var x=s.box;if(x.parentNode&&/plan-times/.test(x.parentNode.className))x=x.parentNode;if(x.parentNode)x.parentNode.removeChild(x);s.from.classList.remove('flap-said');s.home._flaps=null;});planned=[];
 if(heads)heads.forEach(function(s){stop(s);s.box.parentNode.removeChild(s.box);s.from.classList.remove('flap-said');});heads=null;
}
// now: the hour on the board's clock, so the sound knows about quiet hours.
function render(now){
 if(typeof now==='number')hour=now;
 if(!active()){
  if(!root.classList.contains('flaps'))return;
  root.classList.remove('flaps');clear();
  // Names are visible again, so let the page work out their size.
  resized();return;
 }
 if(document.body.classList.contains('trip-page')){plan();return;}
 var body=document.getElementById('rows'),board=document.getElementById('board');if(!body||!board)return;
 var rows=Array.prototype.slice.call(body.querySelectorAll('.service-row')),global=board.getAttribute('data-layout')==='global',columns=[];
 measure(rows);
 while(slots.length>rows.length)slots.pop().forEach(stop);
 var cells=rows.map(function(tr){return Array.prototype.map.call(tr.cells,function(td,c){
  var said=source(td,c),t=said.textContent.trim();if(t==='—')t='';
  // No arrival time, only a note such as "Delayed": put the note on the flap instead of under it.
  var note=c===3&&!t?td.querySelector('.arr-note'):null;if(note){t=note.textContent.trim();note.classList.add('flap-noted');td.classList.add('flap-has-note');}
  var kind=isTime(t)&&c!==4||!t&&(c===0||c===3&&!global)?'time':c===1?'name':'word';
  var v=(td.classList.contains('bad')&&t?LATE:'')+(kind==='time'?t:t.toUpperCase());
  (columns[c]=columns[c]||[]).push(v);return {td:td,said:said,kind:kind,v:v};
 });});
 cells.forEach(function(row,r){
  var mine=slots[r]=slots[r]||[];
  row.forEach(function(cell,c){
   var s=mine[c],old=cell.td.querySelector('.flapbox');
   if(!s||s.kind!==cell.kind){s=mine[c]=build(cell.kind);if(c===1)s.flaps[0].arrow=true;if(c===4)s.flaps[0].el.classList.add('flap-status');}
   if(old!==s.box){if(old)old.parentNode.removeChild(old);cell.said.parentNode.insertBefore(s.box,cell.said.nextSibling);}
  });
 });
 rows.forEach(function(tr,r){if(tr.cells.length>3)lineName(tr,slots[r][1]);});
 var points=attachPanel(body);names=(columns[1]||[]).map(words);
 attachHeads();fit();head();showPanel(points);
 cells.forEach(function(row,r){row.forEach(function(cell,c){
  var s=slots[r][c],quiet=still()||r>=ANIMATED_ROWS,wait=r*ROW_MS+c*60;
  if(s.kind==='time')showDigits(s,cell.v,digitSteps,wait,quiet);
  else show(s.flaps[0],cell.v,function(a,b){return nameSteps(a,b,columns[c]);},NAME_MS,wait,quiet);
 });});
}
// Sizes change with the window, the theme and when the font arrives. theme.js sends a resize when a theme is chosen.
function soon(){if(pending)return;pending=true;setTimeout(function(){pending=false;render();},60);}
window.addEventListener('resize',soon);window.addEventListener('orientationchange',soon);
if(document.fonts&&document.fonts.addEventListener)document.fonts.addEventListener('loadingdone',function(){if(active())soon();});
// trip.js writes results at its own pace, so watch for them rather than hooking into each place.
(function(){
 var results=document.body&&document.body.classList.contains('trip-page')&&document.getElementById('results');
 if(!results)return;
 if(window.MutationObserver)new window.MutationObserver(function(){render();}).observe(results,{childList:true,subtree:true});
 render();
})();
window.TTFlaps={active:active,render:render,head:head};
})();
