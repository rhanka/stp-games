import { source } from './source.mjs';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { strict as assert } from 'node:assert';
import { area, apart, bounds, close, contains, distance, edges, gap, inside, kerbs, overlaps, rings, same, side } from './geometry.mjs';

const finite=Number.isFinite;
const positive=x=>finite(x)&&x>0;
const integer=x=>Number.isInteger(x)&&x>0;
const point=p=>Array.isArray(p)&&p.length===2&&p.every(finite);
const rgb=s=>/^[\da-f]{6}$/i.test(s);
const origin=s=>['mapped','estimated','observed'].includes(s);
const versioned=item=>integer(item.version)&&/^[wrn][1-9]\d*$/.test(item.id);
const bounded=(i,n)=>Number.isInteger(i)&&i>=0&&i<n;

export function load(dir) {
  const get=name=>JSON.parse(readFileSync(join(dir,name+'.json')));
  return {route:get('route'),buildings:get('buildings'),monuments:get('monuments'),street:get('street'),refs:get('refs/REGISTER')};
}

export function checkRing(ring,hole=false) {
  assert(ring.length>=4&&ring.every(point)&&same(ring[0],ring.at(-1)), 'unclosed ring');
  assert(hole?area(ring)<0:area(ring)>0,'inward wall');
  const lines=edges(ring);
  lines.forEach(([a,b],i)=>{
    assert(!same(a,b),'empty wall');
    for(let j=i+1;j<lines.length;j++) {
      const [c,d]=lines[j];
      if(j===i+1||(!i&&j===lines.length-1)){
        const [p,q,r]=j===i+1?[a,b,d]:[b,a,c];
        assert(gap(p,q,r)>1e-7&&gap(r,p,q)>1e-7,'folded edge');
      }else assert(apart(a,b,c,d)>1e-7,'self-intersection');
    }
  });
}

function checkFace(f,b) {
  const n=f.bays.length;
  assert(bounded(f.edge,b.footprint.length-1)&&n&&f.bays.every(positive),'bay interval');
  const span=distance(b.footprint[f.edge],b.footprint[f.edge+1]);
  const unit=span/f.bays.reduce((a,b)=>a+b,0);
  assert(f.openings.length===n&&f.openings.every((w,i)=>finite(w)&&w>=0&&w<=unit*f.bays[i]),'opening outside bay');
  assert(f.levels[0]===0&&f.levels.length>1&&f.levels.slice(1).every((y,i)=>positive(y-f.levels[i])),'misaligned storey');
  assert(Math.abs(f.levels.at(-1)+(b.roofHeight??0)-b.height)<.151,'gutter height');
  assert(f.heads.length===n&&f.heads.every(h=>['flat','peak','bow','panel','none'].includes(h)),'heads');
  assert(f.dormers.length===n&&/^[-op]+$/.test(f.dormers),'dormers');
  assert(f.shop.every(positive)&&(f.door===-1||bounded(f.door,f.shop.length)),'shop base');
  assert(f.balconies.every(([i,a,c])=>bounded(i,f.levels.length-1)&&bounded(a,n)&&bounded(c,n)&&a<=c),'balcony interval');
  assert(f.evidence?.length,'unreferenced treatment');
}

function envelope(b) {
  assert(versioned(b)&&!b.id.startsWith('n')&&positive(b.height),'building identity or height');
  assert(!b.base,'floating wall');
  assert(['flat','mansard','gable'].includes(b.roof)&&b.materials.length===2&&b.materials.every(rgb),'roof or materials');
  assert((b.roofHeight??0)>=0&&(b.roofHeight??0)<b.height,'roof height');
  assert(b.source.footprint==='mapped'&&origin(b.source.height),'missing footprint or height origin');
  const all=rings(b);
  all.forEach((r,i)=>{
    checkRing(r,i>0);
    if(i){
      assert(inside(r[0],all[0]),'courtyard outside');
      for(let j=0;j<i;j++){
        assert(!edges(r).some(([a,c])=>edges(all[j]).some(([p,q])=>apart(a,c,p,q)<1e-7)),'courtyard intersection');
        assert(!j||!inside(r[0],all[j])&&!inside(all[j][0],r),'nested courtyard');
      }
    }
  });
  assert(b.parts?.length||b.faces?.length||b.plain?.length,'unlisted plain volume');
  assert(!b.plain||(!b.parts?.length&&!b.faces?.length),'detail on restricted volume');
  assert(new Set((b.faces??[]).map(f=>f.edge)).size===(b.faces??[]).length,'duplicate elevation');
  for(const f of b.faces??[])checkFace(f,b);
}

function checkRoad(r) {
  assert(/^[a-z][a-z0-9-]*$/.test(r.id)&&point(r.origin)&&r.name,'route identity');
  const n=r.points.length-1;
  assert(n>=3&&same(r.points[0],r.points[n]),'open lap');
  assert(bounded(r.start,n)&&r.checkpoints.length&&r.checkpoints.every(i=>bounded(i,n)),'gate index');
  const gates=r.checkpoints.map(i=>(i+n-r.start)%n);
  assert(gates.every((s,i)=>!i||s>gates[i-1]),'checkpoint order');
  let at=0;
  for(const w of r.ways) {
    assert(integer(w.id)&&integer(w.version)&&w.from===at&&integer(w.to)&&w.to>at&&typeof w.reverse==='boolean','way coverage or direction');
    at=w.to;
  }
  assert(at===n&&r.source.points==='mapped'&&origin(r.source.width),'missing segment or provenance');
  assert(r.closures.every(c=>bounded(c.at,n)&&Math.abs(c.side)===1),'closure');
  for(const [a,b] of edges(r.points)) {
    assert(a.every(finite)&&a[2]>=2.9&&distance(a,b)>0,'pinch or repeated road point');
    if(a[4]!==undefined)assert(a[4]>0&&a[4]<a[2],'kerb');
  }
}

function checkParty(a,b) {
  assert(!overlaps(a,b),'overlapping neighbours');
  let count=0;
  for(const [p,q] of rings(a).flatMap(edges))for(const [r,s] of rings(b).flatMap(edges)){
    if(same(p,s)&&same(q,r)){count++;continue}
    if(Math.abs(side(p,q,r))+Math.abs(side(p,q,s))>1e-6)continue;
    assert(apart(p,q,r,s)>1e-7||same(p,s)||same(q,r)||same(p,r)||same(q,s),'unsplit party wall');
  }
  return count;
}

export function check({route,buildings,monuments,street,refs}) {
  checkRoad(route);
  const keys=new Map();
  for(const ref of refs) {
    assert(ref.key&&!keys.has(ref.key)&&ref.author&&ref.licence&&/^https?:/.test(ref.address)&&ref.date&&/^[\da-f]{64}$/i.test(ref.sha256)&&Array.isArray(ref.buildings),'photo register '+ref.key);
    keys.set(ref.key,ref);
  }
  const provenance=(o,id)=>{
    const sources=typeof o.source==='string'?[o.source]:Object.values(o.source??{});
    assert(sources.length&&sources.every(origin),'origin '+id);
    assert(!sources.includes('observed')||o.evidence?.length,'missing photo '+id);
    for(const key of o.evidence??[])assert(keys.has(key)&&(!id||keys.get(key).buildings.includes(id)),'photo binding '+key+' '+id);
  };
  const road=kerbs(route.points).map(footprint=>({footprint,box:bounds(footprint)}));
  const sites=[],ids=new Set();
  let shared=0;
  for(const b of [...buildings,...monuments]){
    try{
      assert(!ids.has(b.id),'duplicate building');
      ids.add(b.id);
      envelope(b);
      provenance(b,b.id);
      for(const f of b.faces??[])provenance(f,b.id);
      const box=bounds(b.footprint);
      for(const o of sites)if(close(o.box,box)){
        try {shared+=checkParty(o.b,b)}catch(e){throw Error(o.b.id+' '+e.message)}
      }
      assert(!road.some(r=>close(r.box,box)&&overlaps(r,b)),'wall in carriageway');
      for(const p of b.parts??[]){
        assert(['box','arch','cylinder','cone','dome'].includes(p.kind)&&[p.width,p.height,p.depth].every(positive)&&point(p.at)&&rgb(p.color),'piece');
        assert((p.base??0)>=0&&(p.base??0)+p.height<=b.height+.15,'piece height');
        assert(p.kind!=='arch'||positive(p.opening)&&p.opening<=p.width&&positive(p.rise)&&p.rise<=p.height,'vault');
        const turn=(p.angle??0)*Math.PI/180;
        const ring=[[-1,-1],[1,-1],[1,1],[-1,1],[-1,-1]].map(([x,z])=>[p.at[0]+(x*p.width*Math.cos(turn)-z*p.depth*Math.sin(turn))/2,p.at[1]+(x*p.width*Math.sin(turn)+z*p.depth*Math.cos(turn))/2]);
        assert(!road.some(r=>close(r.box,bounds(ring))&&overlaps(r,{footprint:ring})),'piece in road');
      }
      sites.push({b,box});
    }catch(e){throw Error(b.id+' '+e.message)}
  }
  for(const p of [...street.trees,...street.lamps,...street.furniture]){
    provenance(p);
    assert(point(p.at)&&(p.source!=='mapped'||versioned(p)),'street point '+p.id);
    const radius=p.kind==='bench'?1:p.kind==='tree'?.31:.12;
    assert(!road.some(r=>close(r.box,bounds([p.at]),radius)&&(contains(r,p.at)||edges(r.footprint).some(([a,b])=>gap(p.at,a,b)<radius))),'object in road '+p.id);
  }
  for(const r of street.water??[])checkRing(r);
  return {buildings:buildings.length,monuments:monuments.length,partyWalls:shared,plain:buildings.filter(b=>b.plain).length,photos:keys.size};
}

async function audit(dirs) {
  const {pack}=await import('./pack.mjs');
  const {unpack}=await import('../../src/games/degringolade/parts/streets/layout.ts');
  const {verify}=await import('./verify.mjs');
  const {inspector}=await import('./mesh.mjs');
  const {inspect,close}=await inspector();
  try {
    for(const dir of dirs)try {
      const data=load(dir);
      for(const f of ['CHECKS.md','plan.svg','plan.png'])assert(existsSync(join(dir,f)),dir+' missing '+f);
      console.log(dir,check(data));
      if(data.route.projection&&existsSync(join(dir,'map.json')))console.log(source(dir,data));
      const decoded=unpack(pack(data));
      console.log(verify(data,decoded),inspect(decoded));
    }catch(e){
      console.error(dir,e.stack);
      process.exitCode=1;
    }
  }finally{await close()}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)audit(process.argv.slice(2));
