// Browser-level location switch and tram fallback. All upstream requests are mocked.
'use strict';
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const pw=require(process.env.PLAYWRIGHT_PATH||'playwright'),root=path.resolve(__dirname,'..');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.ttf':'font/ttf','.png':'image/png','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{
 const f=path.join(root,new URL(req.url,'http://localhost').pathname);
 if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);res.end();return;}
 res.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);
});
const stations=JSON.parse(fs.readFileSync(path.join(root,'stations.json')));
const ecr=stations.find(s=>s.crsCode==='ECR'),nwd=stations.find(s=>s.crsCode==='NWD');
const man=stations.find(s=>s.crsCode==='MAN'),oxf=stations.find(s=>s.crsCode==='OXF'),vic=stations.find(s=>s.crsCode==='VIC');
const parent='940GZZCRECR',platforms=['9400ZZCRECR1','9400ZZCRECR2'].map(id=>({stationNaptan:parent,naptanId:id,commonName:'East Croydon Tram Stop',stopType:'NaptanMetroPlatform',lat:ecr.lat,lon:ecr.long,lines:[{id:'tram'}]}));
const timetable=dest=>({stations:[{id:dest,name:dest}],timetable:{routes:[{stationIntervals:[{id:1,intervals:[{stopId:dest}]}],schedules:[{name:'Daily',knownJourneys:Array.from({length:24},(_,h)=>({hour:String(h),minute:'30',intervalId:1}))}]}]}});
async function run(){
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port,browser=await pw.chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{});
 try{
  const context=await browser.newContext({serviceWorkers:'block',viewport:{width:1024,height:768}});
  const calls=[],errors=[];
  await context.route('**/*',async r=>{
   const u=new URL(r.request().url());if(u.origin===base)return r.continue();
   calls.push(u.pathname);
   let data;
   if(u.pathname.includes('/Line/tram/StopPoints'))data=platforms;
   else if(u.pathname.includes('/Line/Mode/tram/Status'))data=[{id:'tram',lineStatuses:[{statusSeverityDescription:'Good Service'}]}];
   else if(u.pathname.includes('/Line/tram/Timetable/'))data=timetable(u.searchParams.get('direction')==='inbound'?'Wimbledon':'Beckenham Junction');
   else if(u.pathname.includes('/Arrivals'))data=[];
   else if(u.pathname.includes('/Route/Sequence/'))data={stopPointSequences:[]};
   else if(u.pathname.endsWith('/StopPoint')||u.pathname.endsWith('/StopPoint/'))data={stopPoints:u.searchParams.get('modes')==='tube,dlr,river-bus'&&Math.abs(Number(u.searchParams.get('lat'))-vic.lat)<.002?[{naptanId:'940GZZLUVIC',commonName:'Victoria Underground Station',lat:vic.lat,lon:vic.long,modes:['tube']}]:[]};
   else if(u.pathname.includes('/overpass')||u.pathname.includes('/interpreter')){
    const q=u.searchParams.get('data')||'', match=q.match(/around:\d+,([\d.-]+),([\d.-]+)/),lat=match?Number(match[1]):0,lon=match?Number(match[2]):0;
    data={elements:[{id:1,lat,lon,tags:{name:'Rail station',railway:'station',train:'yes'}},{id:2,lat,lon,tags:{name:'Pedestrian subway',railway:'subway_entrance'}}]};
    if(Math.abs(lat-man.lat)<.002)data.elements.push({id:3,lat:man.lat,lon:man.long,tags:{name:'Piccadilly Tram Stop',railway:'tram_stop'}});
   }
   else if(u.pathname.includes('/departures/'))data={type:'ok',generated_at:new Date().toISOString(),live_data:{type:'arriving'},data:[]};
   else return r.abort();
   return r.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*','X-TT-Server-Time':String(Date.now())},body:JSON.stringify(data)});
  });
  const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(base+'/index.html?station=NWD');
  await p.waitForFunction(()=>document.querySelectorAll('#trainQuick [data-station]').length>=2);
  assert.equal(await p.locator('#tramTab').isVisible(),false);
  assert.equal(await p.getByRole('button',{name:'Metro',exact:true}).count(),0);
  await p.goto(base+'/index.html?station=ECR');
  await p.locator('#tramTab').waitFor({state:'visible',timeout:20000});
  await p.locator('#tramTab').click();
  await p.waitForFunction(()=>document.body.textContent.includes('Scheduled trams only'),{},{timeout:20000});
  assert.ok(await p.getByText('Wimbledon',{exact:true}).count()>0);
  assert.ok(await p.getByText('Beckenham Junction',{exact:true}).count()>0);
  assert.ok(calls.some(x=>x.includes('/Timetable/'+parent)));
  assert.equal(calls.some(x=>x.includes('/Timetable/9400ZZCRECR')),false);
  await p.goto(base+'/index.html?station=MAN');
  await p.locator('.autoTab').filter({hasText:/^Trams$/i}).waitFor({state:'visible'});
  assert.equal(await p.locator('#tramTab').isVisible(),false,'Manchester must not use London tram feed');
  await p.goto(base+'/index.html?station=OXF');
  await p.waitForFunction(()=>document.querySelectorAll('#trainQuick [data-station]').length>=2);
  assert.equal(await p.locator('#tramTab').isVisible(),false);
  assert.equal(await p.locator('.autoTab').filter({hasText:/^Trams$|^Metro$/i}).count(),0);
  await p.goto(base+'/index.html?station=VIC');
  await p.locator('.autoTab').filter({hasText:/^Tube$/i}).waitFor({state:'visible'});
  assert.equal(await p.locator('#tramTab').isVisible(),false);
  assert.deepEqual(errors,[]);
  await context.close();
  console.log('Nearby browser checks passed: Norwood Junction, East Croydon, Manchester, Oxford and London Victoria.');
 }finally{await browser.close();server.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
