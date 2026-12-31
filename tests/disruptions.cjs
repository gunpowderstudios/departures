// Check which line statuses the disruption notice matches to the trains on the board.
const assert=require('node:assert/strict'),fs=require('node:fs');
const source=fs.readFileSync('disruptions.js','utf8');
const body=source.slice(source.indexOf(' function norm('),source.indexOf(' function clip('));
const row=(operator,text)=>({getAttribute:()=>operator,cells:[{},{textContent:text}]});
const board=rows=>new Function('document',body+'\nreturn {ops:operatorsOnBoard,matches,worst,rank};')({querySelectorAll:()=>rows});
const line=(name,modeName)=>({name,modeName});
const shows=(rows,l)=>{const b=board(rows);return b.ops().some(op=>b.matches(op,l));};

// The operator comes from the row itself, so scrolling calling points can't hide it.
assert.ok(fs.readFileSync('index.html','utf8').includes("tr.setAttribute('data-operator-name',d.train.operator.name)"));
assert.ok(shows([row('Elizabeth line','Abbey Wood Whitechapel · Canary Wharf')],line('Elizabeth line','elizabeth-line')));
assert.ok(shows([row('Northern','Skipton')],line('Northern Rail','national-rail')));
assert.ok(shows([row('LNER','Edinburgh')],line('London North Eastern Railway','national-rail')));
assert.ok(shows([row('London Overground','Chingford')],line('Weaver','overground')));
// Similar names and shared destinations must not match.
assert.ok(!shows([row('Northern','Skipton')],line('Great Northern','national-rail')));
assert.ok(!shows([row('Northern','Skipton')],line('Northern','tube')));
assert.ok(!shows([row('Grand Central','Sunderland')],line('Central','tube')));
assert.ok(!shows([row('Elizabeth line','Stratford'),row('London Overground','Chingford')],line('Mildmay','overground')));
// A closure with a reason outranks a bare "Special Service", and Good Service is never shown.
const {worst}=board([]);
assert.equal(worst({lineStatuses:[{statusSeverity:0},{statusSeverity:5}]}).statusSeverity,5);
assert.equal(worst({lineStatuses:[{statusSeverity:0}]}).statusSeverity,0);
assert.equal(worst({lineStatuses:[{statusSeverity:10}]}),null);
console.log('Disruption notice: matches the right operators and shows the clearest status first.');
