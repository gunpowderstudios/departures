/* Theme 3's split-flap train board, like the boards at London stations in the 1970s and 80s.
   index.html builds the train rows as usual, then calls TTFlaps.render(), which puts flaps over the text in each cell.
   The real text stays in the page for screen readers and is only hidden from view, so everything that reads or taps a row still works.
   Trains only: buses, the other themes and Readable text never see any of this. The look is in flaps.css, which only applies under html.flaps. */
(function(){
'use strict';
var root=document.documentElement,LATE='!',DIGIT_MS=75,NAME_MS=130,ROW_MS=130,ANIMATED_ROWS=14;
var slots=[],pending=false,ruler=null,hour=new Date().getHours();
function active(){
 var b=document.body;
 return !!b&&root.getAttribute('data-theme')==='3'&&!root.classList.contains('readable-text')&&b.classList.contains('retro')&&!b.classList.contains('bus-mode');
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
 x.setAttribute('data-v',t);x.className='flap-text'+(late(v)?' flap-late':'');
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
  if(window.TrainspotSounds&&window.TrainspotSounds.flap)window.TrainspotSounds.flap(hour);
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
function build(kind,c){
 var s={kind:kind,box:el('flapbox flapbox-'+(c===1?'name':kind)),flaps:[]};
 s.box.setAttribute('aria-hidden','true');
 (kind==='time'?[0,1,3,4]:[0]).forEach(function(k){
  if(k===3)el('flap-colon',s.box).setAttribute('data-v',':');
  var f=flap(c===1?'flap-left':c===4?'flap-status':'');s.flaps.push(f);s.box.appendChild(f.el);
 });
 return s;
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
 document.getElementById('board').style.setProperty('--flap-h',h+'px');
}
// Read every width first, then write, so the page is laid out once.
function fit(){
 if(!ruler){var c=document.createElement('canvas');ruler=c.getContext&&c.getContext('2d');}
 var all=[];slots.forEach(function(row){row.forEach(function(s){if(s)all=all.concat(s.flaps);});});
 all.forEach(function(f){
  f.faces[0].style.fontSize='';var w=f.el.offsetWidth;if(!w){f.room=0;return;}
  var c=window.getComputedStyle(f.faces[0],'::before'),left=f.el.classList.contains('flap-left');
  f.size=parseFloat(c.fontSize);f.gap=parseFloat(c.letterSpacing)||0;f.font=c.fontWeight+' '+f.size+'px '+c.fontFamily;
  f.room=w-(left?parseFloat(c.paddingLeft)+(f.el.offsetHeight>40?28:25):8);
 });
 all.forEach(function(f){if(f.leaf.classList.contains('go'))return;for(var i=0;i<4;i++)paint(f,i,f.v);});
}
function clear(){slots.forEach(function(row){row.forEach(function(s){if(s)s.flaps.forEach(function(f){f.run++;});});});slots=[];}
// now: the hour on the board's clock, so the sound knows about quiet hours.
function render(now){
 if(typeof now==='number')hour=now;
 if(!active()){
  if(!root.classList.contains('flaps'))return;
  root.classList.remove('flaps');clear();
  // Names are visible again, so let the page work out their size.
  var e=document.createEvent('Event');e.initEvent('resize',false,false);window.dispatchEvent(e);return;
 }
 var body=document.getElementById('rows'),board=document.getElementById('board');if(!body||!board)return;
 var rows=Array.prototype.slice.call(body.querySelectorAll('.service-row')),global=board.getAttribute('data-layout')==='global',columns=[];
 measure(rows);
 while(slots.length>rows.length)slots.pop().forEach(function(s){if(s)s.flaps.forEach(function(f){f.run++;});});
 var cells=rows.map(function(tr){return Array.prototype.map.call(tr.cells,function(td,c){
  var said=source(td,c),t=said.textContent.trim();if(t==='—')t='';
  // No arrival time, only a note such as "Delayed": put the note on the flap instead of under it.
  var note=c===3&&!t?td.querySelector('.arr-note'):null;if(note){t=note.textContent.trim();note.classList.add('flap-noted');td.classList.add('flap-has-note');}
  var kind=isTime(t)&&c!==4||!t&&(c===0||c===3&&!global)?'time':'word';
  var v=(td.classList.contains('bad')&&t?LATE:'')+(kind==='time'?t:t.toUpperCase());
  (columns[c]=columns[c]||[]).push(v);return {td:td,said:said,kind:kind,v:v};
 });});
 cells.forEach(function(row,r){
  var mine=slots[r]=slots[r]||[];
  row.forEach(function(cell,c){
   var s=mine[c],old=cell.td.querySelector('.flapbox');
   if(!s||s.kind!==cell.kind)s=mine[c]=build(cell.kind,c);
   if(old!==s.box){if(old)old.parentNode.removeChild(old);cell.said.parentNode.insertBefore(s.box,cell.said.nextSibling);}
  });
 });
 fit();
 cells.forEach(function(row,r){row.forEach(function(cell,c){
  var s=slots[r][c],quiet=still()||r>=ANIMATED_ROWS,wait=r*ROW_MS+c*60,t=words(cell.v);
  if(s.kind==='time')s.box.classList.toggle('flapbox-blank',!t);
  if(s.kind==='time')s.flaps.forEach(function(f,i){show(f,t?late(cell.v)+t.charAt(i<2?i:i+1):'',digitSteps,DIGIT_MS,wait,quiet);});
  else show(s.flaps[0],cell.v,function(a,b){return nameSteps(a,b,columns[c]);},NAME_MS,wait,quiet);
 });});
}
// Sizes change with the window, the theme and when the font arrives. theme.js sends a resize when a theme is chosen.
function soon(){if(pending)return;pending=true;setTimeout(function(){pending=false;render();},60);}
window.addEventListener('resize',soon);window.addEventListener('orientationchange',soon);
if(document.fonts&&document.fonts.addEventListener)document.fonts.addEventListener('loadingdone',function(){if(active())soon();});
window.TTFlaps={active:active,render:render};
})();
