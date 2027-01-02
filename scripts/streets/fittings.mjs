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
  const mask=[...paved(data.route.points).map(footprint=>({footprint})), ...data.buildings, ...data.monuments]
    .map(b=>({b, box:bounds(b.footprint), lines:edges(b.footprint)}));
  let length=0;
  const steps=path.map(([a,b])=>{
    const start=length;
    length+=distance(a,b);
    return {a,b,start,end:length,turn:Math.atan2(b[1]-a[1],b[0]-a[0])};
  });
  const round=x=>Math.round(x*100)/100;
  const records=[], rows=[];
  for (const f of edits.fittings) {
    assert(f.ref==='mapped' || refs[f.ref], 'Unknown fixture reference '+f.ref);
    assert(Number.isInteger(f.kind) && f.kind>=1 && f.kind<=26);
    for (let i=0; i<(f.count??1); i++) {
      const s=(length+(f.s??0)+i*(f.step??0))%length;
      const {a,b,start,end,turn}=steps.find(t=>s<t.end);
      const [x,z]=mix(a,b,(s-start)/(end-start));
      const d=f.d??0;
      const p=(f.at??[x-d*Math.sin(turn),z+d*Math.cos(turn)]).map(round);
      const angle=Math.round(f.angle??turn*180/Math.PI+(d>0?180:0)+(f.slant??0));
      const radius=({5:.8,8:1.9,9:.7,10:1.55,11:1.8,15:.36,16:1.17,17:.14,18:.95,19:.95,20:1.03,21:.32,22:.67,23:2,24:1,25:2.7,26:.8})[f.kind]??.21;
      const box=[...p,...p];
      const overlap=mask.find(o=>close(o.box,box,radius+.15) && (contains(o.b,p)||o.lines.some(([a,b])=>gap(p,a,b)<radius+.15)));
      const tree=data.street.trees.some(t=>distance(p,t.at)<radius+.29);
      const conflict=records.some(t=>t.keep && distance(p,t.at)<(radius+t.radius)*.8);
      const omit=overlap?'footprint or road':tree?'tree':conflict?'other fixture':undefined;
      records.push({...f,at:p,radius,angle,keep:!omit,omit});
      if (!omit) rows.push([p[0],p[1],f.kind,angle]);
    }
  }
  writeFileSync(join(out,'mobilier.json'),JSON.stringify({credit:'© les contributeurs d’OpenStreetMap · ODbL 1.0',
    method:'Positions and quantities estimated unless an OSM node is cited. Offsets from those nodes to clear the playable road are estimates. Excluded objects are listed.',records},null,2)+'\n');
  console.log(data.route.id, 'fixtures', rows.length, 'omitted',records.length-rows.length);
  return rows;
}
