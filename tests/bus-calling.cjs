// Verify the 410 destination-blind alias against normal branch/direction rules.
// Optional live replay: pass the inbound and outbound TfL route sequence JSON.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('index.html','utf8');
const context=vm.createContext({});
for(const [start,end] of [['busCallingPoints','header'],['busHeading','timesAttr']]){
 const a=html.indexOf('function '+start+'(');
 assert.ok(a>=0);
 // Both helpers are standalone top-level functions ending on a line with }.
 const b=html.indexOf('\n}',a)+2;assert.ok(b>a);
 vm.runInContext(html.slice(a,b),context);
}
const stop=(id,name)=>({id,name});
const north=[stop('N','Cypress Road'),stop('A','Crystal Palace Station'),stop('CP','Crystal Palace Parade')];
const south=[stop('S','Cypress Road'),stop('B','Wallington Station / Manor Road'),stop('SF','Shotfield')];
const seq={branches:[{direction:'inbound',stops:north},{direction:'outbound',stops:south}]};
function calls(s,id,d){return Array.from(context.busCallingPoints(s,id,d));}
const a={lineId:'410',direction:'outbound',destinationName:'Wallington',destinationNaptanId:''};
const b={lineId:'410',direction:'inbound',destinationName:'Crystal Palace',destinationNaptanId:''};
assert.equal(context.busHeading('Shotfield','410'),'Wallington');
assert.equal(context.busHeading('Crystal Palace Parade','410'),'Crystal Palace');
assert.equal(context.busHeading('Shotfield','196'),'Shotfield');
assert.equal(context.busHeading('Towards Elephant & Castle','196'),'Elephant & Castle');
assert.deepEqual(calls(seq,'S',a),['Wallington Station / Manor Road','Shotfield']);
assert.deepEqual(calls(seq,'N',b),['Crystal Palace Station','Crystal Palace Parade']);
assert.deepEqual(calls(seq,'S',{...a,lineId:'196'}),[]);
assert.deepEqual(calls(seq,'N',a),[]);
assert.deepEqual(calls(seq,'S',{...a,destinationName:'Wrong',destinationNaptanId:'B'}),['Wallington Station / Manor Road']);
assert.deepEqual(calls({branches:[{stops:[stop('S','Cypress Road'),stop('SF','Shotfield'),stop('OTHER','Other terminus')]}]},'S',a),[]);
if(process.argv[2]&&process.argv[3]){
 const dirs=['inbound','outbound'];
 const live={branches:dirs.flatMap((direction,i)=>JSON.parse(fs.readFileSync(process.argv[2+i],'utf8')).stopPointSequences.map(x=>({direction,stops:x.stopPoint.map(s=>({id:s.id,name:s.name}))})))};
 const n=calls(live,'490005914N',b),s=calls(live,'490005914S',a);
 assert.equal(n.at(-1),'Crystal Palace Parade');assert.equal(s.at(-1),'Shotfield');
 assert.equal(n.length,8);assert.equal(s.length,38);
 console.log('Real TfL 410 route sequence replay: '+n.length+' northbound and '+s.length+' southbound onward stops.');
}
assert.match(html,/id="homeBtn" href="trip.html\?home=1" aria-label="Get me home"/);
assert.match(html,/\["homeBtn","displayHomeBtn"\]\.forEach/);
console.log('410 calling-point and Get me home shortcut checks passed.');
