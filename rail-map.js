/* Experimental country map. No live feed requests: station links open the existing board. */
(function(root){
'use strict';
var VH=740,NS='http://www.w3.org/2000/svg',XLINK='http://www.w3.org/1999/xlink';
function decode(topology){
 var t=topology.transform,arcs=topology.arcs.map(function(a){var x=0,y=0;return a.map(function(p){x+=p[0];y+=p[1];return [x*t.scale[0]+t.translate[0],y*t.scale[1]+t.translate[1]];});});
 function ring(ids){var points=[];ids.forEach(function(id){var a=id<0?arcs[~id].slice().reverse():arcs[id];points=points.concat(points.length?a.slice(1):a);});return points;}
 return topology.objects.countries.geometries.map(function(g){return {id:g.id||g.properties.name,name:g.properties.name,polygons:(g.type==='Polygon'?[g.arcs]:g.arcs).map(function(p){return p.map(ring);})};});
}
function inside(p,ring){var x=p[0],y=p[1],hit=false;for(var i=0,j=ring.length-1;i<ring.length;j=i++){var a=ring[i],b=ring[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])hit=!hit;}return hit;}
function contains(p,poly){return inside(p,poly[0])&&!poly.slice(1).some(function(r){return inside(p,r);});}
function countryAt(countries,lat,lon){return countries.filter(function(c){return c.polygons.some(function(p){return contains([lon,lat],p);});})[0];}
function bounds(polygons){var b=[Infinity,Infinity,-Infinity,-Infinity];polygons.forEach(function(p){p.forEach(function(r){r.forEach(function(v){b[0]=Math.min(b[0],v[0]);b[1]=Math.min(b[1],v[1]);b[2]=Math.max(b[2],v[0]);b[3]=Math.max(b[3],v[1]);});});});return b;}
function projectCountry(c,hubs){
 var b=bounds(c.polygons),mid=(b[1]+b[3])/2,cos=Math.max(.15,Math.cos(mid*Math.PI/180)),spanX=Math.max(.01,(b[2]-b[0])*cos),spanY=Math.max(.01,b[3]-b[1]);
 var scale=Math.min((hubs?390:660)/spanX,(VH-90)/spanY),cx=(b[0]+b[2])/2;
 function project(lon,lat){return [380+(lon-cx)*cos*scale,VH/2-(lat-mid)*scale];}
 return {project:project,bounds:b,scale:scale,cos:cos,mid:mid,cx:cx};
}
function arrangeLabels(nodes,min,max,gap){nodes.sort(function(a,b){return a.y-b.y;});nodes.forEach(function(n,i){n.labelY=Math.max(n.y,i?nodes[i-1].labelY+gap:min);});for(var i=nodes.length-1;i>=0;i--)nodes[i].labelY=Math.min(nodes[i].labelY,i===nodes.length-1?max:nodes[i+1].labelY-gap);}
function placeLabels(nodes,o){
 // Put each name beside its dot; try nearby spots first, then a short leader line. Big stations place first.
 o=o||{};var fs=o.fs||19,cw=fs*(o.cw||.72),W=o.W||760,H=o.H||VH,k=fs/13,placed=[],rects=[];
 function over(a,b,m){m=m||0;return !(a[2]+m<=b[0]||b[2]+m<=a[0]||a[3]+m<=b[1]||b[3]+m<=a[1]);}
 var order=nodes.slice().sort(function(a,b){return (b.major?1:0)-(a.major?1:0)||a.y-b.y;});
 order.forEach(function(n){
  var w=(n.label||n.s.label).length*cw,r=(n.major?15:12)*k*.8+2,t=r,best=null;
  var c=[['start',r,4],['end',-r,4],['start',r-3,-r+2],['end',-r+3,-r+2],['start',r-3,r+9*k],['end',-r+3,r+9*k],['middle',0,-r-3],['middle',0,r+14*k],
   ['start',r+26*k,4],['end',-r-26*k,4],['start',r+22*k,-20*k],['end',-r-22*k,-20*k],['start',r+22*k,28*k],['end',-r-22*k,28*k],['start',r+44*k,4],['end',-r-44*k,4],['start',r+40*k,-26*k],['end',-r-40*k,-26*k],['start',r+40*k,34*k],['end',-r-40*k,34*k]];
  for(var i=0;i<c.length;i++){
   var a=c[i][0],dx=c[i][1],dy=c[i][2],tx=n.x+dx,x0=a==='start'?tx:a==='end'?tx-w:tx-w/2,ty=n.y+dy,R=[x0,ty-fs+2,x0+w,ty+4],pen=0;
   if(R[0]<4||R[2]>W-4||R[1]<4||R[3]>H-4)pen+=50;
   for(var j=0;j<rects.length;j++)if(over(R,rects[j],2))pen+=10;
   for(var m=0;m<nodes.length;m++){var d=nodes[m];if(d!==n&&over(R,[d.x-9,d.y-9,d.x+9,d.y+9],0))pen+=o.dot||6;}
   if(!best||pen<best.pen)best={pen:pen,anchor:a,tx:tx,ty:ty,R:R};
   if(!pen)break;
  }
  var ex=Math.max(best.R[0],Math.min(n.x,best.R[2])),ey=Math.max(best.R[1]+4,Math.min(n.y,best.R[3]-4));best.lead=Math.sqrt(Math.pow(ex-n.x,2)+Math.pow(ey-n.y,2))>r+1.5;best.ex=ex;best.ey=ey;rects.push(best.R);n.place=best;
 });
 return nodes;
}
function stationURL(s){if(s.mapped||s.operator)return './?mapPlace='+encodeURIComponent(s.code);return './?'+(s.network?'network='+encodeURIComponent(s.network)+'&':'')+'station='+encodeURIComponent(s.code)+'&n='+encodeURIComponent(s.name);}
function regionShape(countries,region){var ids=region==='europe'?['826','372','578','250','752','616','040','348','642','440','428','233','276','100','300','008','191','756','442','056','528','620','724','380','208','705','246','703','203','070','807','688','499']:['826','372'];return {id:region,polygons:countries.filter(function(c){return ids.indexOf(c.id)>=0;}).reduce(function(a,c){return a.concat(c.polygons.filter(function(p){return region!=='europe'||p[0].every(function(v){return v[0]>=-25&&v[0]<=33&&v[1]>=34&&v[1]<=72;});}));},[])};}
var api={placeLabels:placeLabels,decode:decode,countryAt:countryAt,projectCountry:projectCountry,arrangeLabels:arrangeLabels,stationURL:stationURL,regionShape:regionShape};if(typeof module!=='undefined'&&module.exports){module.exports=api;return;}root.TTRailMap=api;
var doc=root.document,$=function(s){return doc.getElementById(s);},svg=$('map'),countries=[],data=null,current=null,query={},region='uk',cluster=null;
try{new URLSearchParams(root.location.search).forEach(function(v,k){query[k]=v;});}catch(e){}
function make(tag,attrs,host){var el=doc.createElementNS(NS,tag);Object.keys(attrs||{}).forEach(function(k){el.setAttribute(k,attrs[k]);});(host||svg).appendChild(el);return el;}
function get(url,done){var x=new XMLHttpRequest();x.open('GET',url,true);x.timeout=15000;x.onload=function(){try{if(x.status!==200)throw Error();done(null,JSON.parse(x.responseText));}catch(e){done('Could not load '+url);}};x.onerror=x.ontimeout=function(){done('Could not load '+url);};x.send();}
function setStatus(msg){$('status').textContent=msg;}
function drawLand(country,proj){
 var polygons=country.polygons.map(function(p){return p.map(function(r){return r.map(function(v){return proj.project(v[0],v[1]);});});});
 var path='',step=7;for(var y=18;y<VH;y+=step){for(var x=18;x<760;x+=step){if(polygons.some(function(p){return contains([x,y],p);}))path+='M'+x+' '+y+'h0.01 ';}}
 make('path',{d:path,fill:'none',stroke:'#2a6a2e','stroke-width':3.7,'stroke-linecap':'round'});
}
function hubs(all){return region==='europe'?data.europe:data.stations.concat(all?data.terminals:[],data.northernIreland||[],data.ireland||[]);}
function drawNode(n,side,onOpen,label){
  var anchor=side==='left'?23:737,edge=side==='left'?176:584,leader=side==='left'?n.x-7:n.x+7;
  var a=make('a',{'class':'map-station'+(n.s.mapped?' operator':''),'aria-label':label||((n.s.mapped?'Open nearby mapped transport at ':'Open departures at ')+n.s.name),tabindex:'0'});a.setAttributeNS(XLINK,'xlink:href',stationURL(n.s));a.setAttribute('href',stationURL(n.s));
  if(onOpen)a.addEventListener('click',function(e){if(e.defaultPrevented)return;e.preventDefault();onOpen(n);});
  var title=make('title',{},a);title.textContent=n.s.name;
  var adx=Math.abs(n.labelY-n.y),elbow=side==='left'?Math.min(leader,edge+adx):Math.max(leader,edge-adx);make('path',{d:'M'+leader+' '+n.y+' L'+elbow.toFixed(1)+' '+n.y+' L'+edge+' '+n.labelY,fill:'none',stroke:'#4a8a44','stroke-width':'1.3','stroke-linejoin':'round'},a);
  make('circle',{cx:n.x,cy:n.y,r:onOpen?10:8,fill:'#0c1d0e',stroke:n.s.mapped?'#59864a':'#85ff50','stroke-width':onOpen?2.6:1.8},a);
  make('circle',{cx:n.x,cy:n.y,r:4.8,fill:'#a0ff72','class':'core'},a);
  make('circle',{cx:n.x,cy:n.y,r:15,fill:'transparent','class':'hit'},a);
  var t=make('text',{x:anchor,y:n.labelY+5,'text-anchor':side==='left'?'start':'end'},a);t.textContent=n.s.label;
  make('rect',{x:side==='left'?15:584,y:n.labelY-13,width:161,height:25,fill:'transparent'},a);
}
function drawBeside(n,onOpen,label,selected){
  var a=make('a',{'class':'map-station'+(n.s.mapped?' operator':''),'aria-label':label||((n.s.mapped?'Open nearby mapped transport at ':'Open departures at ')+n.s.name),tabindex:'0'});a.setAttributeNS(XLINK,'xlink:href',stationURL(n.s));a.setAttribute('href',stationURL(n.s));
  if(onOpen)a.addEventListener('click',function(e){if(e.defaultPrevented)return;e.preventDefault();onOpen(n);});
  var title=make('title',{},a),p=n.place,fs=n.fs,r=n.major?9:7;title.textContent=n.s.name;
  if(p.lead)make('path',{d:'M'+n.x.toFixed(1)+' '+n.y.toFixed(1)+' L'+p.ex.toFixed(1)+' '+p.ey.toFixed(1),fill:'none',stroke:'#4a8a44','stroke-width':'1.3'},a);
  if(selected){make('circle',{cx:n.x,cy:n.y,r:r+13,fill:'none',stroke:'#85ff50','stroke-width':1.5,opacity:.55},a);make('circle',{cx:n.x,cy:n.y,r:r+7,fill:'#85ff50',opacity:.18},a);}
  var t=make('text',{x:p.tx.toFixed(1),y:p.ty.toFixed(1),'text-anchor':p.anchor,style:'font-size:'+(fs+(n.major?2:0))+'px','paint-order':'stroke',stroke:'#060c08','stroke-width':4,'stroke-linejoin':'round'},a);t.textContent=n.s.label;
  make('circle',{cx:n.x,cy:n.y,r:r,fill:'#0c1d0e',stroke:n.s.mapped?'#59864a':'#85ff50','stroke-width':n.major?2.6:1.9},a);
  make('circle',{cx:n.x,cy:n.y,r:r*.5,fill:n.s.mapped?'#7fb66b':'#a0ff72','class':'core'},a);
  make('circle',{cx:n.x,cy:n.y,r:17,fill:'transparent','class':'hit'},a);
}
// Train Flip's font is much narrower than the dot-matrix ones, so its labels are placed by their own width and kept further off the dots.
function flapFont(){var h=doc.documentElement;return !!(h&&h.getAttribute&&h.getAttribute('data-theme')==='flip'&&!/readable-text/.test(h.className));}
function drawHubs(proj){
 var nodes=hubs(false).map(function(s){var p=proj.project(s.lon,s.lat);return {s:s,x:p[0],y:p[1],side:p[0]<380?'left':'right'};}),by={};nodes.forEach(function(n){by[n.s.code]=n;});
 (region==='uk'?data.corridors:[]).forEach(function(c){var p=c.map(function(code){return by[code];}).filter(Boolean);if(p.length>1)make('polyline',{points:p.map(function(n){return n.x.toFixed(1)+','+n.y.toFixed(1);}).join(' '),fill:'none',stroke:'#5bbb3e','stroke-width':3,'stroke-dasharray':'0.1 7','stroke-linecap':'round','stroke-linejoin':'round'});});
 if(region==='uk'){var big={EDB:1,GLC:1,NCL:1,LDS:1,MAN:1,BHM:1,BRI:1,CDF:1,EUS:1,LIV:1,SHF:1};nodes.forEach(function(n){n.fs=flapFont()?17.5:19;n.major=!!big[n.s.code];});placeLabels(nodes,flapFont()?{fs:17.5,cw:.52,dot:12}:{fs:19});
  nodes.forEach(function(n){var cl=data.clusters&&data.clusters[n.s.code];drawBeside(n,cl?function(){openCluster(n.s.code,n);}:null,cl?'Show '+cl.label+' stations':null,n.s.code==='EUS');});return;}
 ['left','right'].forEach(function(side){var group=nodes.filter(function(n){return n.side===side;});arrangeLabels(group,22,715,23);group.forEach(function(n){
  var cl=data.clusters&&data.clusters[n.s.code];
  drawNode(n,side,cl?function(){openCluster(n.s.code,n);}:null,cl?'Show '+cl.label+' stations':null);
 });});
}
// Tap a main city (London, Manchester…) to zoom in and see its other mainline stations.
function clusterNodes(cl){
 var st=cl.stations,la=st.map(function(x){return x.lat;}),lo=st.map(function(x){return x.lon;}),mid=(Math.min.apply(0,la)+Math.max.apply(0,la))/2,cx=(Math.min.apply(0,lo)+Math.max.apply(0,lo))/2,cos=Math.cos(mid*Math.PI/180);
 var spanX=Math.max(.02,(Math.max.apply(0,lo)-Math.min.apply(0,lo))*cos),spanY=Math.max(.02,Math.max.apply(0,la)-Math.min.apply(0,la)),scale=Math.min(520/spanX,620/spanY);
 return st.map(function(x){var s={code:x.code,name:x.name,label:({LBG:'London Bridge',KGX:"King's Cross"})[x.code]||x.name.replace(/^London /,'').replace(' International',''),lat:x.lat,lon:x.lon};return {s:s,x:380+(x.lon-cx)*cos*scale,y:VH/2-(x.lat-mid)*scale};}).concat([]);
}
function clusterProj(cl){var st=cl.stations,la=st.map(function(x){return x.lat;}),lo=st.map(function(x){return x.lon;}),mid=(Math.min.apply(0,la)+Math.max.apply(0,la))/2,cx=(Math.min.apply(0,lo)+Math.max.apply(0,lo))/2,cos=Math.cos(mid*Math.PI/180),spanX=Math.max(.02,(Math.max.apply(0,lo)-Math.min.apply(0,lo))*cos),spanY=Math.max(.02,Math.max.apply(0,la)-Math.min.apply(0,la)),scale=Math.min(520/spanX,620/spanY);return function(lon,lat){return [380+(lon-cx)*cos*scale,VH/2-(lat-mid)*scale];};}
function geoLoad(cb){if(window.TT_GEO)return cb();var e=document.createElement('script');e.src='geo.js?v=1.0.0';e.onload=function(){cb();};e.onerror=function(){cb();};document.head.appendChild(e);}
/* Dotted land with the real coast and any river that crosses the area (Natural Earth, public domain). */
function drawClusterLand(cl,code){
 var pr=clusterProj(cl),st=cl.stations,la=st.map(function(x){return x.lat;}),lo=st.map(function(x){return x.lon;}),lines=[],names=[],path='',step=7,g=window.TT_GEO&&window.TT_GEO.query?window.TT_GEO.query(Math.min.apply(0,lo),Math.min.apply(0,la),Math.max.apply(0,lo),Math.max.apply(0,la)):{rivers:[],coast:[]};
 function proj(a){return a.pts.map(function(p){return pr(p[0],p[1]);});}
 var rv=g.rivers.map(function(a){return {name:a.name,pts:proj(a)};}).filter(function(a){return a.pts.length>1;}),co=g.coast.map(proj).filter(function(a){return a.length>1;});
 var all=rv.map(function(a){return a.pts;}).concat(co);
 function near(x,y){for(var k=0;k<all.length;k++){var r=all[k];for(var i=1;i<r.length;i++){var a=r[i-1],b=r[i],dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1))),ex=a[0]+t*dx-x,ey=a[1]+t*dy-y;if(ex*ex+ey*ey<64)return true;}}return false;}
 for(var y=18;y<VH;y+=step)for(var x=18;x<760;x+=step)if(!near(x,y))path+='M'+x+' '+y+'h0.01 ';
 make('path',{d:path,fill:'none',stroke:'#1d4a22','stroke-width':3.7,'stroke-linecap':'round'});
 function dpath(r){return 'M'+r.map(function(p){return p[0].toFixed(1)+' '+p[1].toFixed(1);}).join(' L');}
 var seen={};
 rv.forEach(function(a){make('path',{d:dpath(a.pts),fill:'none',stroke:'#2f7f8f','stroke-width':3.2,'stroke-dasharray':'0.1 7','stroke-linecap':'round'});});
 co.forEach(function(r){make('path',{d:dpath(r),fill:'none',stroke:'#2f7f8f','stroke-width':3.2,'stroke-dasharray':'0.1 7','stroke-linecap':'round'});});
}
function drawCluster(code){
 var cl=data.clusters[code],nodes=clusterNodes(cl);drawClusterLand(cl,code);nodes.forEach(function(n){n.side=n.x<380?'left':'right';});
 nodes.forEach(function(n){n.fs=20;n.major=false;});placeLabels(nodes,flapFont()?{fs:20,cw:.52,dot:12}:{fs:20});nodes.forEach(function(n){drawBeside(n,null);});
 return cl;
}
function openCluster(code,n){
 var from={x:view.x,y:view.y,w:view.w},w=152,to={x:Math.max(0,Math.min(760-w,n.x-w/2)),y:Math.max(0,Math.min(VH-w*VH/760,n.y-w*VH/760/2)),w:w},t0=Date.now(),dur=380;
 function step(){var k=Math.min(1,(Date.now()-t0)/dur);k=k*k*(3-2*k);view.w=from.w+(to.w-from.w)*k;view.x=from.x+(to.x-from.x)*k;view.y=from.y+(to.y-from.y)*k;updateView();if(k<1)root.requestAnimationFrame?root.requestAnimationFrame(step):setTimeout(step,16);else finish();}
 function finish(){cluster=code;while(svg.firstChild)svg.removeChild(svg.firstChild);var cl=drawCluster(code);resetView();$('clusterBack').hidden=false;$('filter').value='';stationList();setStatus(cl.title+'. Select a station to open its departures.');var f=svg.querySelector('a');if(f&&f.focus)try{f.focus({preventScroll:true});}catch(e){}}
 step();
}
function openClusterNow(code){cluster=code;while(svg.firstChild)svg.removeChild(svg.firstChild);var cl=drawCluster(code);resetView();$('clusterBack').hidden=false;$('filter').value='';stationList();setStatus(cl.title+'. Select a station to open its departures.');}
function nearCluster(at){
 if(!at||cluster)return;
 var best=null,bd=30000,r=Math.PI/180;
 Object.keys(data.clusters).forEach(function(k){data.clusters[k].stations.forEach(function(st){var x=Math.sin((st.lat-at.lat)*r/2),y=Math.sin((st.lon-at.lon)*r/2),z=x*x+Math.cos(at.lat*r)*Math.cos(st.lat*r)*y*y,d=12742000*Math.asin(Math.sqrt(Math.min(1,z)));if(d<bd){bd=d;best=k;}});});
 if(best)openClusterNow(best);
}
function closeCluster(){if(!cluster)return;show(region);}
function stationList(){
 var box=$('stationList');box.textContent='';$('filter').hidden=false;$('stationTitle').textContent=cluster?data.clusters[cluster].title:'Main stations';
 var q=$('filter').value.toLowerCase().trim(),stations=(cluster?data.clusters[cluster].stations:hubs(true)).filter(function(s){return !q||[s.name,s.label,s.code].join(' ').toLowerCase().indexOf(q)>=0;}).sort(function(a,b){return a.name.localeCompare(b.name);});
 stations.forEach(function(s){var a=doc.createElement('a');a.className='station-link'+(s.mapped?' mapped':'');a.href=stationURL(s);a.setAttribute('aria-label',(s.mapped?'Open nearby mapped transport at ':'Open departures at ')+s.name);var nm=doc.createElement('span');nm.textContent=s.name;a.appendChild(nm);var ch=doc.createElementNS('http://www.w3.org/2000/svg','svg');ch.setAttribute('class','chev');ch.setAttribute('aria-hidden','true');ch.setAttribute('viewBox','0 0 24 24');ch.setAttribute('fill','none');ch.setAttribute('stroke','currentColor');ch.setAttribute('stroke-width','2');ch.setAttribute('stroke-linecap','round');ch.setAttribute('stroke-linejoin','round');var pa=doc.createElementNS('http://www.w3.org/2000/svg','path');pa.setAttribute('d','m9 18 6-6-6-6');ch.appendChild(pa);a.appendChild(ch);box.appendChild(a);});
 if(!stations.length){var p=doc.createElement('p');p.textContent='No matching main stations.';box.appendChild(p);}
}
function show(which){
 cluster=null;$('clusterBack').hidden=true;
 region=which==='europe'?'europe':'uk';current=regionShape(countries,region);
 $('title').textContent=region==='europe'?'Europe · Railway map':'UK & Ireland · Railway map';
 $('ukTab').setAttribute('aria-pressed',String(region==='uk'));$('europeTab').setAttribute('aria-pressed',String(region==='europe'));
 $('corridorLegend').hidden=region==='europe';$('filter').value='';
 setStatus('Select a station to open it in Tim’s Timetable. Bright dots have departure feeds; muted dots show mapped stops only.');
 resetView();while(svg.firstChild)svg.removeChild(svg.firstChild);var p=projectCountry(current,region==='europe');drawLand(current,p);drawHubs(p);stationList();
 try{var q=new URLSearchParams();if(region==='europe')q.set('region','europe');if(query.back)q.set('back',query.back);history.replaceState(null,'','map.html'+(q.toString()?'?'+q.toString():''));}catch(e){}
}
$('ukTab').onclick=function(){if(data)show('uk');};$('europeTab').onclick=function(){if(data)show('europe');};
$('filter').oninput=stationList;$('clusterBack').onclick=closeCluster;if(doc.addEventListener)doc.addEventListener('keydown',function(e){if(e.key==='Escape'&&cluster)closeCluster();});
// Zoom and pan the map without changing the board or intercepting a station tap.
try{if(root.innerWidth<800){VH=1000;svg.setAttribute('viewBox','0 0 760 1000');}}catch(e){}
var view={x:0,y:0,w:760,h:VH},points={},gesture=null,blockClickUntil=0,lastTap=0,lastTapPos=null;
function updateView(){
 view.w=Math.max(152,Math.min(760,view.w));view.h=view.w*VH/760;
 view.x=Math.max(0,Math.min(760-view.w,view.x));view.y=Math.max(0,Math.min(VH-view.h,view.y));
 svg.setAttribute('viewBox',[view.x,view.y,view.w,view.h].join(' '));
 $('zoomIn').disabled=view.w<=152.01;$('zoomOut').disabled=view.w>=759.99;
 $('resetMap').disabled=view.w>=759.99&&view.x===0&&view.y===0;
}
function resetView(){view={x:0,y:0,w:760,h:VH};updateView();}
function mapPoint(p){var r=svg.getBoundingClientRect(),scale=Math.min(r.width/view.w,r.height/view.h);return {x:view.x+(p.x-r.left-(r.width-view.w*scale)/2)/scale,y:view.y+(p.y-r.top-(r.height-view.h*scale)/2)/scale};}
function zoomBy(factor,p){var r=svg.getBoundingClientRect();p=p||{x:r.left+r.width/2,y:r.top+r.height/2};var before=mapPoint(p),ratio=Math.max(152,Math.min(760,view.w/factor))/view.w;view.x=before.x-(before.x-view.x)*ratio;view.y=before.y-(before.y-view.y)*ratio;view.w*=ratio;view.h*=ratio;updateView();}
function values(){return Object.keys(points).map(function(k){return points[k];});}
function mid(a,b){return {x:(a.x+b.x)/2,y:(a.y+b.y)/2};}
function distance(a,b){return Math.sqrt(Math.pow(a.x-b.x,2)+Math.pow(a.y-b.y,2));}
function stationTarget(t){while(t&&t!==svg){if(t.getAttribute&&String(t.getAttribute('class')||'').indexOf('map-station')>=0)return true;t=t.parentNode;}return false;}
function down(id,x,y,t){points[id]={x:x,y:y};var p=values();if(p.length===1)gesture={start:p[0],prev:p[0],moved:false,station:stationTarget(t)};else if(p.length===2)gesture={prev:mid(p[0],p[1]),span:distance(p[0],p[1]),moved:true,station:false};}
function move(id,x,y){if(!points[id]||!gesture)return false;points[id]={x:x,y:y};var p=values(),r=svg.getBoundingClientRect(),scale=Math.min(r.width/view.w,r.height/view.h);
 if(p.length>=2){var center=mid(p[0],p[1]),span=distance(p[0],p[1]);if(gesture.span>0&&span>0){zoomBy(span/gesture.span,gesture.prev);scale=Math.min(r.width/view.w,r.height/view.h);view.x-=(center.x-gesture.prev.x)/scale;view.y-=(center.y-gesture.prev.y)/scale;updateView();}gesture.prev=center;gesture.span=span;gesture.moved=true;return true;}
 if(!gesture.moved&&distance(p[0],gesture.start||p[0])>6)gesture.moved=true;
 if(gesture.moved){view.x-=(p[0].x-gesture.prev.x)/scale;view.y-=(p[0].y-gesture.prev.y)/scale;updateView();}
 gesture.prev=p[0];return gesture.moved;
}
function up(id,x,y,cancelled){if(!points[id])return;delete points[id];var p=values();if(p.length){gesture={start:p[0],prev:p[0],moved:true,station:false};blockClickUntil=Date.now()+350;return;}
 if(gesture&&gesture.moved){blockClickUntil=Date.now()+350;lastTap=0;}else if(!cancelled&&gesture&&!gesture.station){var now=Date.now(),at={x:x,y:y};if(now-lastTap<350&&lastTapPos&&distance(at,lastTapPos)<32){resetView();lastTap=0;blockClickUntil=now+350;}else{lastTap=now;lastTapPos=at;}}gesture=null;
}
svg.addEventListener('click',function(e){if(Date.now()<blockClickUntil){e.preventDefault();e.stopImmediatePropagation();}},true);
svg.addEventListener('dblclick',function(e){if(!stationTarget(e.target)){e.preventDefault();resetView();}});
svg.addEventListener('wheel',function(e){if(e.ctrlKey||e.metaKey){e.preventDefault();zoomBy(e.deltaY<0?1.15:1/1.15,{x:e.clientX,y:e.clientY});}},{passive:false});
if(root.PointerEvent){
 svg.addEventListener('pointerdown',function(e){if(e.pointerType==='mouse'&&e.button!==0)return;down(e.pointerId,e.clientX,e.clientY,e.target);});
 root.addEventListener('pointermove',function(e){if(move(e.pointerId,e.clientX,e.clientY)){e.preventDefault();if(svg.setPointerCapture)try{svg.setPointerCapture(e.pointerId);}catch(ignore){}}},{passive:false});
 root.addEventListener('pointerup',function(e){up(e.pointerId,e.clientX,e.clientY,false);});
 root.addEventListener('pointercancel',function(e){up(e.pointerId,e.clientX,e.clientY,true);});
}else{
 function eachTouch(e,fn){for(var i=0;i<e.changedTouches.length;i++)fn(e.changedTouches[i]);}
 svg.addEventListener('touchstart',function(e){eachTouch(e,function(t){down(t.identifier,t.clientX,t.clientY,t.target);});},{passive:true});
 svg.addEventListener('touchmove',function(e){var moved=false;eachTouch(e,function(t){moved=move(t.identifier,t.clientX,t.clientY)||moved;});if(moved)e.preventDefault();},{passive:false});
 svg.addEventListener('touchend',function(e){eachTouch(e,function(t){up(t.identifier,t.clientX,t.clientY,false);});});
 svg.addEventListener('touchcancel',function(e){eachTouch(e,function(t){up(t.identifier,t.clientX,t.clientY,true);});});
 svg.addEventListener('mousedown',function(e){if(e.button===0)down('mouse',e.clientX,e.clientY,e.target);});
 root.addEventListener('mousemove',function(e){if(move('mouse',e.clientX,e.clientY))e.preventDefault();});
 root.addEventListener('mouseup',function(e){up('mouse',e.clientX,e.clientY,false);});
}
$('zoomIn').onclick=function(){zoomBy(1.5);};$('zoomOut').onclick=function(){zoomBy(1/1.5);};$('resetMap').onclick=resetView;resetView();

if(query.back&&/^\?[^#]{0,600}$/.test(query.back))$('backBoard').href='./'+query.back;
get('map-world.json',function(err,world){if(err){setStatus(err+'. Please try again.');return;}try{countries=decode(world);}catch(e){setStatus('Map data unavailable.');return;}
 get('map-hubs.json',function(err,hubs){if(err){setStatus(err+'. Please try again.');return;}data=hubs;geoLoad(function(){
 show(query.region);
 var ap=/^(-?\d{1,2}(\.\d+)?),(-?\d{1,3}(\.\d+)?)$/.exec(query.at||'');if(ap&&region==='uk')nearCluster({lat:+ap[1],lon:+ap[3]});
 });
 });
});
})(typeof window!=='undefined'?window:this);