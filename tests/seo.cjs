// Static metadata and favicon contract, no search-engine request required.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const base='https://timstimetable.com/';
const pages={'index.html':'','trip.html':'trip.html','about.html':'about.html','map.html':'map.html','make-your-own/index.html':'make-your-own/','led.html':'led.html'};
const sitemap=fs.readFileSync('sitemap.xml','utf8'),robots=fs.readFileSync('robots.txt','utf8');
assert.match(robots,/Sitemap: https:\/\/timstimetable\.com\/sitemap\.xml/);
assert.doesNotMatch(robots,/^Disallow:\s*\/\s*$/mi);
let iconHref;
for(const [file,url] of Object.entries(pages)){
 const html=fs.readFileSync(file,'utf8');
 assert.ok(html.includes('<link rel="canonical" href="'+base+url+'">'),file+' canonical');
 assert.ok(sitemap.includes('<loc>'+base+url+'</loc>'),file+' sitemap');
 const icons=html.match(/<link rel="icon"[^>]*>/g)||[];
 assert.equal(icons.length,1,file+' one favicon preference');
 assert.match(icons[0],/sizes="96x96" href="favicon\.png(?:\?v=\d+)?"/);
 const href=icons[0].match(/href="([^"]+)"/)[1];
 if(iconHref)assert.equal(href,iconHref,file+' uses the same favicon URL');else iconHref=href;
 assert.match(html,/<meta name="description" content="[^"]+"/);
 assert.match(html,/<title>[^<]+<\/title>/);
 for(const m of html.matchAll(/<script type="application\/ld\+json">([^<]+)<\/script>/g))JSON.parse(m[1]);
}
const icon=fs.readFileSync('favicon.png');
assert.equal(icon.readUInt32BE(16),96);assert.equal(icon.readUInt32BE(20),96);
const h=fs.readFileSync('index.html','utf8'),graph=JSON.parse(h.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1])['@graph'];
assert.ok(graph.some(x=>x['@type']==='WebSite'&&x.url===base&&x.name==='Tim’s Timetable'));
assert.ok(graph.some(x=>x['@type']==='WebApplication'&&x.isAccessibleForFree));
assert.match(h,/<section data-nosnippet id="displayMenu"/);
assert.match(h,/<link rel="manifest" href="manifest.webmanifest">/);
assert.match(h,/<link rel="apple-touch-icon" sizes="180x180" href="apple-touch-icon\.png(?:\?v=\d+)?">/);
assert.ok(JSON.parse(fs.readFileSync('manifest.webmanifest')).icons.some(i=>i.src==='trainspotting.png'));
console.log('SEO checks passed: canonical URLs, sitemap, favicon sizes and consistency, structured site identity, snippet controls and existing install icons.');
