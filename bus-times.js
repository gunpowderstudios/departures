/* TfL publishes exact journeys and frequency bands. Only use exact times. */
(function(root){
'use strict';
var day=86400000,minute=60000;
function offset(ms){
 var year=new Date(ms).getUTCFullYear();
 function change(month){var end=Date.UTC(year,month,0,1);return end-new Date(end).getUTCDay()*day;}
 return ms>=change(3)&&ms<change(10)?3600000:0;
}
function localToUTC(wall){
 var t=wall-offset(wall);
 // Skip nonexistent and ambiguous clock-change times.
 if(t+offset(t)!==wall||t-3600000+offset(t-3600000)===wall)return NaN;
 return t;
}
function applies(name,dow){
 var s=String(name||'').toLowerCase().trim().replace(/\s+/g,' ');
 if(/^daily$|^every day$|^all days$/.test(s))return true;
 if(/^weekdays?$/.test(s))return dow>0&&dow<6;
 if(/^weekends?$/.test(s))return dow===0||dow===6;
 var days=['sun','mon','tue','wed','thu','fri','sat'];
 s=s.replace(/(sun|mon|tue|wed|thu|fri|sat)(day|sday|nesday|rsday|urday)?s?\b/g,'$1');
 if(!/^(sun|mon|tue|wed|thu|fri|sat)(\s*(to|and|,|&|\/|-|–)\s*(sun|mon|tue|wed|thu|fri|sat))*$/.test(s))return false;
 return s.split(/\s*(?:and|,|&|\/)\s*/).some(function(part){
  var range=part.split(/\s*(?:to|-|–)\s*/),a=days.indexOf(range[0]),b=days.indexOf(range[1]);
  return range.length===1?a===dow:(dow-a+7)%7<=(b-a+7)%7;
 });
}
function parse(data){
 var names=Object.create(null),routes=[];
 (data.stations||[]).concat(data.stops||[]).forEach(function(s){names[s.id||s.naptanId]=s.name||s.commonName;});
 ((data.timetable||{}).routes||[]).forEach(function(r){
  var paths=Object.create(null);
  (r.stationIntervals||[]).forEach(function(group){
   var points=(group.intervals||[]).map(function(x){return {id:x.stopId,name:names[x.stopId]};});
   if(points.length&&points[points.length-1].name)paths[group.id]=points;
  });
  routes.push({paths:paths,schedules:(r.schedules||[]).map(function(s){
   var times=[];
   (s.knownJourneys||[]).forEach(function(j){
    if(!/^\d{1,2}$/.test(j.hour)||!/^\d{1,2}$/.test(j.minute)||+j.minute>59||+j.hour>29)return;
    var path=paths[j.intervalId];if(path)times.push({mins:+j.hour*60+(+j.minute),path:path});
   });
   return {name:s.name,times:times};
  })});
 });
 return routes;
}
function merge(live,entries,now){
 var out=live.slice(),last=Object.create(null),seen=Object.create(null),base=Math.floor((now+offset(now))/day)*day;
 live.forEach(function(d){var k=d.sid+'|'+d.line;last[k]=Math.max(last[k]||0,d.arrival);});
 entries.forEach(function(entry){
  var k=entry.sid+'|'+entry.line,after=Math.max(now,last[k]?last[k]+3*minute:now);
  entry.routes.forEach(function(r){
   for(var n=-1;n<=1;n++){
    var date=base+n*day,dow=new Date(date).getUTCDay();
    r.schedules.forEach(function(s){
     if(!applies(s.name,dow))return;
     s.times.forEach(function(j){
      var t=localToUTC(date+j.mins*minute);
      if(!(t>after&&t<=now+day))return;
      var path=j.path,dest=path[path.length-1],key=k+'|'+dest.id+'|'+t;
      if(seen[key])return;seen[key]=true;
      out.push({scheduled:true,arrival:t,sid:entry.sid,line:entry.line,stop:entry.stop,stopName:entry.stopName,destination:dest.name,calling:path.map(function(x){return x.name;}).filter(Boolean)});
     });
    });
   }
  });
 });
 return out.sort(function(a,b){return a.arrival-b.arrival;});
}
root.BusTimes={parse:parse,merge:merge};
})(window);
