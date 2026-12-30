// Every page, and every CSS and JS file it links, must be in sw.js's STATIC list under the same ?v= number.
// If the numbers differ, that file is missing when there's no connection and the page breaks.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const list=read('sw.js').match(/var STATIC=\[([\s\S]*?)\];/);
if(!list){console.error('Could not find the STATIC list in sw.js');process.exit(1);}
const saved=Array.from(list[1].matchAll(/'\.\/([^']*)'/g),m=>m[1]),failures=[];
const pages=fs.readdirSync(root).filter(f=>f.endsWith('.html')).concat('make-your-own/index.html');
let links=0;
for(const page of pages){
  if(!saved.includes(page.replace(/^make-your-own\/index\.html$/,'make-your-own/')))failures.push(page+' is not in the STATIC list');
  for(const m of read(page).matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)=["'](?:\.\.?\/)?([\w-]+\.(?:js|css)(?:\?[^"']*)?)["']/g)){
    links++;
    if(saved.includes(m[1]))continue;
    const name=m[1].split('?')[0],other=saved.find(f=>f.split('?')[0]===name);
    failures.push(page+' asks for '+m[1]+', but sw.js saves '+(other||'no copy of it'));
  }
}
for(const f of saved)if(!f.endsWith('/')&&!fs.existsSync(path.join(root,f.split('?')[0])))failures.push('sw.js lists '+f+', which does not exist');
if(!links)failures.push('found no CSS or JS links, so this check is not working');
if(failures.length){console.error(failures.length+' offline file problem(s):\n- '+failures.join('\n- '));process.exit(1);}
console.log('Offline file checks passed: '+pages.length+' pages, '+links+' links match sw.js.');
