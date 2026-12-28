// Browser integration with mocked OS permissions, push subscription and alert API.
// No registrations or notifications are sent to production.
'use strict';
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const pw=require(process.env.PLAYWRIGHT_PATH||'playwright');
const root=path.resolve(__dirname,'..');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.ttf':'font/ttf','.png':'image/png'};
const server=http.createServer((req,res)=>{
 const p=path.join(root,new URL(req.url,'http://localhost').pathname);
 if(!p.startsWith(root+path.sep)||!fs.existsSync(p)||!fs.statSync(p).isFile()){res.writeHead(404);return res.end();}
 res.writeHead(200,{'Content-Type':mime[path.extname(p)]||'application/octet-stream'});fs.createReadStream(p).pipe(res);
});
const dt=m=>new Date(Date.now()+m*60000).toISOString(),t=m=>({scheduled:dt(m),estimate:{type:'forecast',at:dt(m)}}),
 a={crs:'NWD',name:'Norwood Junction'},b={crs:'CRW',name:'Crawley'},leg={from:a,to:b,departs:t(10),arrives:t(40),departure_platform:{type:'known',number:'2',source:'forecast'}};
const rail={type:'ok',generated_at:dt(0),live_data:{type:'arriving'},data:[{type:'direct',leg,duration_minutes:30,departs:leg.departs,arrives:leg.arrives}]};
const privateStart={commonName:'Private house',lat:51.395,lon:-0.075},publicStop={commonName:'Public bus stop',naptanId:'490000000A',lat:51.396,lon:-0.075},end={commonName:'Private destination',lat:51.4,lon:-0.07};
const mixed={journeys:[{startDateTime:dt(5),arrivalDateTime:dt(25),duration:20,legs:[
 {mode:{id:'walking'},departurePoint:privateStart,arrivalPoint:publicStop,departureTime:dt(5),arrivalTime:dt(10),duration:5},
 {mode:{id:'bus',name:'Bus'},departurePoint:publicStop,arrivalPoint:publicStop,departureTime:dt(10),arrivalTime:dt(20),duration:10,routeOptions:[{name:'410'}]},
 {mode:{id:'walking'},departurePoint:publicStop,arrivalPoint:end,departureTime:dt(20),arrivalTime:dt(25),duration:5}
]}]};
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const browser=await pw.chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{});
 try{
  for(const profile of ['android','iphone-browser','iphone-installed','old-ipad','denied']){
   const ctx=await browser.newContext({viewport:{width:profile==='android'?360:390,height:844},serviceWorkers:'block',hasTouch:true});
   await ctx.addInitScript(profile=>{
    window.permCalls=0;window.subCalls=0;
    Object.defineProperty(navigator,'userAgent',{value:profile.includes('iphone')?'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)':profile==='old-ipad'?'Mozilla/5.0 (iPad; CPU OS 12_5 like Mac OS X)':'Mozilla/5.0 (Linux; Android 14)'});
    Object.defineProperty(navigator,'standalone',{value:profile==='iphone-installed'});
    Object.defineProperty(window,'Notification',{value:{permission:'default',requestPermission(){window.permCalls++;return Promise.resolve(profile==='denied'?'denied':'granted');}}});
    Object.defineProperty(window,'PushManager',{value:profile==='old-ipad'?undefined:function(){}});
    const sub={toJSON(){return {endpoint:'https://fcm.googleapis.com/fcm/send/test',keys:{p256dh:'mock',auth:'mock'}};},unsubscribe(){return Promise.resolve(true);}};
    const reg={pushManager:{getSubscription(){return Promise.resolve(null);},subscribe(){window.subCalls++;return Promise.resolve(sub);}}};
    Object.defineProperty(navigator,'serviceWorker',{value:{register(){return Promise.resolve(reg);},ready:Promise.resolve(reg),getRegistration(){return Promise.resolve(reg);}}});
    Object.defineProperty(navigator,'geolocation',{value:{getCurrentPosition(ok){ok({coords:{latitude:51.395,longitude:-0.075,accuracy:10}});},watchPosition(){return 1;},clearWatch(){}}});
   },profile);
   let received=[],mixedMode=false;
   await ctx.route('**/*',async r=>{
    const url=r.request().url();
    if(url.startsWith(base+'/'))return r.continue();
    if(url.includes('tt-journey-alerts.tim-c02.workers.dev')){
     const p=new URL(url).pathname,data=r.request().postDataJSON();received.push({p,data});
     return r.fulfill({json:p==='/config'?{publicKey:'AA'}:p==='/subscribe'?{expires:Date.now()+3600000}:{ok:true},headers:{'Access-Control-Allow-Origin':'*'}});
    }
    if(url.includes('/v1/journey/'))return r.fulfill({json:rail});
    if(url.includes('JourneyResults'))return r.fulfill({json:mixed});
    if(url.includes('StopPoint/Search'))return r.fulfill({json:{matches:[]}});
    if(url.includes('/Arrivals'))return r.fulfill({json:[]});
    return r.abort();
   });
   const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
   await p.goto(base+'/trip.html?mode=rail&from=NWD&to=CRW&go=1');
   await p.getByRole('button',{name:'Start journey',exact:true}).first().click();
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.equal(received.length,0,'no API calls before opt-in');assert.equal(await p.evaluate(()=>window.permCalls),0);
   if(profile==='iphone-browser'||profile==='old-ipad'){
    assert.match(await p.locator('#journeyAlerts').textContent(),/Home Screen|unavailable/);
    assert.equal(await p.getByRole('button',{name:'Enable journey alerts'}).count(),0);
   }else{
    await p.getByRole('button',{name:'Enable journey alerts'}).click();
    if(profile==='denied'){
     await p.waitForFunction(()=>document.querySelector('#journeyAlerts').textContent.includes('not allowed'));
     assert.equal(received.length,0);
    }else{
     await p.waitForFunction(()=>document.querySelector('#journeyAlerts').textContent.includes('You can lock'));
     assert.equal(received.filter(r=>r.p==='/subscribe').length,1);
     if(profile==='android'&&process.env.TT_ALERT_SCREENSHOT)await p.screenshot({path:process.env.TT_ALERT_SCREENSHOT,fullPage:false});
     const reg=received.find(r=>r.p==='/subscribe').data;assert.equal(reg.legs[0].from,'NWD');assert.equal(reg.legs[0].platform,'2');
     await p.getByRole('button',{name:'Next step',exact:true}).click();
     await p.getByRole('button',{name:'I’ve boarded',exact:true}).click();
     await p.waitForFunction(()=>document.querySelector('.guide-title').textContent.includes('Stay on'));
     await p.waitForTimeout(200);assert.equal(received.find(r=>r.p==='/boarded').data.count,1);
     // Reopening the planner preserves a way to stop the server-side trip.
     await p.reload();await p.getByRole('button',{name:'Stop alerts',exact:true}).click();
     await p.waitForFunction(()=>document.querySelector('#journeyAlerts').textContent.includes('stopped'));
     assert.equal(received.filter(r=>r.p==='/stop').length,1);
     assert.equal(await p.evaluate(()=>localStorage.getItem('tt-journey-alert-v1')),null);
     if(profile==='android'){
      received=[];await p.goto(base+'/trip.html');await p.click('#mixedMode');await p.fill('#busTo','Somewhere');await p.click('#busLocate');await p.click('#find');
      await p.getByRole('button',{name:'Start journey',exact:true}).first().click();
      await p.getByRole('button',{name:'Enable journey alerts'}).click();
      await p.waitForFunction(()=>document.querySelector('#journeyAlerts').textContent.includes('You can lock'));
      const sent=received.find(r=>r.p==='/subscribe').data.legs;
      assert.equal(sent.length,1);assert.equal(sent[0].mode,'bus');assert.equal(sent[0].line,'410');
      assert.ok(!JSON.stringify(sent).match(/Private|51\.395|naptanId|address|location/i));
      await p.getByRole('button',{name:'Stop',exact:true}).click();await p.waitForFunction(()=>document.querySelector('#journeyAlerts').textContent.includes('stopped'));
     }
    }
   }
   assert.deepEqual(errors,[],profile);
   await ctx.close();
  }
  console.log('Journey alert browser checks passed: Android and installed-iPhone opt-in, iPhone Home Screen instructions, old iPad, denial, rail, private mixed journey, boarding, stop and reopen.');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
