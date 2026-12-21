/* Tim's Timetable: sends feed lookups through the caching proxy (feeds.js v1.1.0). Callers fall back to the direct feed if the proxy fails. */
(function(){
'use strict';
var P='https://tt-proxy.tim-c02.workers.dev/',M=[['https://api.traini.ac/','trainiac/'],['https://api.tfl.gov.uk/','tfl/'],['https://api.postcodes.io/','postcodes/'],['https://photon.komoot.io/','photon/']];
window.__ttVia=function(u){
 for(var i=0;i<M.length;i++){if(u.indexOf(M[i][0])===0)return P+M[i][1]+u.slice(M[i][0].length);}
 if(u.indexOf('https://overpass-api.de/api/interpreter?')===0)return P+'overpass?'+u.slice(u.indexOf('?')+1);
 return null;
};
window.__ttBuses=function(bbox){return P+'buses?bbox='+encodeURIComponent(bbox).replace(/%2C/g,',');};
})();
