import { strict as assert } from 'node:assert';
import { distance, edges, gap, mix, rings } from './geometry.mjs';
import { buildingsOf, floors, kinds, objectsOf, ordinary, rotate, turnsOf } from './pack.mjs';
import { check } from './check.mjs';

const length=points=>edges(points).reduce((l,[a,b])=>l+distance(a,b),0);
function stations(points,compare) {
  edges(points).forEach(([a,b],i)=>{
    const count=Math.ceil(distance(a,b)*4);
    for(let j=0;j<=count;j++)compare(mix(a,b,j/count),i,j/count);
  });
}
function deviation(from,to) {
  let max=0;
  const lines=edges(to);
  stations(from,p=>{ max=Math.max(max,Math.min(...lines.map(([a,b])=>gap(p,a,b)))) });
  return max;
}

export function verify(data,decoded) {
  const {road,houses,street}=decoded;
  assert.deepEqual(decoded.turns,turnsOf(data.route),'turn instructions');
  assert.deepEqual(decoded.water,data.street.water??[],'water contours');
  const source=rotate(data.route); source.push(source[0]);
  assert.equal(road.length,source.length,'dropped turn');
  let xy=0,width=0;
  stations(source,(p,i,t)=>{
    xy=Math.max(xy,distance(p,mix(road[i],road[i+1],t)));
    width=Math.max(width,Math.abs(road[i][2]-source[i][2]));
    assert(Math.abs(road[i][3]-(source[i][3]??0))<=.051,'grade');
    assert(Math.abs(road[i][4]-(source[i][4]??source[i][2]/2))<=.051,'kerb');
  });
  assert(xy<=.25&&width<=.1&&Math.abs(length(road)/length(source)-1)<=.001,'road tolerance');
  let wall=0;
  const items=buildingsOf(data);
  assert.equal(houses.length,items.length,'missing house');
  const buildings=items.map((b,i)=>{
    const h=houses[i], loops=h.rings.map(r=>[...r,r[0]]);
    assert.equal(loops.length,rings(b).length,'lost court');
    rings(b).forEach((r,k)=>{wall=Math.max(wall,deviation(r,loops[k]),deviation(loops[k],r))});
    assert(Math.abs(b.height-h.height)<=.15,'height');
    assert(Math.abs(b.height-(b.roofHeight??0)-h.height+h.rise)<=.15,'eaves');
    assert.deepEqual([h.wall,h.roof],b.materials.map(c=>parseInt(c,16)),'palette');
    assert.equal(h.floors,floors(b),'storeys');
    assert.equal(h.ordinary,ordinary(b,data.monuments),'facade status');
    assert.equal(h.fronts?.length??0,b.faces?.length??0,'lost face');
    for(const [j,f] of (b.faces??[]).entries()){
      const [k,...values]=h.fronts[j];
      for(const t of [0,1])assert(distance(b.footprint[f.edge+t],loops[0][k+t])<.15,'wrong wall or reversed face');
      assert.deepEqual(values,[f.bays,f.openings,f.levels,f.heads.map(v=>v==='panel'?'a':v[0]).join(''),f.balconies,f.shop,f.door,f.dormers],'changed elevation');
    }
    return {...b,faces:b.faces?.map((f,j)=>({...f,edge:h.fronts[j][0]})),height:h.height,roofHeight:h.rise,footprint:loops[0],holes:loops.slice(1)};
  });
  assert(wall<=.35,'boundary tolerance');
  const points=data.route.points.map((_,i)=>road[(i+road.length-1-data.route.start)%(road.length-1)]);
  const props=objectsOf(data);
  assert.equal(street.length,props.length,'lost street object');
  const packed=props.map((o,i)=>{
    assert(distance(o.at,street[i].at)<.15,'displaced street object');
    assert.equal(kinds[street[i].kind],o.kind,'substituted street object');
    assert(Math.abs((o.angle??0)-street[i].angle)<=.51,'rotated street object');
    return {...o,at:street[i].at,angle:street[i].angle};
  });
  const monuments=data.monuments.filter(b=>b.parts?.length);
  assert.equal(decoded.monuments.length,monuments.length,'lost landmark');
  monuments.forEach((b,i)=>{
    if(b.faces?.length)assert.deepEqual(decoded.returns[i],rings(b).map(r=>r.slice(0,-1)),'monument returns');
    assert.deepEqual(decoded.elevations[i],(b.faces??[]).map(f=>[b.footprint[f.edge+1],b.footprint[f.edge],parseInt(b.materials[0],16),
      [f.edge,f.bays,f.openings,f.levels,f.heads.map(h=>h==='panel'?'a':h[0]).join(''),f.balconies,f.shop,f.door,f.dormers]]),'monument elevation');
    assert.equal(b.parts.length,decoded.monuments[i].length,'missing architectural piece');
    b.parts.forEach((p,j)=>{
      const [kind,x,z,width,depth,height,base,angle,color,opening,rise]=decoded.monuments[i][j];
      assert.deepEqual([kind,x,z,width,depth,height,base,angle,color,opening,rise],
        [p.kind,...p.at,p.width,p.depth,p.height,p.base??0,p.angle??0,parseInt(p.color,16),p.opening??0,p.rise??0],b.id+' piece');
    });
  });
  check({...data,route:{...data.route,points},buildings,monuments,street:{trees:[],lamps:[],furniture:packed}});
  return {length:length(road),xy,width,wall};
}
