/* Train Flip's bus board: roller blinds, like the ones on the front of London buses.
   index.html builds the bus rows as usual, then calls TTBlinds.render(), which hangs a blind over each route number and destination.
   TTBlinds.head() does the same for the next bus's destination. When a name changes, the cloth winds past the names printed in between.
   The real text stays in the page for screen readers; the blind only covers it. The names on the cloth are drawn by CSS from data-v.
   Buses in Train Flip only: trains have flaps instead (flaps.js), and Readable text shows the normal rows. The look is in blinds.css, under html.blinds. */
(function(){
'use strict';
var root=document.documentElement,ROW_MS=160,ANIMATED_ROWS=14,PASS=3,PRINTED=60,FONT='400 100px "Bus Blind","Century Gothic","Trebuchet MS",Arial,sans-serif';
var rows=[],next=null,cloth={route:[],dest:[]},pending=false,ruler=null;
function active(){
 var b=document.body;
 return !!b&&root.getAttribute('data-theme')==='flip'&&!root.classList.contains('readable-text')&&b.classList.contains('retro')&&b.classList.contains('bus-mode');
}
function still(){return document.hidden||!!(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches);}
function el(cls,parent){var e=document.createElement('span');e.className=cls;if(parent)parent.appendChild(e);return e;}

/* One blind: a window with a strip of cloth behind it. kind: 'route' or 'dest', which is also the list of names printed on it. */
function build(kind){
 var b={kind:kind,box:el('blind blind-'+kind),v:null,run:0};
 b.box.setAttribute('aria-hidden','true');b.strip=el('blind-strip',b.box);return b;
}
// The names each kind of blind has shown, in order, as they would be printed on the roll.
function learn(kind,names){
 var list=cloth[kind];
 names.forEach(function(n){if(n&&list.indexOf(n)<0)list.push(n);});
 if(list.length>PRINTED)cloth[kind]=list=names.filter(function(n,i){return n&&names.indexOf(n)===i;});
 list.sort(function(a,b){var x=parseInt(a,10),y=parseInt(b,10);return kind==='route'&&x!==y&&!isNaN(x)&&!isNaN(y)?x-y:a<b?-1:a>b?1:0;});
}
function width(t){if(!ruler){var c=document.createElement('canvas');ruler=c.getContext&&c.getContext('2d');}if(!ruler)return 0;ruler.font=FONT;return ruler.measureText(t).width/100;}
/* Long names are printed smaller, and in two lines when one line would be too small to read, as on the real blinds. */
function print(b,v,h,room){
 var p=el('blind-print',b.strip),size=h*(b.kind==='route'?.66:.5),w=width(v),one=w?Math.min(size,room/w):size,text=v;
 p.style.height=h+'px';
 if(b.kind==='dest'&&one<Math.min(size,17)&&/\s/.test(v)){
  var words=v.split(/\s+/),best=null;
  for(var i=1;i<words.length;i++){var a=words.slice(0,i).join(' '),z=words.slice(i).join(' '),wide=Math.max(width(a),width(z));if(!best||wide<best.wide)best={wide:wide,text:a+'\n'+z};}
  var two=Math.min(h*.4,room/best.wide);if(two>one){one=two;text=best.text;}
 }
 p.setAttribute('data-v',text);p.style.fontSize=Math.floor(one*10)/10+'px';
}
function hang(b,names){
 var h=b.box.clientHeight,c=window.getComputedStyle(b.box),room=b.box.clientWidth-parseFloat(c.paddingLeft)-parseFloat(c.paddingRight);
 b.strip.textContent='';b.h=h;if(h&&room>0)names.forEach(function(n){print(b,n,h,room);});
}
function move(b,y,css){b.strip.style.webkitTransition=b.strip.style.transition=css||'none';b.strip.style.webkitTransform=b.strip.style.transform=y?'translateY('+y+'px)':'none';}
function settle(b,v){b.run++;b.v=v;hang(b,[v]);move(b,0);}
function wind(b,to,wait,quiet){
 var from=b.v;
 if(from===to&&b.rolling)return;
 if(from===to||quiet||!b.box.clientHeight){settle(b,to);b.rolling=false;return;}
 var list=cloth[b.kind],a=from?list.indexOf(from):-1,z=list.indexOf(to),down=z<a,names=[],i,me=++b.run;
 for(i=a+(down?-1:1);i!==z&&i>=0&&i<list.length;i+=down?-1:1)names.push(list[i]);
 while(names.length>PASS)names.splice(Math.floor(names.length/2),1);
 names=[from||''].concat(names,[to]);b.v=to;if(down)names.reverse();
 hang(b,names);
 var n=names.length-1,start=down?-n*b.h:0,end=down?0:-n*b.h,ms=700+n*420;
 b.rolling=true;move(b,start);void b.strip.offsetWidth;
 // It runs a touch too far, then settles back.
 setTimeout(function(){if(me===b.run)move(b,end+(down?2.5:-2.5),'transform '+ms+'ms cubic-bezier(.45,.05,.35,1)');},wait+20);
 setTimeout(function(){if(me===b.run)move(b,end,'transform 180ms ease-out');},wait+ms+30);
 setTimeout(function(){if(me!==b.run)return;b.rolling=false;settle(b,to);},wait+ms+240);
}
// Blinds fit inside the row's normal height, so the same number of buses fits on the screen. Measured with the blinds switched off.
function measure(list){
 root.classList.remove('blinds');
 var least=Infinity,size=24;
 list.slice(0,ANIMATED_ROWS).forEach(function(r){var h=r.offsetHeight;if(h&&h<least)least=h;});
 if(list.length)size=parseFloat(window.getComputedStyle(list[0].cells[0]).fontSize)||size;
 root.classList.add('blinds');
 document.getElementById('board').style.setProperty('--blind-h',Math.round(Math.max(40,Math.min(least-6,size*1.8)))+'px');
}
function head(){
 if(!root.classList.contains('blinds'))return;
 // Readable text or the theme may have changed in another window.
 if(!active()){render();return;}
 var from=document.getElementById('nextDest');if(!from)return;
 if(!next){next=build('dest');next.box.className+=' blind-next';from.classList.add('blind-said');from.parentNode.insertBefore(next.box,from.nextSibling);}
 var v=from.textContent.trim().toUpperCase();if(v==='—')v='';
 if(v===next.v)return;
 learn('dest',[v]);wind(next,v,0,still());
}
function clear(){
 rows.forEach(function(r){r.forEach(function(b){b.run++;if(b.box.parentNode)b.box.parentNode.removeChild(b.box);});});rows=[];
 if(next){next.run++;next.box.parentNode.removeChild(next.box);document.getElementById('nextDest').classList.remove('blind-said');next=null;}
}
function render(){
 if(!active()){
  if(!root.classList.contains('blinds'))return;
  root.classList.remove('blinds');clear();
  // Names are visible again, so let the page work out their size.
  var e=document.createEvent('Event');e.initEvent('resize',false,false);window.dispatchEvent(e);return;
 }
 var body=document.getElementById('rows');if(!body)return;
 var list=Array.prototype.slice.call(body.querySelectorAll('.service-row'));
 measure(list);
 while(rows.length>list.length)rows.pop().forEach(function(b){b.run++;});
 var values=list.map(function(tr,r){
  var td=tr.cells[1],name=td.querySelector('.destination-name')||td,mine=rows[r]=rows[r]||[build('route'),build('dest')],v=mine.v=[tr.cells[0].textContent.trim(),name.textContent.trim().toUpperCase()];
  mine.forEach(function(b,c){var cell=tr.cells[c];if(b.box.parentNode!==cell){b.rolling=false;cell.appendChild(b.box);}});
  return v;
 });
 learn('route',values.map(function(v){return v[0];}));learn('dest',values.map(function(v){return v[1];}));
 if(next&&!next.rolling&&next.v!==null)settle(next,next.v);
 head();
 rows.forEach(function(mine,r){mine.forEach(function(b,c){wind(b,values[r][c],r*ROW_MS+c*90,still()||r>=ANIMATED_ROWS);});});
}
// Sizes change with the window, the theme and when the font arrives. theme.js sends a resize when a theme is chosen.
function soon(){if(pending)return;pending=true;setTimeout(function(){pending=false;render();},70);}
window.addEventListener('resize',soon);window.addEventListener('orientationchange',soon);
if(document.fonts&&document.fonts.addEventListener)document.fonts.addEventListener('loadingdone',function(){if(active())soon();});
window.TTBlinds={active:active,render:render,head:head};
})();
