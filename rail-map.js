/* Experimental country map. No live feed requests: station links open the existing board. */
(function(root){
'use strict';
var NS='http://www.w3.org/2000/svg',XLINK='http://www.w3.org/1999/xlink';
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
 var scale=Math.min((hubs?390:660)/spanX,650/spanY),cx=(b[0]+b[2])/2;
 function project(lon,lat){return [380+(lon-cx)*cos*scale,370-(lat-mid)*scale];}
 return {project:project,bounds:b,scale:scale,cos:cos,mid:mid,cx:cx};
}
function arrangeLabels(nodes,min,max,gap){nodes.sort(function(a,b){return a.y-b.y;});nodes.forEach(function(n,i){n.labelY=Math.max(n.y,i?nodes[i-1].labelY+gap:min);});for(var i=nodes.length-1;i>=0;i--)nodes[i].labelY=Math.min(nodes[i].labelY,i===nodes.length-1?max:nodes[i+1].labelY-gap);}
function stationURL(s){return './?station='+encodeURIComponent(s.code)+'&n='+encodeURIComponent(s.name);}
var api={decode:decode,countryAt:countryAt,projectCountry:projectCountry,arrangeLabels:arrangeLabels,stationURL:stationURL};if(typeof module!=='undefined'&&module.exports){module.exports=api;return;}root.TTRailMap=api;
var doc=root.document,$=function(s){return doc.getElementById(s);},svg=$('map'),countries=[],data=null,current=null,requested='',query={};
try{new URLSearchParams(root.location.search).forEach(function(v,k){query[k]=v;});}catch(e){}
var networkCountry={gb:'826',ch:'756',belgium:'056',berlin:'276',norway:'578',bay_area:'840',hongkong:'156'},iso={GB:'826',IE:'372',FR:'250',DE:'276',BE:'056',CH:'756',NO:'578',US:'840',ES:'724',IT:'380',NL:'528',PT:'620',AT:'040',DK:'208',SE:'752',CA:'124',AU:'036',NZ:'554',JP:'392'};
try{requested=query.country||iso[query.iso]||networkCountry[query.network||localStorage.getItem('trainspot-network')]||'826';}catch(e){requested='826';}
function make(tag,attrs,host){var el=doc.createElementNS(NS,tag);Object.keys(attrs||{}).forEach(function(k){el.setAttribute(k,attrs[k]);});(host||svg).appendChild(el);return el;}
function get(url,done){var x=new XMLHttpRequest();x.open('GET',url,true);x.timeout=15000;x.onload=function(){try{if(x.status!==200)throw Error();done(null,JSON.parse(x.responseText));}catch(e){done('Could not load '+url);}};x.onerror=x.ontimeout=function(){done('Could not load '+url);};x.send();}
function setStatus(msg){$('status').textContent=msg;}
function drawLand(country,proj){
 var polygons=country.polygons.map(function(p){return p.map(function(r){return r.map(function(v){return proj.project(v[0],v[1]);});});});
 var path='',step=7;for(var y=18;y<740;y+=step){for(var x=18;x<760;x+=step){if(polygons.some(function(p){return contains([x,y],p);}))path+='M'+x+' '+y+'h0.01 ';}}
 make('path',{d:path,fill:'none',stroke:'#2b5731','stroke-width':3.7,'stroke-linecap':'round'});
}
function drawHubs(proj){
 var nodes=data.stations.map(function(s){var p=proj.project(s.lon,s.lat);return {s:s,x:p[0],y:p[1],side:p[0]<380?'left':'right'};}),by={};nodes.forEach(function(n){by[n.s.code]=n;});
 data.corridors.forEach(function(c){var p=c.map(function(code){return by[code];}).filter(Boolean);if(p.length>1)make('polyline',{points:p.map(function(n){return n.x.toFixed(1)+','+n.y.toFixed(1);}).join(' '),fill:'none',stroke:'#5bbb3e','stroke-width':3,'stroke-dasharray':'0.1 7','stroke-linecap':'round','stroke-linejoin':'round'});});
 ['left','right'].forEach(function(side){var group=nodes.filter(function(n){return n.side===side;});arrangeLabels(group,22,715,23);group.forEach(function(n){
  var anchor=side==='left'?23:737,edge=side==='left'?176:584,leader=side==='left'?n.x-7:n.x+7;
  var a=make('a',{'class':'map-station','aria-label':'Open live departures at '+n.s.name,tabindex:'0'});a.setAttributeNS(XLINK,'xlink:href',stationURL(n.s));a.setAttribute('href',stationURL(n.s));
  var title=make('title',{},a);title.textContent=n.s.name;
  make('path',{d:'M'+leader+' '+n.y+' L'+edge+' '+n.labelY,fill:'none',stroke:'#396b3b','stroke-width':'1.3'},a);
  make('circle',{cx:n.x,cy:n.y,r:8,fill:'#0c1d0e',stroke:'#85ff50','stroke-width':'1.8'},a);
  make('circle',{cx:n.x,cy:n.y,r:4.8,fill:'#a0ff72','class':'core'},a);
  make('circle',{cx:n.x,cy:n.y,r:15,fill:'transparent','class':'hit'},a);
  var t=make('text',{x:anchor,y:n.labelY+5,'text-anchor':side==='left'?'start':'end'},a);t.textContent=n.s.label;
  make('rect',{x:side==='left'?15:584,y:n.labelY-13,width:161,height:25,fill:'transparent'},a);
 });});
}
function stationList(){
 var box=$('stationList');box.textContent='';var isGB=current&&current.id==='826';$('filter').hidden=!isGB;$('stationTitle').textContent=isGB?'Main stations':'Station coverage';
 if(!isGB){var p=doc.createElement('p');p.textContent='Country map preview. Clickable railway hubs are currently available for Great Britain.';box.appendChild(p);return;}
 var q=$('filter').value.toLowerCase().trim(),stations=data.stations.concat(data.terminals).filter(function(s){return !q||[s.name,s.label,s.code].join(' ').toLowerCase().indexOf(q)>=0;}).sort(function(a,b){return a.name.localeCompare(b.name);});
 stations.forEach(function(s){var a=doc.createElement('a');a.className='station-link';a.href=stationURL(s);a.textContent=s.name;var small=doc.createElement('small');small.textContent=s.code+' ›';a.appendChild(small);box.appendChild(a);});
 if(!stations.length){var p=doc.createElement('p');p.textContent='No matching main stations.';box.appendChild(p);}
}
function show(country){
 if(!country)return;current=country;$('country').value=country.id;$('title').textContent=country.id==='826'?'Great Britain · Railway map':country.name+' · Transport map';var gb=country.id==='826';setStatus(gb?'Choose a bright green station to open its live departure board.':'Explore the country outline. Railway hubs are not yet connected here.');$('corridorLegend').hidden=!gb;$('hubLegend').hidden=!gb;
 while(svg.firstChild)svg.removeChild(svg.firstChild);var p=projectCountry(country,gb);drawLand(country,p);if(gb)drawHubs(p);stationList();
 try{history.replaceState(null,'','?country='+encodeURIComponent(country.id)+(query.back?'&back='+encodeURIComponent(query.back):''));}catch(e){}
}
function locate(){
 if(!navigator.geolocation){setStatus('Location is not available. Select a country instead.');return;}setStatus('Finding your country…');
 navigator.geolocation.getCurrentPosition(function(p){var c=countryAt(countries,p.coords.latitude,p.coords.longitude);if(c)show(c);else setStatus('Could not match your position to a country. Select one above.');},function(){setStatus('Location unavailable. Select a country above.');},{maximumAge:300000,timeout:12000,enableHighAccuracy:false});
}
$('locate').onclick=locate;$('country').onchange=function(){show(countries.filter(function(c){return c.id===$('country').value;})[0]);};$('filter').oninput=stationList;$('zoom').onclick=function(){var on=$('mapScroll').classList.toggle('enlarged');$('zoom').textContent=on?'Fit map':'Enlarge map';$('zoom').setAttribute('aria-pressed',String(on));};
if(query.back&&/^\?[^#]{0,600}$/.test(query.back))$('backBoard').href='./'+query.back;
get('map-world.json',function(err,world){if(err){setStatus(err+'. Please try again.');return;}try{countries=decode(world);}catch(e){setStatus('Map data unavailable.');return;}
 get('map-hubs.json',function(err,hubs){if(err){setStatus(err+'. Please try again.');return;}data=hubs;
 countries.slice().sort(function(a,b){return a.name.localeCompare(b.name);}).forEach(function(c){var o=doc.createElement('option');o.value=c.id;o.textContent=c.name;$('country').appendChild(o);});
 show(countries.filter(function(c){return c.id===requested;})[0]||countries.filter(function(c){return c.id==='826';})[0]);
 if(!query.country&&!query.iso&&navigator.permissions&&navigator.permissions.query)navigator.permissions.query({name:'geolocation'}).then(function(p){if(p.state==='granted')locate();}).catch(function(){});
 });
});
})(typeof window!=='undefined'?window:this);