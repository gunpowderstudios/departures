// End-to-end planner checks with deterministic responses (optional replay of a
// real Trainiac / TfL response). No external services are called by this test.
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
const dt=m=>new Date(Date.now()+m*60000).toISOString();
const time=m=>({scheduled:dt(m),estimate:{type:'forecast',at:dt(m+3)}});
const point=(crs,name)=>({type:'station',crs,name});
const a=point('NWD','Norwood Junction'),b=point('CRW','Crawley'),c=point('ECR','East Croydon');
const leg=(from,to,start,end)=>({from,to,departs:time(start),arrives:time(end)});
const sample={type:'ok',generated_at:new Date().toISOString(),live_data:{type:'arriving'},data:[
 {type:'direct',duration_minutes:48,leg:leg(a,b,10,58),departs:time(10),arrives:time(58)},
 {type:'connecting',duration_minutes:48,legs:[leg(a,c,15,20),leg(c,b,30,63)],departs:time(15),arrives:time(63)}
]};
sample.data[0].leg.departure_platform={type:'known',number:'2',source:'forecast'};
const replay=process.argv[2]?JSON.parse(fs.readFileSync(process.argv[2],'utf8')):null;
const tfl=process.argv[3]?JSON.parse(fs.readFileSync(process.argv[3],'utf8')):null;
const homeRailReplay=process.argv[4]?JSON.parse(fs.readFileSync(process.argv[4],'utf8')):null;
const assertText=async(p,selector,pattern)=>assert.match(await p.locator(selector).textContent(),pattern);
async function run(){
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port, browser=await pw.chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{});
 try{
  // First visit: no background request; direct user gesture triggers GPS.
  // Replay permission denial across desktop/mobile identities, including
  // iPadOS Safari in desktop-site mode, where the UA looks like a Mac.
  const devices=[
   ['iPad Safari','Mozilla/5.0 (iPad; CPU OS 15_8 like Mac OS X) AppleWebKit/605.1.15 Version/15.6 Mobile Safari/604.1','iPad',5,/Safari Websites/],
   ['iPad desktop mode','Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15','MacIntel',5,/Safari Websites/],
   ['iPhone Chrome','Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) CriOS/120.0 Mobile Safari/604.1','iPhone',5,/allow your browser while using the app/],
   ['Android','Mozilla/5.0 (Linux; Android 14) Chrome/120.0 Mobile Safari/537.36','Linux armv8l',5,/Android Settings/],
   ['Mac Safari','Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) Version/17.0 Safari/605.1.15','MacIntel',0,/Safari > Settings/],
   ['Windows Chrome','Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0 Safari/537.36','Win32',0,/Windows Settings/],
   ['Other desktop','Mozilla/5.0 (X11; Linux x86_64) Firefox/120.0','Linux x86_64',0,/site information or permissions menu/]
  ];
  for(const [device,ua,platform,touch,pattern] of devices){
   const locCtx=await browser.newContext({userAgent:ua,viewport:{width:touch?390:1024,height:844},serviceWorkers:'block'});
   await locCtx.addInitScript(({platform,touch})=>{
    Object.defineProperty(navigator,'platform',{value:platform});Object.defineProperty(navigator,'maxTouchPoints',{value:touch});
    window.__gpsCalls=0;window.__gpsAllow=false;
    Object.defineProperty(navigator,'geolocation',{value:{getCurrentPosition(ok,fail){window.__gpsCalls++;setTimeout(()=>window.__gpsAllow?ok({coords:{latitude:51.75355,longitude:-1.27004,accuracy:20}}):fail({code:1}),0);}}});
   },{platform,touch});
   await locCtx.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
   const lp=await locCtx.newPage(),locErrors=[];lp.on('pageerror',e=>locErrors.push(e.message));
   await lp.goto(base+'/index.html');
   await lp.locator('#locationOverlay.welcome.open').waitFor();
   assert.equal(await lp.evaluate(()=>window.__gpsCalls),0,device+' must wait for consent tap');
   const follow=lp.locator('#followLocation');
   assert.ok((await follow.evaluate(e=>getComputedStyle(e).boxShadow)).includes('12px'),device+' should glow');
   await follow.click();
   await lp.locator('#geoHelp').waitFor();
   assert.match(await lp.locator('#travelState').textContent(),/Location access is blocked/);
   assert.match(await lp.locator('#geoHelp').textContent(),pattern,device);
   assert.match(await lp.locator('#geoHelp').textContent(),/postcode, town or station/);
   assert.equal(await lp.evaluate(()=>window.__gpsCalls),1);
   assert.equal(await follow.getAttribute('aria-busy'),null);
   assert.ok(await lp.locator('#postcode').isVisible());
   assert.equal(await lp.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   if(device==='iPad desktop mode'){
    await lp.evaluate(()=>window.__gpsAllow=true);
    await follow.click();
    await lp.locator('#locationOverlay').waitFor({state:'hidden'});
    assert.equal(await lp.locator('#geoHelp').isVisible(),false);
    assert.equal(await lp.evaluate(()=>window.__gpsCalls),2);
   }
   assert.deepEqual(locErrors,[],device);
   await locCtx.close();
  }
  // Browsers without the geolocation API still have a manual search path.
  // The first-time home form keeps detailed privacy information collapsed.
  const limited=await browser.newContext({viewport:{width:360,height:844},serviceWorkers:'block'});
  await limited.addInitScript(()=>Object.defineProperty(navigator,'geolocation',{value:undefined}));
  await limited.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
  const limitedPage=await limited.newPage();
  await limitedPage.goto(base+'/index.html');await limitedPage.locator('#followLocation').click();
  await limitedPage.locator('#geoHelp').waitFor();await assertText(limitedPage,'#travelState',/not available/);
  await assertText(limitedPage,'#geoHelp',/current browser/);
  assert.ok(await limitedPage.locator('#postcode').isVisible());
  await limitedPage.goto(base+'/trip.html?home=1');
  await limitedPage.locator('#homeForm').waitFor();
  assert.equal(await limitedPage.locator('#homeStatus').isVisible(),false);
  const privacy=limitedPage.locator('#homeForm details');
  assert.equal(await privacy.getAttribute('open'),null);
  await privacy.locator('summary').click();assert.ok(await privacy.locator('p').isVisible());
  assert.match(await privacy.textContent(),/Postcodes.io/);
  await limited.close();
  const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
  await ctx.addInitScript(()=>{
   window.__copied='';window.__nativeShares=0;window.__rejectClipboard=false;
   Object.defineProperty(navigator,'clipboard',{value:{writeText(s){if(window.__rejectClipboard)return Promise.reject(new Error('denied'));window.__copied=s;return Promise.resolve();}}});
   Object.defineProperty(navigator,'share',{value:()=>{window.__nativeShares++;return Promise.resolve();}});
  });
  let mode='online',response=sample;
  await ctx.route('**/*',async route=>{
   const u=route.request().url();if(u.startsWith(base+'/'))return route.continue();
   if(u.includes('/v1/journey/')){if(mode==='offline')return route.abort();if(mode==='upstreamDown')return route.fulfill({status:503,json:{error:'temporarily unavailable'},headers:{'Access-Control-Allow-Origin':'*'}});return route.fulfill({json:response,headers:{'Access-Control-Allow-Origin':'*'}});}
   if(tfl&&u.includes('/Journey/JourneyResults/'))return route.fulfill({json:tfl,headers:{'Access-Control-Allow-Origin':'*'}});
   return route.abort();
  });
  const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  async function rail(){
   await p.goto(base+'/trip.html?mode=rail&from=NWD&to=CRW');
   await p.locator('#find').click();
   await p.locator('article.journey .map-btn').first().waitFor();
  }
  await rail();await assertText(p,'#status',/Live estimates where available/);
  await p.getByRole('button',{name:'Copy trip',exact:true}).click();
  await p.waitForFunction(()=>window.__copied.includes('mode=rail'));
  const copied=await p.evaluate(()=>window.__copied);
  assert.match(copied,/Norwood Junction → Crawley/);assert.match(copied,/from=NWD&to=CRW&date=/);assert.match(copied,/&time=/);
  assert.equal(await p.evaluate(()=>window.__nativeShares),0);
  await p.evaluate(()=>{window.__rejectClipboard=true;document.execCommand=()=>false;});
  await p.getByRole('button',{name:'Copy trip',exact:true}).click();
  await p.locator('.trip-copy-fallback').waitFor();assert.equal(await p.locator('.trip-copy-fallback').inputValue(),copied);
  await p.evaluate(()=>window.__rejectClipboard=false);
  const link=copied.split('\n').pop();await p.goto(link);
  await p.locator('article.journey').first().waitFor();assert.equal(await p.locator('#time').inputValue(),new URL(link).searchParams.get('time'));
  await rail();
  const timeInput=p.locator('#time');
  for(const [raw,expected] of [['12','12:00'],['9','09:00'],['930','09:30'],['1230','12:30'],['7:05','07:05'],['00','00:00'],['','']]){
   await timeInput.fill(raw);await timeInput.press('Tab');assert.equal(await timeInput.inputValue(),expected,raw);
  }
  await timeInput.fill('2460');await p.locator('#find').click();await assertText(p,'#status',/Enter a valid 24-hour time/);assert.equal(await timeInput.getAttribute('aria-invalid'),'true');
  await timeInput.fill('12');
  const timeRequest=p.waitForRequest(r=>r.url().includes('/v1/journey/')&&new URL(r.url()).searchParams.get('from_time')==='12:00');
  await timeInput.press('Enter');await timeRequest;assert.equal(await timeInput.inputValue(),'12:00');
  await p.locator('article.journey').first().waitFor();
  await rail();await assertText(p,'#status',/Live estimates where available/);
  assert.deepEqual(await p.locator('article.journey').first().locator('.platform-value').allTextContents(),['2','TBC']);
  assert.equal(await p.locator('article.journey').first().locator('.platform-head').textContent(),'Platform');
  assert.equal(await p.locator('article.journey .map-btn').count(),2);
  assert.equal(await p.locator('article.journey.has-plot').count(),2);
  const direct=p.locator('article.journey .plotter').first(), connecting=p.locator('article.journey .plotter').nth(1);
  assert.equal(await direct.locator('circle').count(),2);
  assert.equal(await connecting.locator('circle').count(),3,'each rail change must be shown');
  assert.equal(await connecting.getAttribute('aria-expanded'),'false');
  await connecting.click();
  assert.equal(await connecting.getAttribute('aria-expanded'),'true');
  await assertText(p,'article.journey:nth-of-type(2) .plotter',/EAST CROYDON/);
  await connecting.click();
  await p.setViewportSize({width:1024,height:768});
  await p.waitForFunction(()=>document.querySelector('.plotter').getAttribute('role')==='img');
  assert.match(await connecting.getAttribute('aria-label'),/East Croydon/);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await p.setViewportSize({width:390,height:844});
  for(let i=0;i<2;i++){
   await p.locator('article.journey .map-btn').nth(i).click();
   await p.locator('#mapOverlay svg').waitFor();
   await assertText(p,'#mapOverlay',/schematic/i);
   await p.locator('#mapOverlay .map-close').click();
   assert.equal(await p.locator('#mapOverlay').count(),0);
  }
  mode='offline';await rail();await assertText(p,'#status',/Offline.*saved at/);
  assert.match(await p.locator('article.journey .leg p').first().innerText(),/scheduled/);
  assert.ok(!(await p.locator('article.journey .leg').first().innerText()).includes('expected'),'offline must not show forecast as current');
  mode='upstreamDown';await rail();await assertText(p,'#status',/Offline.*saved at/);
  mode='online';await rail();await assertText(p,'#status',/Live estimates where available/);
  if(replay){mode='online';response=replay;await rail();await p.locator('article.journey .map-btn').first().click();await p.locator('#mapOverlay svg').waitFor();await assertText(p,'#mapOverlay',/schematic/i);await p.locator('#mapOverlay .map-close').click();}
  // A transfer between different stations is not a single shared stop.
  const x=point('EUS','London Euston'),y=point('STP','London St Pancras');
  mode='online';response={...sample,data:[{type:'connecting',duration_minutes:80,legs:[leg(a,x,10,30),leg(y,b,50,90)],departs:time(10),arrives:time(90)}]};
  await rail();
  const transfer=p.locator('article.journey .plotter').first();
  assert.equal(await transfer.locator('circle').count(),4);
  await transfer.click();
  assert.match(await transfer.textContent(),/TRANSFER/);
  assert.match(await transfer.textContent(),/LONDON EUSTON/);
  assert.match(await transfer.textContent(),/LONDON ST PAN/);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  if(tfl){
   await p.goto(base+'/trip.html');await p.click('#mixedMode');await p.fill('#busFrom','51.501,-0.125');await p.fill('#busTo','51.515,-0.141');await p.click('#find');
   await p.locator('article.journey').first().waitFor();await assertText(p,'#status',/found by TfL/);
  }
  // Get me home: GPS is freshly requested from any mode, including World.
  // A complete TfL route takes priority; if unavailable, show real rail options
  // without pretending that the first and last miles have been planned.
  const homeCtx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',geolocation:{latitude:51.75355,longitude:-1.27004,accuracy:20},permissions:['geolocation']});
  await homeCtx.addInitScript(()=>{if(!localStorage.getItem('trainspot-home-v1'))localStorage.setItem('trainspot-home-v1',JSON.stringify({postcode:'',label:'Norwood Junction',ll:'51.39697,-0.07520',code:'NWD',name:'Norwood Junction'}));});
  const ox=point('OXF','Oxford'),rd=point('RDG','Reading');
  const railHome={...sample,generated_at:new Date().toISOString(),data:[{type:'connecting',duration_minutes:100,legs:[leg(ox,rd,35,65),leg(rd,a,80,135)],departs:time(35),arrives:time(135)}]};
  const fullHome={journeys:[{startDateTime:dt(20),arrivalDateTime:dt(140),duration:120,legs:[{mode:{id:'walking'},duration:5,departureTime:dt(20),arrivalTime:dt(25),departurePoint:{commonName:'Oxford start',lat:51.75355,lon:-1.27004},arrivalPoint:{commonName:'Oxford Rail Station',lat:51.75355,lon:-1.27004}},{mode:{id:'national-rail'},duration:115,departureTime:dt(25),arrivalTime:dt(140),departurePoint:{commonName:'Oxford Rail Station',lat:51.75355,lon:-1.27004},arrivalPoint:{commonName:'Norwood Junction',lat:51.39697,lon:-0.07520}}]}]};
  let outcome='full',calls=[];
  await homeCtx.route('**/*',async route=>{
   const u=route.request().url();if(u.startsWith(base+'/'))return route.continue();
   if(u.includes('/Journey/JourneyResults/')){calls.push(decodeURIComponent(u));return route.fulfill({status:outcome==='rail404'?404:200,json:outcome==='full'?fullHome:outcome==='fullReplay'?tfl:{journeys:[]},headers:{'Access-Control-Allow-Origin':'*'}});}
   if(u.includes('/v1/journey/')){calls.push(decodeURIComponent(u));return route.fulfill({json:(outcome==='rail'||outcome==='rail404')?railHome:outcome==='railReplay'?homeRailReplay:{type:'ok',data:[]},headers:{'Access-Control-Allow-Origin':'*'}});}
   return route.abort();
  });
  const hp=await homeCtx.newPage();hp.on('pageerror',e=>errors.push(e.message));
  // Search-page shortcut is a separate navigation, not a destination form
  // submission; the planner requests GPS and routes to the saved home.
  await homeCtx.addInitScript(()=>localStorage.setItem('trainspot-v11',JSON.stringify({station:'NWD',locationConfigured:true,returningUser:true})));
  await hp.goto(base+'/index.html');
  await hp.locator('#searchBtn').click();
  await hp.locator('#searchOverlay.open').waitFor();
  const searchHome=hp.locator('#searchHome');
  assert.equal(await hp.locator('#searchDest').inputValue(),'');
  assert.equal(await searchHome.getAttribute('href'),'trip.html?home=1');
  assert.ok(await searchHome.isVisible());
  await searchHome.click();
  await hp.locator('#takeHome').click();
  // The new page may not have built its status line yet.
  await hp.waitForFunction(()=>document.getElementById('status')&&document.getElementById('status').textContent.includes('found by TfL'));
  assert.equal(new URL(hp.url()).search,'?home=1');
  assert.equal(await hp.locator('#busFrom').inputValue(),'Current location');
  assert.equal(await hp.locator('#busTo').inputValue(),'Norwood Junction');
  calls=[];

  async function goHome(want){await hp.goto(base+'/trip.html?mode=world&home=1');await hp.locator('#takeHome').click();await hp.waitForFunction(re=>new RegExp(re).test(document.getElementById('status').textContent),want);}
  await goHome('found by TfL');assert.equal(calls.filter(u=>u.includes('/v1/journey/')).length,0);
  assert.ok(calls.some(u=>u.includes('51.75355,-1.27004/to/51.39697,-0.07520')));
  assert.match(await hp.locator('article.journey').first().innerText(),/Oxford Rail Station/);
  assert.equal(await hp.evaluate(()=>JSON.stringify(localStorage.getItem('tt-plan-offline-v1')||'').includes('51.75355')),false,'GPS home requests must not be saved to offline storage');
  outcome='rail';calls=[];await goHome('National Rail options');assert.ok(calls.some(u=>u.includes('/v1/journey/OXF/NWD')));
  await assertText(hp,'#status',/Station-to-station only/);
  assert.equal(await hp.getByRole('link',{name:'Directions to Oxford',exact:true}).count(),1);
  assert.equal(await hp.getByRole('link',{name:'Directions from Norwood Junction to home',exact:true}).count(),1);
  assert.equal(await hp.locator('article.journey .map-btn').count(),1);
  const homePlot=hp.locator('article.journey .plotter').first();
  assert.equal(await homePlot.locator('circle').count(),3);
  await homePlot.click();
  assert.match(await homePlot.textContent(),/READING/);
  assert.match(await homePlot.textContent(),/NORWOOD JUNCTI/);
  await hp.setViewportSize({width:1024,height:768});
  await hp.waitForFunction(()=>document.querySelector('.plotter').getAttribute('role')==='img');
  assert.match(await homePlot.getAttribute('aria-label'),/Oxford, then Reading, then Norwood Junction/);
  assert.equal(await hp.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await hp.setViewportSize({width:390,height:844});
  if(tfl&&homeRailReplay){
   outcome='fullReplay';calls=[];await goHome('found by TfL');assert.ok(await hp.locator('article.journey').count()>0);
   outcome='railReplay';calls=[];await goHome('National Rail options');assert.ok(await hp.locator('article.journey').count()>0);
  }
  outcome='empty';calls=[];await goHome('No confirmed complete route');assert.equal(await hp.locator('article.journey').count(),0);
  assert.equal(await hp.getByRole('link',{name:'Open full journey in Maps'}).count(),1);
  // Exact live-page URL and saved postcode, with GPS granted: Find journeys
  // must use the same fallback as the automatic home shortcut.
  await hp.evaluate(()=>localStorage.setItem('trainspot-home-v1',JSON.stringify({postcode:'SE19 2DS',code:'NWD',name:'Norwood Junction'})));
  outcome='rail404';calls=[];await hp.goto(base+'/trip.html?from=NWD&origin=Norwood%20Junction&home=1');await hp.locator('#takeHome').click();
  await hp.waitForFunction(()=>document.getElementById('status').textContent.includes('National Rail options'));
  assert.equal(await hp.locator('#busFrom').inputValue(),'Current location');
  assert.ok(calls.some(u=>u.includes('/to/SE19 2DS?')));
  await hp.click('#hsMore');
  calls=[];await hp.click('#find');
  await hp.waitForFunction(()=>document.getElementById('status').textContent.includes('National Rail options'));
  assert.ok(calls.some(u=>u.includes('/to/SE19 2DS?')));
  await hp.evaluate(()=>localStorage.setItem('trainspot-home-v1',JSON.stringify({postcode:'',label:'Norwood Junction',ll:'51.39697,-0.07520',code:'NWD',name:'Norwood Junction'})));
  await homeCtx.setGeolocation({latitude:48.8566,longitude:2.3522,accuracy:20});calls=[];await goHome('outside the supported');
  assert.equal(calls.length,0,'no UK journey calls for Paris');
  assert.match(decodeURIComponent(await hp.getByRole('link',{name:'Open full journey in Maps'}).getAttribute('href')),/48.85660,2.35220.*51.39697,-0.07520/);
  await homeCtx.clearPermissions();await homeCtx.setGeolocation(null);
  await hp.addInitScript(()=>Object.defineProperty(navigator,'geolocation',{value:{getCurrentPosition:(_ok,err)=>err({code:1})}}));
  await goHome('Location unavailable');assert.equal(await hp.locator('#busTo').inputValue(),'Norwood Junction');assert.equal(await hp.locator('#busFrom').inputValue(),'Current location');
  // Reproduce the actual shortcut link and saved postcode, then press Find
  // journeys after TfL fails. Use Oxford typed manually while GPS is denied.
  await hp.evaluate(()=>localStorage.setItem('trainspot-home-v1',JSON.stringify({postcode:'SE19 2DS',code:'NWD',name:'Norwood Junction'})));
  outcome='rail404';calls=[];await hp.goto(base+'/trip.html?from=NWD&origin=Norwood%20Junction&home=1');await hp.locator('#takeHome').click();
  await hp.waitForFunction(()=>document.getElementById('status').textContent.includes('Location unavailable'));
  await hp.click('#hsMore');await hp.fill('#busFrom','Oxford');await hp.fill('#busTo','se192ds');await hp.click('#find');
  await hp.waitForFunction(()=>document.getElementById('status').textContent.includes('National Rail options'));
  assert.ok(calls.some(u=>u.includes('/to/SE19 2DS?')));assert.ok(calls.some(u=>u.includes('/v1/journey/OXF/NWD')));
  assert.equal(await hp.locator('#busFrom').inputValue(),'Oxford');
  calls=[];await hp.click('#find');
  await hp.waitForFunction(()=>document.getElementById('status').textContent.includes('National Rail options'));
  assert.ok((await hp.locator('article.journey').count())>0);
  await homeCtx.close();
  assert.deepEqual(errors,[]);await ctx.close();
  console.log('Planner browser checks passed: direct and connecting maps and plotters, cross-station transfers, offline saved labels, Get me home regional fallback'+(replay?', real Trainiac replay':'')+(tfl?', real TfL replay':'')+'.');
 }finally{await browser.close();server.close();}
}
run().catch(e=>{console.error(e);server.close();process.exitCode=1;});
