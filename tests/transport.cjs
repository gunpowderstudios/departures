// Run with node tests/transport.cjs
const assert=require('node:assert/strict');
const window={};
let requests=[];
function XMLHttpRequest(){this.open=(m,url)=>this.url=url;this.send=()=>requests.push(this);}
function reply(data){const x=requests.shift();x.status=200;x.responseText=JSON.stringify(data);x.onload();}
function run(source){new Function('window','XMLHttpRequest',source)(window,XMLHttpRequest);}
run(require('node:fs').readFileSync('transport-engine.js','utf8'));
run(require('node:fs').readFileSync('global-board.js','utf8'));
const engine=window.TTTransport,board=window.GlobalBoard;
let n=0;
engine.read('stations.json',()=>n++);engine.read('stations.json',()=>n++);
assert.equal(requests.length,1);reply([]);assert.equal(n,2);
const now=Date.now(),at=new Date(now).toISOString(),bus={id:'1',op:'A',line:'7',lat:1,lon:1,at};
assert.equal(engine.vehicles([bus,bus,{...bus,id:'2',at:'2000-01-01'}],{},[],()=>20,now).length,1);
assert.equal(engine.vehicles([bus],{},[],()=>1300,now).length,0);
let result;
board.search('belgium','',{lat:51.217,lon:4.421},(err,list)=>{result=list;});
reply({station:[{id:'BE.NMBS.008821006',locationX:'4.421',locationY:'51.217',name:'Antwerp'}]});
assert.equal(result[0].name,'Antwerp');
board.board('belgium',result[0].code,(err,list)=>{result=list;});
const row={station:'Brussels',vehicle:'BE.NMBS.IC1',time:Math.floor(now/1000)+300,delay:'60',platform:'2'};
reply({departures:{departure:[row,row,{...row,vehicle:'IC2',delay:null},{...row,vehicle:'IC3',canceled:'1'}]}});
assert.equal(result.length,3);
assert.equal(result.map(x=>x.quality).sort().join(','),'cancelled,prediction,scheduled');
assert.equal(result.filter(x=>x.line==='IC1')[0].forecast-result.filter(x=>x.line==='IC1')[0].scheduled,60000);
