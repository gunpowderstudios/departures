// Exercise the actual planner's map conversion and SVG drawing with a minimal
// DOM. Optional: pass a locally downloaded Trainiac journey JSON to test real data.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const code=fs.readFileSync('trip.js','utf8'),stations=JSON.parse(fs.readFileSync('stations.json','utf8'));
function functionSource(name,next){
 const a=code.indexOf('function '+name+'('),b=code.indexOf('function '+next+'(',a+1);
 assert.ok(a>=0&&b>a,name);return code.slice(a,b);
}
function element(tag){return {tag,attrs:{},children:[],style:{},textContent:'',setAttribute(k,v){this.attrs[k]=v;},appendChild(c){this.children.push(c);return c;}};}
const ctx={stations,window:{},document:{createElementNS:(ns,tag)=>element(tag)}};
vm.createContext(ctx);
const chunks=[['findStation','setStation'],['ukTime','minutes'],['minutes','estimate'],['estimate','cancelled'],['platform','name'],['validPlatform','platformMode'],['name','same'],['busTime','routeLink']];
// Some helpers sit next to other declarations. Use known, bounded function
// bodies for helpers, and the actual contiguous map implementation.
for(const [a,b] of chunks){
 const start=code.indexOf('function '+a+'(');const end=code.indexOf('\nfunction '+b+'(',start);
 if(end>start&&end-start<3500)vm.runInContext(code.slice(start,end),ctx);
}
// These helpers are simple formatting dependencies; the map and station lookup
// below are always extracted from the real planner, not reimplemented.
for(const [key,f] of Object.entries({name:p=>p&&(p.name||p.commonName||p.crs)||'Station',ukTime:s=>s?String(s).slice(11,16):'—',busTime:s=>s?String(s).slice(11,16):'—',minutes:n=>n+'m',estimate:(t,live)=>t&&(live&&t.estimate?.type==='forecast'?t.estimate.at:t.scheduled)}))if(typeof ctx[key]!=='function')ctx[key]=f;
vm.runInContext(functionSource('legCoords','geoLoad'),ctx);
const now='2026-12-27T10:30:00+00:00',time={scheduled:now,estimate:{type:'forecast',at:now}};
const leg=(a,b)=>({from:{crs:a,name:a},to:{crs:b,name:b},departs:time,arrives:time});
const fixtures=[{type:'direct',leg:leg('NWD','CRW'),duration_minutes:35},{type:'connecting',legs:[leg('NWD','ECR'),leg('ECR','CRW')],duration_minutes:45}];
if(process.argv[2]){
 const real=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));assert.equal(real.type,'ok');assert.ok(real.data.length);fixtures.push(...real.data);
}
const flat=x=>[x,...x.children.flatMap(flat)];
for(const j of fixtures){
 const mapped=ctx.railMapJourney(j,true);
 assert.ok(mapped,'every supported station in the trip should resolve to coordinates');
 const svg=ctx.routeMapSvg(mapped);assert.ok(svg,'Map should be available');
 const nodes=flat(svg);assert.ok(nodes.some(n=>n.tag==='path'));assert.ok(nodes.some(n=>String(n.textContent).includes('SCHEMATIC')));
 assert.ok(nodes.every(n=>Object.values(n.attrs).every(v=>!String(v).includes('NaN'))),'invalid SVG coordinates');
}
console.log('Journey map checks passed for '+fixtures.length+' rail journeys'+(process.argv[2]?' (including live response)':'')+'.');
