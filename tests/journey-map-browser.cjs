// Browser regression for the responsive map dialog. Uses a synthetic mixed
// journey on recognisable station coordinates; no live requests are made.
'use strict';
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const pw=require(process.env.PLAYWRIGHT_PATH||'playwright'),root=path.resolve(__dirname,'..');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.ttf':'font/ttf','.png':'image/png','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{
 const f=path.join(root,new URL(req.url,'http://localhost').pathname);
 if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);res.end();return;}
 res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);
});
const pt=(commonName,lat,lon)=>({commonName,lat,lon}),start=pt('Private starting address',51.39697,-0.0752),bus=pt('Portland Road bus stop',51.398,-0.0738),
 vaux=pt('Vauxhall Rail Station',51.486,-0.123),reading=pt('Reading Rail Station',51.459,-0.972),dest=pt('Moreton-in-Marsh Rail Station',51.992,-1.701);
const time=t=>'2026-12-28T'+t+':00';
const leg=(mode,a,b,from,to,duration,line)=>({mode:{id:mode},departurePoint:a,arrivalPoint:b,departureTime:time(from),arrivalTime:time(to),duration,routeOptions:line?[{name:line}]:[],path:{lineString:JSON.stringify([[a.lat,a.lon],[b.lat,b.lon]])}});
const mixed={journeys:[{startDateTime:time('07:59'),arrivalDateTime:time('11:19'),duration:200,legs:[
 leg('walking',start,bus,'07:59','08:03',4),leg('bus',bus,vaux,'08:03','08:45',42,'196'),
 leg('national-rail',vaux,reading,'08:55','10:12',77),leg('national-rail',reading,dest,'10:20','11:19',59)
]}]};
const boards={
 VXH:{type:'ok',generated_at:new Date().toISOString(),live_data:{type:'arriving'},data:[
  {departs:{scheduled:time('08:55')+'Z'},destination:{crs:'RDG',name:'Reading'},platform:{type:'known',number:'3',source:'forecast'}}
 ]},
 RDG:{type:'ok',generated_at:new Date().toISOString(),live_data:{type:'arriving'},data:[
  // This is a different day's train. Do not assign its platform.
  {departs:{scheduled:'2026-12-27T10:20:00Z'},destination:{name:'Moreton-in-Marsh'},platform:{type:'known',number:'9',source:'forecast'}}
 ]}
};
async function run(){
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port,browser=await pw.chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{});
 try{
  const ctx=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block',hasTouch:true});
  await ctx.addInitScript(()=>{
   window.__copied='';Object.defineProperty(navigator,'clipboard',{value:{writeText(s){window.__copied=s;return Promise.resolve();}}});
   Object.defineProperty(navigator,'geolocation',{value:{getCurrentPosition(ok){ok({coords:{latitude:51.39697,longitude:-0.0752,accuracy:20}});}}});
  });
  await ctx.route('**/*',r=>{
   const url=r.request().url(),match=url.match(/\/v1\/departures\/([A-Z]{3})/);
   if(url.startsWith(base+'/'))return r.continue();
   if(url.includes('/Journey/JourneyResults/'))return r.fulfill({json:mixed,headers:{'Access-Control-Allow-Origin':'*'}});
   if(match&&boards[match[1]])return r.fulfill({json:boards[match[1]],headers:{'Access-Control-Allow-Origin':'*'}});
   return r.abort();
  });
  const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(base+'/trip.html');await p.click('#mixedMode');await p.fill('#busFrom','Norwood Junction');await p.fill('#busTo','Moreton-in-Marsh');
  await p.fill('#time','12');const timedRequest=p.waitForRequest(r=>r.url().includes('/Journey/JourneyResults/')&&new URL(r.url()).searchParams.get('time')==='1200');
  await p.click('#find');await timedRequest;assert.equal(await p.locator('#time').inputValue(),'12:00');
  const launch=p.locator('article.journey .map-btn').first();await launch.waitFor();
  await p.waitForFunction(()=>document.querySelector('.platform-value').textContent==='3');
  assert.deepEqual(await p.locator('.platform-value').allTextContents(),['3','TBC','TBC','TBC']);
  assert.ok(await p.locator('.platform-value').evaluateAll(cells=>cells.every(c=>{
   const style=getComputedStyle(c);return style.backgroundColor==='rgba(0, 0, 0, 0)'&&style.borderLeftWidth==='0px'&&style.borderTopWidth==='0px';
  })), 'platforms are plain text, without shaded boxes or borders');
  assert.equal(await p.locator('.platform-table').count(),2,'walking and buses do not have a platform column');
  for(const width of [1440,1024,768,390,320]){
   await p.setViewportSize({width,height:900});
   assert.ok(await p.evaluate(()=>[...document.querySelectorAll('.platform-table')].every(t=>{
    const head=t.querySelector('.platform-head').getBoundingClientRect();
    return t.getBoundingClientRect().right<=innerWidth&&[...t.querySelectorAll('.platform-value')].every(c=>Math.abs(c.getBoundingClientRect().left-head.left)<2);
   })), 'platform column must fit and align at '+width);
  }
  await p.setViewportSize({width:1440,height:900});
  if(process.env.PLATFORM_SCREENSHOT)await p.locator('.platform-table').first().screenshot({path:process.env.PLATFORM_SCREENSHOT});
  await launch.click();const dialog=p.getByRole('dialog',{name:'Journey map'});await dialog.waitFor();
  const map=dialog.locator('.mapstage'),route=map.locator('path[data-leg="2"]'),shape=()=>route.getAttribute('d');
  const zoom=dialog.getByRole('button',{name:'Zoom in',exact:true}),reset=dialog.getByRole('button',{name:'Fit entire journey'}),steps=dialog.locator('.k-map-step');
  assert.equal(await steps.count(),4);
  assert.match(await steps.nth(3).innerText(),/Moreton-in-Marsh Rail Station/);
  assert.match(await steps.nth(3).innerText(),/Change 2/);
  assert.equal(await map.locator('path[data-leg="0"]').getAttribute('stroke-dasharray'),'2 7');
  assert.equal(await map.locator('path[data-leg="1"]').getAttribute('stroke'),'#ffe34c');
  assert.equal(await map.locator('path[data-leg="2"]').getAttribute('stroke'),'#80ff48');
  // All widths: controls fit, labels stay inside the panel and don't overlap.
  for(const [width,height] of [[1440,900],[1024,768],[768,1024],[390,844],[320,568]]){
   await p.setViewportSize({width,height});await p.waitForTimeout(150);
   const check=await dialog.evaluate(d=>{
    const panel=d.getBoundingClientRect(),map=d.querySelector('.mapstage').getBoundingClientRect(),labels=[...d.querySelectorAll('.journey-map-label')].map(x=>x.querySelector('rect').getBoundingClientRect()),
     overflow=labels.some(b=>b.left<map.left-1||b.right>map.right+1||b.top<map.top-1||b.bottom>map.bottom+1),
     overlap=labels.some((a,i)=>labels.some((b,j)=>j>i&&a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top));
    return {width:panel.width,height:panel.height,stageHeight:map.height,overflow,overlap,sideways:d.scrollWidth>d.clientWidth+2};
   });
   assert.ok(check.width>=width*.88,JSON.stringify(check));assert.ok(check.stageHeight>=200,JSON.stringify(check));assert.equal(check.overflow,false);assert.equal(check.overlap,false);assert.equal(check.sideways,false);
  }
  await p.setViewportSize({width:1440,height:900});await p.waitForTimeout(100);
  if(process.env.MAP_SCREENSHOT)await p.screenshot({path:process.env.MAP_SCREENSHOT});
  const initial=await shape();await zoom.click();await p.waitForFunction(d=>document.querySelector('path[data-leg="2"]').getAttribute('d')!==d,initial);
  const zoomed=await shape();const box=await map.boundingBox();await p.mouse.move(box.x+box.width/2,box.y+box.height/2);await p.mouse.down();await p.mouse.move(box.x+box.width/2+60,box.y+box.height/2+35,{steps:5});await p.mouse.up();
  await p.waitForFunction(d=>document.querySelector('path[data-leg="2"]').getAttribute('d')!==d,zoomed);
  await reset.click();await p.waitForFunction(d=>document.querySelector('path[data-leg="2"]').getAttribute('d')===d,initial);
  await steps.nth(0).click();assert.equal(await steps.nth(0).getAttribute('aria-pressed'),'true');
  await p.waitForFunction(d=>document.querySelector('path[data-leg="2"]').getAttribute('d')!==d,initial);
  await map.dblclick();await p.waitForFunction(d=>document.querySelector('path[data-leg="2"]').getAttribute('d')===d,initial);assert.equal(await steps.nth(0).getAttribute('aria-pressed'),'false');
  await map.focus();await p.keyboard.press('+');await p.waitForFunction(d=>document.querySelector('path[data-leg="2"]').getAttribute('d')!==d,initial);await p.keyboard.press('Home');await p.waitForFunction(d=>document.querySelector('path[data-leg="2"]').getAttribute('d')===d,initial);
  await p.setViewportSize({width:390,height:844});await p.waitForTimeout(150);
  if(process.env.MAP_MOBILE_SCREENSHOT)await p.screenshot({path:process.env.MAP_MOBILE_SCREENSHOT});
  const mobileShape=await shape();
  // Dispatch a two-finger pinch through the legacy touch-event path.
  await map.evaluate(e=>{const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,t=(id,dx)=>new Touch({identifier:id,target:e,clientX:x+dx,clientY:y});
   e.dispatchEvent(new TouchEvent('touchstart',{touches:[t(1,-30),t(2,30)],bubbles:true,cancelable:true}));
   e.dispatchEvent(new TouchEvent('touchmove',{touches:[t(1,-60),t(2,60)],bubbles:true,cancelable:true}));
   e.dispatchEvent(new TouchEvent('touchend',{touches:[],bubbles:true,cancelable:true}));
  });
  await p.waitForFunction(d=>document.querySelector('path[data-leg="2"]').getAttribute('d')!==d,mobileShape);
  await p.keyboard.press('Escape');assert.equal(await dialog.count(),0);
  assert.equal(await launch.evaluate(e=>document.activeElement===e),true);
  await p.goto(base+'/trip.html');await p.click('#mixedMode');await p.fill('#busTo','Moreton-in-Marsh');await p.click('#busLocate');
  await p.click('#find');await p.getByRole('button',{name:'Copy trip',exact:true}).click();
  await p.waitForFunction(()=>window.__copied.indexOf('mode=any')>=0);
  const copied=await p.evaluate(()=>window.__copied);assert.match(copied,/Portland Road bus stop/);
  assert.ok(!copied.includes('Private starting address')&&!copied.includes('51.39697')&&!copied.includes('Current location'),'GPS or private address must never appear in a shared journey');
  assert.match(copied,/origin=Portland%20Road%20bus%20stop/);
  assert.deepEqual(errors,[]);await ctx.close();console.log('Journey map browser checks passed: five sizes, full names, transport colours, changes, fit, drag, pinch, keyboard, focus and label placement.');
 }finally{await browser.close();server.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
