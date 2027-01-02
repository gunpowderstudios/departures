/* Train Flip's Underground board: dot-matrix signs, like the ones on Tube platforms from the 1980s.
   index.html builds the Tube, DLR and River lists as usual, and this watches for them and puts a grid of lamps over each cell, the station name and a clock.
   Every lit dot sits exactly on the grid of unlit ones, so the letters are drawn dot by dot rather than with the font. New text scrolls up a row of dots at a time.
   The real text stays in the page for screen readers; the signs only cover it. Transit, nearby stops and live bus positions use the same kind of list, so they get signs too.
   Train Flip only, and never with Readable text. The look is in lamps.css, under html.lamps. */
(function(){
'use strict';
var root=document.documentElement,ink='227,164,64',ROW_MS=140,SCROLL_MS=520,ROWS=13,pending=false,title=null,slots=[];
var SHORT={'hammersmith & city':"H'smith & City",'waterloo & city':"W'loo & City"};
/* The letter shapes of doto-400-mixed.ttf: each letter's width in dots, then two digits a dot (column, row). The arrow is ours: Doto doesn't have one. */
var BITS={"↗":"5:0615243342122232434445"," ":"2:","!":"1:000102030406","\"":"3:000102202122","#":"5:0204101112131415162224303132333435364244","$":"5:021113152021222324252631333544","%":"5:010506101214212325323436404145","&":"5:0102040510131620242635434446","'":"1:000102","(":"3:02030411152026",")":"3:00061115222324","*":"5:01030512131423323334414345","+":"5:031321222324253343",",":"2:071516","-":"3:031323",".":"2:05061516","/":"5:05061423324041","0":"5:01020304051016202630364142434445","1":"3:01061011121314151626","2":"5:010506101416202326303336414246","3":"5:000510162023263032333640414445","4":"5:0304121421243031323334353644","5":"5:0001020610121620222630323640434445","6":"5:01020304051013162023263033364445","7":"5:0010151620243032334041","8":"5:0102040510131620232630333641424445","9":"5:01021013162023263033364142434445",":":"1:0205",";":"2:07121516","<":"4:03121421253036","=":"5:02041214222432344244",">":"4:00061115222433","?":"5:011020232426303241","@":"5:010203040510162023242630323436414243","A":"5:010203040506101420243034414243444546","B":"5:0001020304050610131620232630333641424445","C":"5:01020304051016202630364145","D":"5:000102030405061016202630364142434445","E":"5:000102030405061013162023263033364046","F":"5:0001020304050610132023303340","G":"5:010203040510162026303436414445","H":"5:0001020304050613233340414243444546","I":"3:0006101112131415162026","J":"5:0516202630313233343540","K":"5:0001020304050613222431354046","L":"5:0001020304050616263646","M":"6:0001020304050611222332334150515253545556","N":"5:0001020304050612233440414243444546","O":"5:01020304051016202630364142434445","P":"5:000102030405061013202330334142","Q":"5:010203040510162025263036414243444547","R":"5:000102030405061013202324303335414246","S":"5:010205101316202326303336414445","T":"5:0010202122232425263040","U":"5:000102030405162636404142434445","V":"5:00010203041526354041424344","W":"6:0001020304050615232433344550515253545556","X":"5:00010506121423323440414546","Y":"5:00011223242526324041","Z":"5:000506101416202326303236404146","[":"3:0001020304050610162026","\\":"5:00011223344546","]":"3:0006101620212223242526","^":"5:0211203142","_":"5:0717273747","`":"2:10","a":"5:0512141622242632343643444546","b":"5:00010203040506131522263236434445","c":"4:030405121622263236","d":"5:03040512162226333540414243444546","e":"5:0304051214162224263234364344","f":"4:0311121314151620233033","g":"5:030407121518222528323538424344454647","h":"5:0001020304050613223243444546","i":"3:020610121314151626","j":"3:08121820222324252627","k":"4:000102030405061423253236","l":"3:00061011121314151626","m":"5:0203040506122324253243444546","n":"5:020304050613223243444546","o":"5:030405121622263236434445","p":"5:02030405060708131522263236434445","q":"5:03040512162226333542434445464748","r":"4:0203040506132232","s":"4:03061214162224263235","t":"4:0210111213141522263236","u":"5:020304051626354243444546","v":"5:020304152635424344","w":"5:020304051624253642434445","x":"5:020613152433354246","y":"5:02030407151825283438424344454647","z":"5:02061215162224263233364246","{":"4:03111315202224263036","|":"1:00010203040506","}":"4:00061012141621232533","~":"5:01021021324041","’":"2:00021011","·":"1:03","…":"5:062646"};
function active(){
 return !!document.body&&root.getAttribute('data-theme')==='flip'&&!root.classList.contains('readable-text')&&root.classList.contains('show-extra');
}
function still(){return document.hidden||!!(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches);}
var cache={};
function letter(ch){
 if(cache[ch])return cache[ch];
 var raw=BITS[ch];if(!raw&&ch.normalize)raw=BITS[ch.normalize('NFD').charAt(0)];raw=(raw||BITS['?']).split(':');
 var dots=[],s=raw[1];for(var i=0;i<s.length;i+=2)dots.push([+s.charAt(i),+s.charAt(i+1)]);
 return cache[ch]={w:+raw[0],dots:dots};
}
function lay(text){
 var x=0,dots=[];
 text.split('').forEach(function(ch){var g=letter(ch);g.dots.forEach(function(d){dots.push([x+d[0],d[1]]);});x+=g.w+1;});
 return {w:Math.max(0,x-1),dots:dots};
}
// The best place to split a long name into two lines.
function halves(text){
 var words=text.split(' '),best=null;
 for(var i=1;i<words.length;i++){var a=words.slice(0,i).join(' '),b=words.slice(i).join(' '),w=Math.max(lay(a).w,lay(b).w);if(!best||w<best.w)best={w:w,lines:[a,b]};}
 return best;
}
// A line that can't fit even on the finest grid ends in "…".
function cut(line,cols){
 if(lay(line).w<=cols)return line;
 while(line&&lay(line+'…').w>cols)line=line.slice(0,-1).replace(/[ ,·/]+$/,'');
 return line+'…';
}
// The coarsest grid, in screen pixels, that shows the whole name: in one line, or in two if that allows bigger letters or is the only way to fit.
function grid(text,w,h){
 var one=Math.floor(w/(lay(text).w+4)),two=halves(text),g=Math.min(Math.floor(h/ROWS),one),t=two?Math.min(Math.floor(h/20),Math.floor(w/(two.w+4))):0;
 return Math.max(2,g,t);
}

/* One sign. left: text starts at the left instead of the middle. */
function build(left){
 var s={box:document.createElement('div'),left:left,v:null,run:0,going:false};
 s.box.className='lamp';s.box.setAttribute('aria-hidden','true');s.c=document.createElement('canvas');s.box.appendChild(s.c);return s;
}
function sheet(w,h){var c=document.createElement('canvas');c.width=w;c.height=h;return c;}
// Size the grid in whole screen pixels, so the dots are even. A long name gets a finer grid.
function plan(s,texts){
 var r=window.devicePixelRatio||1,w=Math.round(s.box.clientWidth*r),h=Math.round(s.box.clientHeight*r);if(!w||!h)return null;
 var g=texts.reduce(function(least,t){return Math.min(least,grid(t,w,h));},Infinity);
 if(s.c.width!==w)s.c.width=w;if(s.c.height!==h)s.c.height=h;
 var cols=Math.floor(w/g),rows=Math.floor(h/g);
 return {w:w,h:h,g:g,cols:cols,rows:rows,x:Math.floor((w-cols*g)/2),y:Math.floor((h-rows*g)/2)};
}
function spot(x,g,i,j,bright){
 // Very small round dots nearly vanish, so those are square, in whole pixels to keep the colour even. The finest unlit ones are a single pixel.
 if(g<4){var d=g===2&&bright?2:g-1;x.fillRect(i*g,j*g,d,d);return;}
 x.beginPath();x.arc(i*g+g/2,j*g+g/2,g*.4,0,7);x.fill();
}
function unlit(p){
 var c=sheet(p.g,p.g),x=c.getContext('2d');x.fillStyle='rgba('+ink+',.085)';spot(x,p.g,0,0);
 var all=sheet(p.cols*p.g,p.rows*p.g),y=all.getContext('2d');y.fillStyle=y.createPattern(c,'repeat');y.fillRect(0,0,all.width,all.height);return all;
}
function lit(p,text,left){
 var c=sheet(p.cols*p.g,p.rows*p.g),x=c.getContext('2d'),two=lay(text).w+2>p.cols&&p.rows>=19?halves(text):null,lines=two?two.lines:[text],top=Math.floor((p.rows-(two?18:8))/2);
 x.fillStyle='rgb('+ink+')';
 lines.forEach(function(line,n){
  var t=lay(cut(line,p.cols-(left?3:2))),start=left?2:Math.max(0,Math.floor((p.cols-t.w)/2));
  t.dots.forEach(function(d){if(start+d[0]<p.cols)spot(x,p.g,start+d[0],top+n*10+d[1],true);});
 });
 return c;
}
function draw(s,text){
 var p=plan(s,[text].concat(s.peers||[]));s.drawn=text;if(!p)return;
 var x=s.c.getContext('2d');x.clearRect(0,0,p.w,p.h);x.drawImage(unlit(p),p.x,p.y);x.drawImage(lit(p,text,s.left),p.x,p.y);
}
function show(s,text,wait,quiet){
 if(text===s.v){if(!s.going)draw(s,text);return;}
 var from=s.v||'',me=++s.run;s.v=text;
 if(quiet){s.going=false;draw(s,text);return;}
 s.going=true;draw(s,from);
 setTimeout(function(){
  if(me!==s.run)return;
  var p=plan(s,[from,text].concat(s.peers||[]));if(!p){s.going=false;return;}
  var x=s.c.getContext('2d'),off=unlit(p),a=lit(p,from,s.left),b=lit(p,text,s.left),step=0,H=p.rows*p.g;
  (function next(){
   if(me!==s.run)return;
   if(++step>=p.rows||still()){s.going=false;draw(s,text);return;}
   x.clearRect(0,0,p.w,p.h);x.drawImage(off,p.x,p.y);
   x.save();x.beginPath();x.rect(p.x,p.y,p.cols*p.g,H);x.clip();
   x.drawImage(a,p.x,p.y-step*p.g);x.drawImage(b,p.x,p.y+H-step*p.g);x.restore();
   setTimeout(next,SCROLL_MS/p.rows);
  })();
 },wait);
}
function stop(s){s.run++;s.going=false;}

function clock(){var c=document.getElementById('clock'),t=c?c.textContent.trim():'';return /^\d\d:\d\d/.test(t)?t.slice(0,5):'';}
function heading(board){
 var h=board.querySelector('h1');if(!h)return;
 if(!title){title={box:document.createElement('div'),name:build(true),clock:build(false)};title.box.className='lamp-title';title.box.appendChild(title.name.box);title.box.appendChild(title.clock.box);}
 h.classList.add('lamp-said');if(title.box.parentNode!==h.parentNode||title.box.previousSibling!==h)h.parentNode.insertBefore(title.box,h.nextSibling);
 show(title.name,h.textContent.trim(),0,still());show(title.clock,clock(),0,still());
}
// The colour comes from --lamp in lamps.css, which depends on the kind of transport.
function lampColour(){
 var m=/#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(window.getComputedStyle(root).getPropertyValue('--lamp'));
 return m?[1,2,3].map(function(i){return parseInt(m[i],16);}).join(','):'227,164,64';
}
// "Westbound - Platform 3" becomes 3. The full wording shows when a train is opened.
function platform(text){var m=/platform\s+(\S+)/i.exec(text);return m?m[1]:text.length<=3?text:'';}
function render(){
 if(!active()){
  if(!root.classList.contains('lamps'))return;
  root.classList.remove('lamps');var was=document.getElementById('modeBoard');if(was)was.style.maxHeight='';
  slots.forEach(function(r){r.forEach(function(s){stop(s);if(s.box.parentNode)s.box.parentNode.removeChild(s.box);});});slots=[];
  if(title){stop(title.name);stop(title.clock);var h=title.box.previousSibling;if(h&&h.classList)h.classList.remove('lamp-said');if(title.box.parentNode)title.box.parentNode.removeChild(title.box);title=null;}
  return;
 }
 root.classList.add('lamps');ink=lampColour();
 var board=document.getElementById('modeBoard'),head=board.querySelector('.predictions .regional-head'),rows=Array.prototype.slice.call(board.querySelectorAll('.regional-row')),narrow=window.innerWidth<=700.98;
 heading(board);
 if(head&&!head.querySelector('.lamp-platform')){
  var label=document.createElement('div');label.className='lamp-platform';label.setAttribute('aria-hidden','true');head.appendChild(label);
 }
 var label2=head&&head.querySelector('.lamp-platform'),word=window.innerWidth<1000?'Plat.':'Platform';
 if(label2&&label2.textContent!==word)label2.textContent=word;
 Array.prototype.forEach.call(board.querySelectorAll('.regional-list'),function(list){
  var has=Array.prototype.some.call(list.querySelectorAll('small'),function(n){return platform(n.textContent.trim());});list.classList.toggle('has-platforms',has);
 });
 while(slots.length>rows.length)slots.pop().forEach(stop);
 var texts=rows.map(function(row,r){
  var cells=row.children,line=cells[0].textContent.trim(),key=line.toLowerCase(),name=cells[1].querySelector('.destination-name')||cells[1],note=cells[1].querySelector('small'),where=note?note.textContent.trim():'',num=platform(where);
  var mine=slots[r]=slots[r]||[build(true),build(true),build(false),build(false),build(false)];
  [cells[0],cells[1],cells[2],cells[3],row].forEach(function(host,i){
   var s=mine[i];if(!/^(SPAN|DIV)$/.test((host||{}).nodeName||'')||i===3&&host.classList.contains('lamp')){stop(s);if(s.box.parentNode)s.box.parentNode.removeChild(s.box);return;}
   if(s.box.parentNode!==host){stop(s);host.appendChild(s.box);}
  });
  mine[4].box.className='lamp lamp-platform';
  var panel=row.nextElementSibling;if(panel&&where&&panel.classList.contains('stop-panel'))panel.setAttribute('data-where',where);
  return [SHORT[key]||line,name.textContent.trim(),cells[2].textContent.trim(),cells[3]&&cells[3].nodeName==='SPAN'?cells[3].textContent.trim():'',num&&narrow?'Plat '+num:num];
 });
 // Everything in a column has the same size of letters, apart from names, which use the space they have. Times and minutes allow for the widest.
 var lists=rows.map(function(row){return row.parentNode;});
 slots.forEach(function(mine,r){mine.forEach(function(s,i){
  s.peers=[];if(i===1||i===2&&lists[r].classList.contains('positions'))return;
  texts.forEach(function(t,n){if(lists[n]===lists[r]&&t[i]&&s.peers.indexOf(t[i])<0)s.peers.push(t[i]);});
  if(i===2&&/^\d\d:\d\d$/.test(texts[r][i]))s.peers.push('00:00');
  if(i===3&&/^(Due|\d+ min)$/i.test(texts[r][i]))s.peers.push('00 min');
 });});
 fit(board,rows);
 slots.forEach(function(mine,r){mine.forEach(function(s,i){show(s,texts[r][i],r*ROW_MS+i*40,still());});});
}
// In display mode the list has its own scroll box, so end it after a whole row instead of slicing one in half.
function fit(board,rows){
 board.style.maxHeight='';if(!root.classList.contains('display-mode')||!rows.length)return;
 var top=board.getBoundingClientRect().top-board.scrollTop,room=window.innerHeight-board.getBoundingClientRect().top-60,end=0;
 rows.forEach(function(row){var b=row.getBoundingClientRect().bottom-top;if(b<=room)end=b;});
 if(board.scrollHeight<=room)board.style.maxHeight='none';
 else if(end)board.style.maxHeight=Math.ceil(board.querySelector('.train-toggle[aria-expanded="true"]')?room:end+1)+'px';
}
// Called every second with the clock.
function tick(){
 if(active()!==root.classList.contains('lamps')){render();return;}
 if(title&&title.box.parentNode)show(title.clock,clock(),0,still());
}
function soon(){if(pending)return;pending=true;setTimeout(function(){pending=false;render();},70);}
// The lists are rebuilt at their own pace (every 20 or 30 seconds, and on each tab), so watch for them. Our own signs don't count.
if(window.MutationObserver){
 var modeBoard=document.getElementById('modeBoard');
 if(modeBoard)new window.MutationObserver(function(list){
  if(list.some(function(m){return !/^lamp/.test(m.target.className||'')&&Array.prototype.some.call(m.addedNodes,function(n){return !/^lamp/.test(n.className||'');});}))render();
 }).observe(modeBoard,{childList:true,subtree:true});
 var wasDisplay=root.classList.contains('display-mode');
 new window.MutationObserver(function(){var d=root.classList.contains('display-mode');if(active()!==root.classList.contains('lamps'))render();else if(d!==wasDisplay)soon();wasDisplay=d;}).observe(root,{attributes:true,attributeFilter:['class','data-theme']});
}
window.addEventListener('resize',soon);window.addEventListener('orientationchange',soon);
window.TTLamps={active:active,render:render,tick:tick};
})();
