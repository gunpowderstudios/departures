// Browser-level kiosk recovery with deterministic provider fixtures.
'use strict';
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const pw=require(process.env.PLAYWRIGHT_PATH||'playwright');
const root=path.resolve(__dirname,'..');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.ttf':'font/ttf','.png':'image/png','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{
 const f=path.join(root,new URL(req.url,'http://localhost').pathname);
 if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);res.end();return;}
 res.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);
});
async function run(){
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port, browser=await pw.chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{});
 try{
  const ctx=await browser.newContext({viewport:{width:1024,height:768},serviceWorkers:'block'});
  await ctx.addInitScript(()=>{
   if(!localStorage.getItem('trainspot-v11'))localStorage.setItem('trainspot-v11',JSON.stringify({station:'NWD',locationConfigured:true,returningUser:true}));
   localStorage.setItem('trainspot-v11-travel','off');
  });
  let outcome='online';
  await ctx.route('**/*',route=>{
   const u=route.request().url();if(u.startsWith(base+'/'))return route.continue();
   if(!u.includes('/v1/departures/NWD'))return route.abort();
   const headers={'Access-Control-Allow-Origin':'*'};
   if(outcome==='down')return route.fulfill({status:503,json:{error:'unavailable'},headers});
   if(outcome==='invalid')return route.fulfill({json:{type:'error',error:{message:'bad response'}},headers});
   const stamp=new Date().toISOString(),scheduled=new Date(Date.now()+10*60000).toISOString();
   return route.fulfill({headers,json:{type:'ok',generated_at:stamp,live_data:{type:'arriving'},request:{station:{resolution:{name:'Norwood Junction'}}},data:[{train:{uid:'TEST',operator:{name:'Test rail'}},destination:{name:'London Bridge'},departs:{scheduled,estimate:{type:'forecast',at:scheduled}},platform:{type:'known',number:'1'},calling_points:[]}] }});
  });
  const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  const status=()=>p.locator('#connection').textContent();
  await p.goto(base+'/index.html');
  await p.waitForFunction(()=>document.getElementById('connection').textContent==='Live departures');
  assert.match(await p.locator('#rows').textContent(),/London Bridge/i);
  let saved=await p.evaluate(()=>localStorage.getItem('tt-offline-v1'));
  assert.ok(saved);
  await ctx.setOffline(true);
  await p.waitForFunction(()=>document.getElementById('connection').textContent.includes('Offline'));
  assert.equal(await p.locator('#nextTime').textContent(),'—');
  await ctx.setOffline(false);
  await p.waitForFunction(()=>document.getElementById('connection').textContent==='Live departures');
  saved=await p.evaluate(()=>localStorage.getItem('tt-offline-v1'));
  outcome='invalid';await p.reload();
  await p.waitForFunction(()=>document.getElementById('connection').textContent.includes('Offline'));
  assert.equal(await p.evaluate(()=>localStorage.getItem('tt-offline-v1')),saved,'invalid success must not overwrite last good snapshot');
  outcome='down';await p.reload();
  await p.waitForFunction(()=>document.getElementById('connection').textContent.includes('saved'));
  assert.match(await p.locator('#warning').textContent(),/not live/);
  assert.equal(await p.locator('#nextTime').textContent(),'—');
  assert.match(await p.locator('#rows').textContent(),/London Bridge/i);
  outcome='online';await p.evaluate(()=>window.dispatchEvent(new Event('online')));
  await p.waitForFunction(()=>document.getElementById('connection').textContent==='Live departures');
  assert.match(await status(),/Live departures/);
  assert.deepEqual(errors,[]);
  await ctx.close();
  console.log('Board recovery passed: offline countdown, online recovery, invalid data does not replace snapshot, 503 saved board and reconnection.');
 }finally{await browser.close();server.close();}
}
run().catch(e=>{console.error(e);server.close();process.exitCode=1;});
