// Check the actual saved-trip alert classifier with stable test data.
const assert=require('node:assert/strict'),fs=require('node:fs');
const source=fs.readFileSync('thermos.js','utf8');
const judge=new Function('TTTransport',source.slice(source.indexOf('function judge('),source.indexOf('function paint('))+'\nreturn judge;')({isFresh:(_value,meta)=>!meta?.offline});
const trip={kind:'rail'},t=Date.now();
const timing=(delay,type='forecast')=>({scheduled:new Date(t).toISOString(),estimate:{type,at:new Date(t+delay*60000).toISOString()}});
const data=(delay,kind='forecast')=>({type:'ok',generated_at:new Date(t).toISOString(),live_data:{type:'arriving'},data:[{type:'direct',departs:timing(delay),arrives:timing(delay),leg:{departs:timing(delay,kind),arrives:timing(delay)}}]});
assert.equal(judge(trip,data(1)).lvl,0);
assert.match(judge(trip,data(1)).txt,/1 min late/);
assert.equal(judge(trip,data(9)).lvl,0);
assert.equal(judge(trip,data(10)).lvl,1);
assert.equal(judge(trip,data(30)).lvl,2);
assert.equal(judge(trip,data(0,'cancelled')).lvl,2);
assert.equal(judge(trip,data(0),{offline:true}),null);
console.log('Saved trip alerts: minor delays informational, 10+ minutes alert, 30+ or cancellation urgent.');
