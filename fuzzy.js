/* Typo-tolerant name matching ("autocorrect") shared by the planner and the Where to? box.
   ttFuzzy(query, list, getName, max) returns the closest entries, best first. */
(function(){
 function norm(s){return String(s||'').toLowerCase().replace(/&/g,' and ').replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ').trim();}
 /* Damerau-Levenshtein (adjacent swaps count as one slip). */
 function dl(a,b){
  var al=a.length,bl=b.length;if(!al)return bl;if(!bl)return al;
  var d=[],i,j;for(i=0;i<=al;i++){d[i]=[i];}for(j=0;j<=bl;j++)d[0][j]=j;
  for(i=1;i<=al;i++)for(j=1;j<=bl;j++){
   var c=a.charAt(i-1)===b.charAt(j-1)?0:1;
   d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+c);
   if(i>1&&j>1&&a.charAt(i-1)===b.charAt(j-2)&&a.charAt(i-2)===b.charAt(j-1))d[i][j]=Math.min(d[i][j],d[i-2][j-2]+1);
  }
  return d[al][bl];
 }
 function allowed(len){return len<=3?0:len<=5?1:len<=9?2:3;}
 /* Distance of the query to one name: the whole name, its start, or any single word of it. */
 function score(q,name){
  var n=norm(name),best=dl(q,n);
  var pre=n.slice(0,q.length+1);if(pre)best=Math.min(best,dl(q,pre)+0.2);
  var words=n.split(' ');
  if(words.length>1){
   words.forEach(function(w){if(w.length>2){best=Math.min(best,dl(q,w)+0.5);var p=w.slice(0,q.length);if(p)best=Math.min(best,dl(q,p)+0.7);}});
   for(var i=1;i<words.length;i++){var tail=words.slice(i).join(' ');best=Math.min(best,dl(q,tail.slice(0,q.length+1))+0.4);}
  }
  return best;
 }
 window.ttFuzzy=function(query,list,getName,max){
  var q=norm(query);if(q.length<3||!list||!list.length)return [];
  var lim=allowed(q.length.valueOf())+0.8,out=[];
  for(var i=0;i<list.length;i++){var s=score(q,getName?getName(list[i]):list[i]);if(s<=lim)out.push({s:s,v:list[i]});}
  out.sort(function(a,b){return a.s-b.s;});
  return out.slice(0,max||6).map(function(x){return x.v;});
 };
})();

/* Major stations: ranked first when a search matches several (e.g. Liverpool -> Lime Street). */
(function(){var M={ABD:1,ABW:1,BDM:1,BDQ:1,BHM:1,BMH:1,BOH:1,BRI:1,BRS:1,BTN:1,CAR:1,CBG:1,CDF:1,CHE:1,CHM:1,CNM:1,COL:1,COV:1,DBY:1,DEE:1,DON:1,EDB:1,EXD:1,GLC:1,GLO:1,GLQ:1,GTW:1,HRW:1,HUD:1,HUL:1,INV:1,IPS:1,KGL:1,LAN:1,LCN:1,LDS:1,LEI:1,LIN:1,LIV:1,LUT:1,MAN:1,MAS:1,MKC:1,NCL:1,NMP:1,NOT:1,NRW:1,OXF:1,PBO:1,PLY:1,PMS:1,PNZ:1,POO:1,PRE:1,RDG:1,REA:1,RMD:1,RUG:1,SAL:1,SEV:1,SHF:1,SNS:1,SOC:1,SOS:1,SOU:1,STA:1,STE:1,SWA:1,SWI:1,TMD:1,TON:1,WFJ:1,WIN:1,WKF:1,WVH:1,YRK:1};var L={KGX:1,EUS:1,PAD:1,VIC:1,WAT:1,LST:1,LBG:1,CHX:1,MYB:1,CST:1,FST:1,BFR:1,STP:1,MOG:1,CTK:1};window.ttMajor=function(code){var c=String(code||'').toUpperCase();return L[c]?1:M[c]?0:2;};})();
