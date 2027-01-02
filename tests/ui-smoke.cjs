// Browser smoke test for the pages and their shared UI rules (see CLAUDE.md).
// Run with: node tests/ui-smoke.cjs
// Needs Playwright and Chrome (not a repo dependency): npm i -g playwright, or set PLAYWRIGHT_PATH to a playwright folder.
// THEME=flip checks the Train Flip theme (default: dots, Dot Matrix). WIDTHS=360,390 checks only those widths, so runs can be split up.
// It serves the repo itself on a free port, so no other server is needed.
'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
if(Number(process.versions.node.split('.')[0])<20){console.error('Needs Node 20 or later (this is '+process.version+').');process.exit(2);}
// Find Playwright: PLAYWRIGHT_PATH, a local install, or a global one (npm i -g playwright).
function findPlaywright(){
  const tries=[process.env.PLAYWRIGHT_PATH,'playwright'];
  const sh=c=>{try{return require('node:child_process').execSync(c,{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();}catch(e){return '';}};
  const root=sh('npm root -g');if(root)tries.push(path.join(root,'playwright'));
  // The playwright command points into its package folder, wherever npm put it (asdf, Homebrew, nvm…).
  const cli=sh('command -v playwright');if(cli){try{tries.push(path.dirname(fs.realpathSync(cli)));}catch(e){}}
  tries.push('/opt/homebrew/lib/node_modules/playwright','/usr/local/lib/node_modules/playwright');
  for(const t of tries.filter(Boolean)){try{return require(t);}catch(e){}}
  return null;
}
const pw=findPlaywright();
if(!pw){console.error('Playwright not found. Install it with: npm i -g playwright (or set PLAYWRIGHT_PATH to its folder).');process.exit(2);}
const root=path.resolve(__dirname,'..');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.ttf':'font/ttf','.png':'image/png','.ico':'image/x-icon','.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.mp3':'audio/mpeg','.wav':'audio/wav'};
const server=http.createServer((req,res)=>{
  let p=decodeURIComponent(req.url.split('?')[0]);if(p.endsWith('/'))p+='index.html';
  const f=path.join(root,p);
  if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);res.end();return;}
  res.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);
});
const THEME=process.env.THEME||'dots',ALLOWED={dots:['doto-400.ttf','doto-400-mixed.ttf','roboto-condensed-500.ttf'],flip:['doto-400.ttf','doto-400-mixed.ttf','roboto-condensed-500.ttf','roboto-condensed-300.ttf','jost-460.ttf']}[THEME],FONT={dots:'doto-400.ttf',flip:'roboto-condensed-500.ttf'}[THEME];
if(!ALLOWED){console.error('Unknown THEME "'+THEME+'". Use dots or flip.');process.exit(2);}
const WIDTHS=(process.env.WIDTHS||'360,390,600,700,701,1000,1280').split(',').map(Number);
const failures=[];const fail=(where,msg)=>failures.push(where+': '+msg);
const PAGES=['','trip.html','trip.html?home=1','map.html','about.html','make-your-own/','led.html'];
const HEADER=['thermosBtn','mapBtn','locationBtn','liveBtn','headerSound','shareBtn','settingsBtn'];

// Live board phone menu (≤700.98px): Where to?, Plan, Location and menu stay visible. Other buttons open and close with the menu.
// From 701px the menu button is hidden and every button shows.
const MENU_HIDES=HEADER.filter(id=>id!=='locationBtn');
async function checkMenu(p,where,width){
  const state=()=>p.evaluate(ids=>{
    const shown=id=>{const e=document.getElementById(id);return !!(e&&e.getClientRects().length&&e.getBoundingClientRect().width);};
    const t=document.getElementById('menuToggle');
    const h=document.querySelector('header');
    const positions=['searchBtn','locationBtn','menuToggle'].map(id=>{const e=document.getElementById(id),r=e.getBoundingClientRect();return {x:r.x,right:r.right,y:r.y,h:r.height};});
    return{toggle:shown('menuToggle'),toggleH:t?Math.round(t.getBoundingClientRect().height):0,gap:t&&h?Math.round(h.getBoundingClientRect().right-t.getBoundingClientRect().right):0,expanded:t&&t.getAttribute('aria-expanded'),
      positions,location:shown('locationBtn'),search:shown('searchBtn'),shownIds:ids.filter(shown),sideways:document.documentElement.scrollWidth>innerWidth};
  },MENU_HIDES);
  const s=await state();
  if(width>700){
    if(!s.toggle){fail(where,'menu button is missing on the wide live board');return;}
    if(s.toggleH!==44)fail(where,'menu button is '+s.toggleH+'px tall, expected 44');
    if(s.shownIds.length)fail(where,'buttons that belong in the menu show while it is closed: '+s.shownIds.join(', '));
    await p.click('#menuToggle');await p.waitForTimeout(200);
    const w=await state();const miss=MENU_HIDES.filter(id=>w.shownIds.indexOf(id)<0);
    if(miss.length)fail(where,'opening the menu does not show: '+miss.join(', '));
    await p.click('#menuToggle');return;
  }
  if(!s.toggle){fail(where,'menu button is missing on the phone live board');return;}
  if(s.toggleH!==44)fail(where,'menu button is '+s.toggleH+'px tall, expected 44');
  if(Math.abs(s.gap)>1)fail(where,'menu button ends '+s.gap+'px from the right edge of the buttons below it');
  if(!s.location)fail(where,'Location button is hidden on the phone live board');
  if(!s.search)fail(where,'Where to? is hidden on the phone live board');
  if(s.positions.some((r,i)=>r.h!==44||Math.abs(r.y-s.positions[0].y)>1||(i>0&&r.x<s.positions[i-1].right)))fail(where,'phone top-row controls overlap, differ in height, or are not aligned');
  if(s.expanded!=='false')fail(where,'menu button starts with aria-expanded="'+s.expanded+'", expected "false"');
  if(s.shownIds.length)fail(where,'buttons that belong in the menu show while it is closed: '+s.shownIds.join(', '));
  await p.click('#menuToggle');await p.waitForTimeout(200);
  const o=await state();
  if(o.expanded!=='true')fail(where,'menu button does not set aria-expanded="true" when opened');
  const missing=MENU_HIDES.filter(id=>o.shownIds.indexOf(id)<0);
  if(missing.length)fail(where,'opening the menu does not show: '+missing.join(', '));
  if(!o.location||!o.toggle)fail(where,'Location or the menu button disappears when the menu opens');
  if(o.sideways)fail(where,'scrolls sideways with the menu open');
  await p.click('#menuToggle');await p.waitForTimeout(200);
  const c=await state();
  if(c.expanded!=='false'||c.shownIds.length)fail(where,'menu does not close again when the menu button is pressed');
}

server.listen(0,'127.0.0.1',async()=>{
  const base='http://127.0.0.1:'+server.address().port+'/';
  let browser;
  if(process.env.CHROME_PATH)browser=await pw.chromium.launch({executablePath:process.env.CHROME_PATH});
  else try{browser=await pw.chromium.launch({channel:'chrome'});}catch(e){browser=await pw.chromium.launch();}
  try{
    for(const width of WIDTHS){
      for(const page of PAGES){
        const where=(page||'index.html')+' @'+width;
        const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});
        await ctx.addInitScript(()=>localStorage.setItem('trainspot-v11',JSON.stringify({station:'NWD',locationConfigured:true,returningUser:true})));
        await ctx.addInitScript(t=>localStorage.setItem('tt-theme',t),THEME);
        const p=await ctx.newPage();const errors=[],fonts=new Set();
        p.on('pageerror',e=>errors.push(e.message));
        p.on('response',r=>{if(/\.ttf(\?|$)/.test(r.url()))fonts.add(r.url().split('/').pop().split('?')[0]+(r.ok()?'':' ('+r.status()+')'));});
        await p.goto(base+page,{waitUntil:'load'});await p.waitForTimeout(2000);
        await p.evaluate(()=>document.querySelectorAll('.overlay.open').forEach(o=>o.className='overlay'));
        // Live data can fail offline; only report script errors that are not network related.
        errors.filter(m=>!/fetch|network|Failed to load|NetworkError/i.test(m)).forEach(m=>fail(where,'script error: '+m));
        if(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth))fail(where,'scrolls sideways');
        for(const f of fonts)if(ALLOWED.indexOf(f)<0)fail(where,'loads font '+f+' (only '+ALLOWED.join(', ')+' should be used in the '+THEME+' theme)');
        if(!fonts.has(FONT))fail(where,'does not load '+FONT);
        const r=await p.evaluate(({HEADER})=>{
          const out={};
          if(document.getElementById('settingsBtn')){
            const tops=HEADER.map(id=>{const e=document.getElementById(id);if(!e)return null;const b=e.getBoundingClientRect();return b.width?Math.round(b.top+b.height/2):null;}).filter(v=>v!==null);
            out.headerRow=Math.max(...tops)-Math.min(...tops)<=4;
          }
          const back=document.querySelector('header a.back');
          if(back){const a=back.getBoundingClientRect(),br=document.querySelector('header .brand').getBoundingClientRect();out.backBeside=a.top<br.bottom;out.backH=Math.round(a.height);}
          out.badButtons=[...document.querySelectorAll('body.sub-page button:not([class^="k-"]):not([role=option]),body.sub-page a.button,header a.back')]
            .filter(e=>e.getClientRects().length&&!e.closest('.overlay'))
            .map(e=>[e.id||e.textContent.trim().slice(0,20),Math.round(e.getBoundingClientRect().height)])
            .filter(([,h])=>h!==44&&h!==30);
          out.badBoxes=[...document.querySelectorAll('input,select,.top-tabs button')]
            .filter(e=>e.getClientRects().length&&!/^(checkbox|radio|range)$/.test(e.type))
            .map(e=>[e.id||e.name||e.tagName,Math.round(e.getBoundingClientRect().height)]).filter(([,h])=>h!==44);
          const h1=document.querySelector('h1:not(#stationName)');if(h1)out.h1=getComputedStyle(h1).fontSize;
          return out;
        },{HEADER});
        if(width>=701&&r.headerRow===false)fail(where,'live board header buttons are not on one row');
        if(r.backBeside===false)fail(where,'Departures button is not beside the title');
        if(r.backH&&r.backH!==44)fail(where,'Departures button is '+r.backH+'px tall, expected 44');
        r.badBoxes.forEach(([n,h])=>fail(where,'"'+n+'" is '+h+'px tall, expected 44 like the buttons'));
        r.badButtons.forEach(([n,h])=>fail(where,'button "'+n+'" is '+h+'px tall, expected 44 (default) or 30 (small)'));
        if(r.h1&&r.h1!=='30px')fail(where,'page title is '+r.h1+', expected 30px');
        if(page===''){
          await checkMenu(p,where,width);
          await p.click('#searchBtn');
          const home=await p.evaluate(()=>{
            const e=document.getElementById('searchHome'),dialog=document.querySelector('#searchOverlay .settings'),r=e.getBoundingClientRect(),d=dialog.getBoundingClientRect();
            return {visible:r.width>0&&r.height>=44,inside:r.left>=d.left&&r.right<=d.right,independent:!e.closest('form'),href:e.getAttribute('href')};
          });
          if(!home.visible||!home.inside||!home.independent||home.href!=='trip.html?home=1')fail(where,'Get me home search shortcut missing, clipped, too small or incorrect');
          await p.click('#searchClose');
        }
        await ctx.close();
      }
    }
  }finally{await browser.close();server.close();}
  if(failures.length){console.error(failures.length+' UI check(s) failed:\n- '+failures.join('\n- '));process.exit(1);}
  console.log('UI smoke checks passed: '+PAGES.length+' pages at '+WIDTHS.length+' widths in the '+THEME+' theme, no script errors, no sideways scroll, only the fonts the theme uses, desktop header on one row, phone top controls aligned, phone menu opens and closes, button sizes, title size.');
});
