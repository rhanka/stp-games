import { simplify } from './simplify.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { check, load } from './check.mjs';
import { distance, gates, rings, side } from './geometry.mjs';
import { assemble, unpack } from '../../src/games/degringolade/parts/streets/layout.ts';
import { verify } from './verify.mjs';

export const kinds=['tree','lamp','bench','bollard','signal','column','fence','gate'];

function writer() {
  let text='', x=0, z=0;
  const value=v=>{
    let n=(v<<1)^(v>>31);
    while(n>=32){
      text+=String.fromCharCode(77+(n&31));
      n>>>=5;
    }
    text+=String.fromCharCode(45+n);
  };
  const point=([u,v],scale)=>{
    u=Math.round(u*scale); v=Math.round(v*scale);
    value(u-x); value(v-z);
    x=u; z=v;
  };
  const list=(items,f)=>{value(items.length); items.forEach(f)};
  return {value,point,list,text:()=>text};
}

export function rotate(route) {
  const {points,start}=route;
  return [...points.slice(start,-1),...points.slice(0,start)];
}
export function turnsOf(route) {
  const {points,ways,start}=route;
  const stations=[0];
  for(let i=1;i<points.length;i++)stations.push(stations[i-1]+distance(points[i-1],points[i]));
  const length=stations.at(-1);
  return ways.flatMap(({from,name},i)=>{
    if(!name||name===ways.at(i-1).name)return [];
    const a=points[from||points.length-1], b=points[from+1], before=points[from?from-1:points.length-2];
    const sine=side(before,a,b)/(distance(before,a)*distance(a,b));
    if(Math.abs(sine)<.3)return [];
    return [[Math.round((stations[from]-stations[start]+length)%length),Math.sign(sine),name]];
  }).sort(([a],[b])=>a-b);
}
export function buildingsOf(data) {
  return nearby([...data.buildings,...data.monuments.filter(b=>!b.parts?.length)],b=>b.footprint[0]);
}

// Keep neighbours together so that offsets usually cost one or two characters.
function nearby(group,point) {
  const result=[];
  let at=[0,0];
  while(group.length){
    let best=0;
    for(let j=1;j<group.length;j++)if(distance(at,point(group[j]))<distance(at,point(group[best])))best=j;
    const [o]=group.splice(best,1);
    result.push(o);
    at=point(o);
  }
  return result;
}
export function objectsOf(data) {
  const {street}=data;
  return [street.trees.map(o=>({...o,kind:'tree'})),street.lamps.map(o=>({...o,kind:'lamp'})),street.furniture.slice(),gates(data)].flatMap(group=>nearby(group,o=>o.at));
}

// Keep incomplete photo readings, contemporary skins and monuments out
// of the typical-window treatment. A negative count is an estimate.
export function floors(b) {
  return (b.storeys ?? b.levels ?? 0) * (b.source.levels==='mapped'?1:-1) || 0;
}
export function ordinary(b,monuments) {
  return !b.faces?.length&&!b.recent&&!b.protected&&!monuments.some(m=>m.id===b.id)&&
    !/recent|postwar|reconstruct|partial|mixed|portal|raised|detail cannot/i.test(b.plain??'');
}
const front=f=>[f.edge,f.bays,f.openings,f.levels,f.heads.map(h=>h==='panel'?'a':h[0]).join(''),f.balconies,f.shop,f.door,f.dormers];

function project(data,precision,breaks=[]) {
  const {route,street,monuments}=data;
  const road=rotate(route);
  const at=i=>(i+road.length-route.start)%road.length;
  const a=writer(), b=writer(), p=writer();
  let width=0,y=0;
  a.list(road,point=>{
    a.point(point,precision||50);
    const w=Math.round(10*point[2]),h=Math.round(20*(point[3]??0));
    a.value(w-width); a.value(h-y); a.value(Math.round((point[4]??point[2]/2)*20)-w);
    width=w; y=h;
  });
  const colours=[], fronts={};
  const buildings=buildingsOf(data);
  b.list(precision?buildings:simplify(buildings),(item,index)=>{
    const [wall,roof]=item.materials.map(v=>parseInt(v,16));
    let key=colours.findIndex(([a,c])=>a===wall&&c===roof);
    if(key<0)key=colours.push([wall,roof])-1;
    b.value(key);b.value(Math.round(item.height*10));b.value(Math.round((item.roofHeight??0)*10));
    b.value(floors(item)*2+Number(ordinary(item,monuments)));
    b.list(rings(item),r=>b.list(r.slice(0,-1),v=>b.point(v,precision||10)));
    if(item.faces?.length)fronts[index]=item.faces.map(front);
    breaks.push(b.text().length);
  });
  const objects=objectsOf(data);
  p.list(objects,(o)=>{
    p.point(o.at,precision||5);p.value(kinds.indexOf(o.kind));p.value(Math.round(o.height||0));p.value(Math.round(o.angle||0));
  });
  const landmarks=monuments.filter(b=>b.parts?.length).map(b=>b.parts.map(o=>[o.kind,...o.at,o.width,o.depth,o.height,o.base??0,o.angle??0,parseInt(o.color,16),o.opening??0,o.rise??0]));
  // A compound site can have both photographed elevations and a group
  // of solids. Keep the elevation on the actual surveyed edge.
  const elevations=monuments.filter(b=>b.parts?.length).map(b=>(b.faces??[]).map(f=>
    [b.footprint[f.edge+1],b.footprint[f.edge],parseInt(b.materials[0],16),front(f)]));
  const bridges=(street.bridges??[]).flatMap(bridge=>route.ways.filter(w=>bridge.courseWays.includes(w.id))
    .flatMap(w=>Array.from({length:w.to-w.from},(_,i)=>at(w.from+i))));
  const packet=[a.text(),b.text(),p.text(),colours,fronts,landmarks,(route.crossings??[]).map(at),street.water??[],turnsOf(route),precision??0,elevations,bridges];
  // A compound with separated photo readings also needs the mapped
  // returns between those readings, up to their common eaves.
  if(elevations.some(f=>f.length))packet.push(monuments.filter(b=>b.parts?.length)
    .map(b=>b.faces?.length?rings(b).map(r=>r.slice(0,-1)):[]));
  return packet;
}

// Simplifying one facade can move it across a close neighbour. Retain the
// survey vertices in that case. Both representations must pass the same audit.
export function pack(data) {
  check(data);
  const compact=project(data);
  try {
    verify(data,unpack(compact));
    return compact;
  } catch (error) {
    if(!(error instanceof Error))throw error;
    const detailed=project(data,10000);
    try {verify(data,unpack(detailed))} catch(e){throw Error('compact: '+error.message+', survey: '+e.message,{cause:e})}
    return detailed;
  }
}

// The course loads the road, objects and landmarks, then runs of neighbouring
// buildings. Never cut an elevation from its parcel or reset a shared delta.
const bytes=p=>gzipSync(JSON.stringify(p)).length;
export function sections(data,payload) {
  const breaks=[];
  const result=project(data,payload[9]||undefined,breaks);
  const [axis,walls,props,colours,fronts,...rest]=result;
  const core=[axis,'',props,colours,{},...rest], pieces=[core];
  let from=0, offset=0;
  while(from<breaks.length) {
    let to=breaks.length, block;
    do {
      const faces=Object.fromEntries(Object.entries(fronts).filter(([i])=>+i>=from&&+i<to));
      block=[walls.slice(offset,breaks[to-1]),faces];
      if(bytes(block)<14200)break;
      to=from+Math.floor((to-from)*.86);
    }while(to>from);
    assert(to>from,'single building over budget');
    pieces.push(block);
    offset=breaks[to-1];
    from=to;
  }
  assert.deepEqual(assemble(structuredClone(pieces)),payload);
  return pieces;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)for(const dir of process.argv.slice(2)){
  const data=load(dir);
  console.log(dir,check(data));
  const payload=pack(data);
  const decoded=unpack(payload);
  console.log(verify(data,decoded));
  const out=JSON.stringify(payload);
  console.log('gzip',payload.map(x=>gzipSync(JSON.stringify(x)).length),gzipSync(out).length);
  const parts='src/games/degringolade/parts', id=data.route.id;
  const chunks=sections(data,payload);
  mkdirSync(parts+'/streets/data',{recursive:true});
  chunks.forEach((chunk,i)=>{
    assert(bytes(chunk)<14500,id+' section '+i+' over budget, '+bytes(chunk));
    writeFileSync(parts+'/streets/data/'+id+i+'.json',JSON.stringify(chunk)+'\n');
  });
  console.log(id,'sections',chunks.map(bytes));
}
