/* Service disruption notice on the live train board.
   Reads TfL line status (which also covers National Rail operators), and shows one short line
   under the station name when the train operators serving the station are not on Good Service. */
(function(){
 var URL='https://api.tfl.gov.uk/Line/Mode/national-rail,overground,elizabeth-line/Status';
 var DETAILS='https://www.nationalrail.co.uk/status-and-disruptions/';
 var box,lines=null,lastLoad=0;
 function norm(s){return String(s||'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();}
 // Each train's row carries its operator's name (render() in index.html). The name isn't always shown: scrolling calling points take its place.
 function rowsWithOperator(){return Array.prototype.slice.call(document.querySelectorAll('#rows [data-operator-name]'));}
 function operatorsOnBoard(){
  var seen={},out=[];
  rowsWithOperator().forEach(function(tr){
   var n=norm(tr.getAttribute('data-operator-name'));if(n&&!seen[n]){seen[n]=1;out.push(n);}
  });
  return out;
 }
 // TfL calls some train companies by another name.
 var ALIAS={lner:'london north eastern railway','london northwestern railway':'west midlands trains'};
 // London Overground is one operator but six lines, so tell them apart by where this station's trains go.
 var OG={windrush:['croydon','crystal palace','new cross','highbury','dalston','surrey quays','clapham junction','whitechapel','shadwell','canada water'],
  mildmay:['richmond','stratford','willesden','gunnersbury','kew','acton central','south acton'],
  lioness:['watford','euston','harrow','wembley'],suffragette:['barking','gospel oak','walthamstow','upper holloway'],
  weaver:['cheshunt','enfield','chingford','hackney downs','liverpool street'],liberty:['romford','upminster','emerson park','harold wood']};
 // Where this station's Overground trains go. Other companies' trains to Stratford, say, don't count.
 function destinations(){
  return rowsWithOperator().filter(function(tr){return norm(tr.getAttribute('data-operator-name')).indexOf('overground')>=0;}).map(function(tr){return norm(tr.cells[1].textContent);});
 }
 function overgroundServes(lineName){
  var words=OG[lineName];if(!words)return false;
  return destinations().some(function(d){return words.some(function(w){return d.indexOf(w)>=0;});});
 }
 // Whole words from the start, so "Northern" isn't Great Northern. Tube and DLR lines never match: their trains aren't on this board, and Central isn't Grand Central.
 function matches(op,line){
  var name=norm(line.name),mode=line.modeName;op=ALIAS[op]||op;
  if(mode==='overground')return op.indexOf('overground')>=0&&overgroundServes(name);
  if(mode==='elizabeth-line')return op.indexOf('elizabeth')>=0;
  if(mode!=='national-rail'||!name)return false;
  return op===name||op.indexOf(name+' ')===0||name.indexOf(op+' ')===0;
 }
 // National Rail's "Special Service" (0) is only a link, so a status that says what is wrong comes first.
 function rank(status){return status.statusSeverity===0?99:status.statusSeverity;}
 function worst(line){
  var list=line.lineStatuses||[],w=null;
  list.forEach(function(s){if(s.statusSeverity===10)return;if(!w||rank(s)<rank(w))w=s;});
  return w;
 }
 function clip(t,n){t=String(t||'').replace(/\s+/g,' ').trim();return t.length>n?t.slice(0,n-1).replace(/\s+\S*$/,'')+'…':t;}
 function ensureBox(){
  if(box)return box;
  var board=document.getElementById('board');if(!board||!board.parentNode)return null;
  box=document.createElement('div');box.id='disruptionNote';box.setAttribute('role','status');box.hidden=true;
  board.parentNode.insertBefore(box,board);return box;
 }
 function render(){
  var b=ensureBox();if(!b)return;
  if(!lines||document.body.classList.contains('bus-mode')){b.hidden=true;return;}
  var ops=operatorsOnBoard(),found=[];
  lines.forEach(function(line){
   var s=worst(line);if(!s)return;
   if(ops.some(function(op){return matches(op,line);}))found.push({line:line,status:s});
  });
  if(!found.length){b.hidden=true;return;}
  found.sort(function(a,c){return rank(a.status)-rank(c.status);});
  var f=found[0],reason=String(f.status.reason||(f.status.disruption&&f.status.disruption.description)||'');
  var link=/https?:\/\/\S+/.exec(reason);
  var text=reason.replace(/https?:\/\/\S+/g,'').replace(/^[^:]*:\s*/,'');
  b.textContent='';
  var head=document.createElement('strong');head.textContent=f.line.name+' · '+f.status.statusSeverityDescription;b.appendChild(head);
  if(found.length>1){var more=document.createElement('span');more.className='dn-more';more.textContent=' +'+(found.length-1)+' more';head.appendChild(more);}
  if(clip(text,10)){var p=document.createElement('span');p.className='dn-reason';p.textContent=clip(text,150);b.appendChild(p);}
  var a=document.createElement('a');a.href=link?link[0]:DETAILS;a.target='_blank';a.rel='noopener';a.textContent='Details';b.appendChild(a);
  b.hidden=false;
 }
 function load(){
  if(document.hidden||!window.TTTransport)return;
  lastLoad=Date.now();
  window.TTTransport.read(URL,function(err,data){
   if(err||!Array.isArray(data))return;
   lines=data;render();
  });
 }
 function tick(){
  if(!lines||Date.now()-lastLoad>300000)load();else render();
 }
 setInterval(tick,15000);
 setTimeout(tick,2500);
 document.addEventListener('visibilitychange',function(){if(!document.hidden)setTimeout(tick,500);});
})();
