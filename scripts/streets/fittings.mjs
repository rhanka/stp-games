// Expand short, hand-written rows of street furniture at survey stations.
// Shape and spacing are estimates. The record keeps the separate evidence
// for the type and the mapped point where one is available.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bounds, close, contains, distance, edges, gap, mix, paved } from './geometry.mjs';
import { rotate } from './pack.mjs';

export function fittings(data, edits, refs, out) {
  if (!edits.fittings) return;
  const route=rotate(data.route), path=edges([...route,route[0]]);
  const mask=[...paved(data.route.points).map(footprint=>({footprint,road:true})), ...data.buildings, ...data.monuments]
    .map(b=>({b, box:bounds(b.footprint), lines:edges(b.footprint)}));
  let length=0;
  const steps=path.map(([a,b])=>{
    const start=length;
    length+=distance(a,b);
    return {a,b,start,end:length,turn:Math.atan2(b[1]-a[1],b[0]-a[0])};
  });
  const round=x=>Math.round(x*100)/100;
  const fixed=[...data.street.lamps,...data.street.furniture];
  const car=kind=>kind===25 || kind===26;
  const records=[], rows=[];
  for (const f of edits.fittings) {
    assert(f.ref==='mapped' || refs[f.ref], 'Unknown fixture reference '+f.ref);
    const standing=f.kind===34 || f.kind===35;
    assert(Number.isInteger(f.kind) && f.kind>=1 && (f.kind<=26 || f.kind===29 || standing));
    for (let i=0; i<(f.count??1); i++) {
      const s=(length+(f.s??0)+i*(f.step??0))%length;
      const {a,b,start,end,turn}=steps.find(t=>s<t.end);
      const [x,z]=mix(a,b,(s-start)/(end-start));
      const d=f.d??0;
      const p=(f.at??[x-d*Math.sin(turn),z+d*Math.cos(turn)]).map(round);
      const angle=Math.round(f.angle??turn*180/Math.PI+(d>0?180:0)+(f.slant??0));
      const radius=standing?.39:({5:.8,8:1.9,9:.7,10:1.55,11:1.8,15:.36,16:1.17,17:.14,18:.95,19:.95,20:1.03,21:.32,22:.67,23:.4,24:.23,25:.84,26:.84,29:.94})[f.kind]??.21;
      const alpha=angle*Math.PI/180;
      const probes=car(f.kind)?[-1.92,-1,0,1,1.92].map(l=>[p[0]+l*Math.cos(alpha),p[1]+l*Math.sin(alpha)]):[p];
      const overlap=probes.some(pt=>mask.some(o=>{
        const inset=radius+(standing && o.b.road ? 2.1 : .15);
        return close(o.box,[...pt,...pt],inset) && (contains(o.b,pt)||o.lines.some(([a,b])=>gap(pt,a,b)<inset));
      }));
      const tree=probes.some(pt=>data.street.trees.some(t=>distance(pt,t.at)<radius+.29));
      const mapped=probes.some(pt=>fixed.some(t=>distance(pt,t.at)<radius+(t.kind==='bench'?.89:.18)));
      const conflict=probes.some(pt=>records.some(t=>t.keep && distance(pt,t.at)<(radius+t.radius)*.8+(car(t.kind)?1.9:0)));
      const omit=overlap?'footprint or road':tree?'tree':mapped?'mapped furniture':conflict?'other fixture':undefined;
      records.push({...f,at:p,radius,angle,keep:!omit,omit});
      if (!omit) rows.push([p[0],p[1],f.kind,angle]);
    }
  }
  writeFileSync(join(out,'mobilier.json'),JSON.stringify({credit:'© les contributeurs d’OpenStreetMap · ODbL 1.0',
    method:'Positions and quantities estimated unless an OSM node is cited. Offsets from those nodes to clear the playable road are estimates. Excluded objects are listed.',records},null,2)+'\n');
  console.log(data.route.id, 'fixtures', rows.length, 'omitted',records.length-rows.length);
  return rows;
}
