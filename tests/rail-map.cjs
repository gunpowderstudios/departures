const assert=require('node:assert/strict'),fs=require('node:fs'),m=require('../rail-map.js');
const countries=m.decode(JSON.parse(fs.readFileSync('map-world.json','utf8'))),h=JSON.parse(fs.readFileSync('map-hubs.json','utf8')),gb=countries.find(c=>c.id==='826');
assert.equal(m.countryAt(countries,51.5,-0.12).id,'826');
assert.equal(m.countryAt(countries,55.95,-3.19).id,'826');
assert.equal(m.countryAt(countries,51.8985,-8.4756).id,'372');
assert.equal(m.countryAt(countries,0,-140),undefined);
const codes=new Set(h.stations.map(s=>s.code));
const stations=JSON.parse(fs.readFileSync('stations.json','utf8'));
for(const s of h.stations.concat(h.terminals)){assert.ok(stations.some(p=>p.crsCode===s.code&&p.lat===s.lat&&p.long===s.lon));const [x,y]=m.projectCountry(gb,true).project(s.lon,s.lat);assert.ok(x>=0&&x<=760&&y>=0&&y<=740);}
for(const c of h.corridors)for(const code of c)assert.ok(codes.has(code));
assert.match(m.stationURL(h.stations.find(s=>s.code==='EDB')), /station=EDB/);
const n=[{y:4},{y:4},{y:6}];m.arrangeLabels(n,20,100,22);assert.ok(n[1].labelY-n[0].labelY>=22);
console.log('Railway map checks passed: country lookup, projected locations, station codes, corridors and links.');
const onlyUK=m.decode(JSON.parse(fs.readFileSync('map-uk.json','utf8')));
assert.equal(onlyUK.length,1);assert.equal(onlyUK[0].id,'826');assert.equal(m.countryAt(onlyUK,51.8985,-8.4756),undefined);
for(const ni of h.northernIreland){const [x,y]=m.projectCountry(onlyUK[0],true).project(ni.lon,ni.lat);assert.ok(x>=0&&x<=760&&y>=0&&y<=740);assert.match(m.stationURL(ni),/^\.\/\?mapPlace=NI-/);}

for(const region of ['uk','europe']){const shape=m.regionShape(countries,region),proj=m.projectCountry(shape,true),hubs=region==='uk'?h.stations.concat(h.northernIreland,h.ireland):h.europe;assert.ok(shape.polygons.length>1);for(const hub of hubs){const [x,y]=proj.project(hub.lon,hub.lat);assert.ok(x>=0&&x<=760&&y>=0&&y<=740,hub.name);assert.ok(m.stationURL(hub).startsWith('./?'));}}
assert.match(m.stationURL(h.ireland[0]), /mapPlace=IE-DUBLIN/);
assert.match(m.stationURL(h.europe.find(s=>s.network==='berlin')), /network=berlin&station=900003201/);

require('./map-gestures.cjs');
