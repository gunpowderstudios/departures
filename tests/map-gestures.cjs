// Simulate gesture events on a small SVG fixture without a browser.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const handlers={},windowHandlers={},attrs={};let nodes={};
const svg={addEventListener:(name,fn)=>handlers[name]=fn,setAttribute:(name,val)=>attrs[name]=val,getBoundingClientRect:()=>({left:0,top:0,width:760,height:740}),setPointerCapture:()=>{}};
function node(id){if(id==='map')return svg;return nodes[id]||(nodes[id]={});}
const window={document:{getElementById:node},location:{search:''},PointerEvent:function(){},addEventListener:(name,fn)=>windowHandlers[name]=fn};
function XMLHttpRequest(){this.open=()=>{};this.send=()=>{};}
vm.runInNewContext(fs.readFileSync('rail-map.js','utf8'),{window,XMLHttpRequest,URLSearchParams,Date,Math});
function view(){return attrs.viewBox.split(' ').map(Number);}
function event(id,x,y,target=svg){return {pointerId:id,pointerType:'touch',clientX:x,clientY:y,target,preventDefault(){},stopImmediatePropagation(){}};}
assert.deepEqual(view(),[0,0,760,740]);
node('zoomIn').onclick();assert.ok(view()[2]<760);
const x=view()[0];handlers.pointerdown(event(1,400,400));windowHandlers.pointermove(event(1,350,400));windowHandlers.pointerup(event(1,350,400));assert.ok(view()[0]>x);
node('resetMap').onclick();assert.deepEqual(view(),[0,0,760,740]);
handlers.pointerdown(event(1,300,400));handlers.pointerdown(event(2,400,400));windowHandlers.pointermove(event(2,500,400));assert.ok(view()[2]<760);windowHandlers.pointerup(event(2,500,400));windowHandlers.pointerup(event(1,300,400));
handlers.pointerdown(event(1,200,200));windowHandlers.pointerup(event(1,200,200));handlers.pointerdown(event(1,200,200));windowHandlers.pointerup(event(1,200,200));assert.deepEqual(view(),[0,0,760,740]);
console.log('Map gesture checks passed: button zoom, drag, pinch, double tap reset.');
