import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { edges, gap, distance, rings } from './geometry.mjs';

const hash=data=>createHash('sha256').update(data).digest('hex');
const credit='© les contributeurs d’OpenStreetMap';

function size(bytes) {
  if(bytes.readUInt32BE(0)===0x89504e47)return Math.max(bytes.readUInt32BE(16),bytes.readUInt32BE(20));
  if(bytes.readUInt16BE(0)!==0xffd8)return Infinity;
  let at=2;
  while(at+9<bytes.length&&bytes[at]===255){
    if(bytes[at+1]===255){at++;continue}
    const marker=bytes[at+1];
    if(marker>=192&&marker<=195)return Math.max(bytes.readUInt16BE(at+5),bytes.readUInt16BE(at+7));
    if(marker===218)break;
    at+=2+bytes.readUInt16BE(at+2);
  }
  return Infinity;
}

// A register can point to a locally reduced review copy and separately
// to the original acquisition. Never go back to a mutable image URL.
export function photographs(dir,{refs,buildings,monuments}) {
  const ids=new Set([...buildings,...monuments].map(b=>b.id));
  let total=0,largest=0;
  for(const ref of refs) {
    assert(ref.buildings.every(id=>ids.has(id)),'unbound photo '+ref.key);
    const path=ref.file??ref.preview;
    assert(path,'local photo required for review '+ref.key);
    const file=readFileSync(path.startsWith('refs/')?join(dir,path):join(dir,'refs',path));
    const locallyReduced=path.startsWith('../');
    const preview=locallyReduced?readFileSync(join(dir,'refs',ref.key+'.jpg')):file;
    const dimension=size(preview);
    assert(dimension<=1600,'preview pixel limit '+ref.key);
    largest=Math.max(largest,dimension);
    assert.equal(hash(file),ref.localSha256??ref.previewSha256??ref.sha256,'stored photo '+ref.key);
    if(ref.downloadFile){
      const original=readFileSync(join(dir,ref.downloadFile));
      assert.equal(hash(original),ref.sha256,'download '+ref.key);
      total+=original.length;
    }else if(!locallyReduced)total+=Math.max(ref.bytes??0,file.length);
  }
  assert(total<=60000000,'photo transfer budget');
  return {photoBytes:total,longEdge:largest};
}

// OSM API exports in the survey folders have two serialisations. Read only
// the identity attributes from the fixed XML format, never contributor data.
export function inputs(dir,data){
  for(const name of ['CHECKS.md','plan.svg']){
    const text=readFileSync(join(dir,name),'utf8');
    assert(text.includes(credit)&&text.includes('ODbL 1.0'),'attribution in '+name);
  }
  const image=readFileSync(join(dir,'plan.png'));
  assert(image.readUInt32BE(0)===0x89504e47&&image.readUInt32BE(16)<image.readUInt32BE(20),'portrait plan');
  const photos=photographs(dir,data);
  let map;
  if(existsSync(join(dir,'map.json')))map=source(dir,data);
  else{
    const folder=join(dir,'osm'), versions=new Set();
    let bytes=0;
    for(const file of readdirSync(folder)){
      const path=join(folder,file);
      if(file.endsWith('.tif'))bytes+=statSync(path).size;
      if(file.endsWith('.osm')){
        const xml=readFileSync(path,'utf8');
        assert(xml.slice(0,400).includes('opendatacommons.org/licenses/odbl/1-0/'),'OSM XML attribution');
        for(const [,type,id,version] of xml.matchAll(/<(node|way|relation)\s+id="(\d+)"[^>]*?\bversion="(\d+)"/g)){
          versions.add(type[0]+id+'@'+version);
        }
        bytes+=Buffer.byteLength(xml);
      }else if(file.endsWith('.json')){
        const raw=readFileSync(path);
        if(!raw.subarray(0,400).includes('openstreetmap-cgimap'))continue;
        const doc=JSON.parse(raw);
        assert(doc.license.includes('opendatacommons.org/licenses/odbl/1-0/'),'OSM JSON attribution');
        for(const o of doc.elements)versions.add(o.type[0]+o.id+'@'+o.version);
        bytes+=raw.length;
      }
    }
    const {street,route,buildings,monuments}=data;
    for(const w of route.ways)assert(versions.has('w'+w.id+'@'+w.version),'OSM way revision '+w.id);
    const props=[...street.trees,...street.lamps,...street.furniture].filter(o=>o.source==='mapped');
    for(const o of [...buildings,...monuments,...props])assert(versions.has(o.id+'@'+o.version),'OSM revision '+o.id);
    map={bytes,versions:versions.size};
  }
  const third=join(dir,'refs/third'),register=join(third,'REGISTER.json');
  let extraBytes=0;
  if(existsSync(register)){
    const {photos:extra,maps}=JSON.parse(readFileSync(register));
    for(const ref of [...extra,...maps]){
      const file=readFileSync(join(third,ref.file));
      assert.equal(hash(file),ref.sha256,'supplement '+ref.file);
      assert.equal(file.length,ref.bytes);
      assert(ref.address&&ref.licence,'source and licence '+ref.file);
      if(extra.includes(ref)){
        assert(ref.author&&ref.date&&ref.buildings.length&&size(file)<=1600,'photograph '+ref.key);
      }else assert(JSON.parse(file).license.includes('opendatacommons.org/licenses/odbl/1-0/'));
      extraBytes+=file.length;
    }
  }
  assert(map.bytes+photos.photoBytes+extraBytes<=60000000,'combined download budget');
  return {...map,...photos,extraBytes};
}

// Never refresh a version-pinned course during compilation.
export function source(dir,data) {
  const raw=readFileSync(join(dir,'map.json'));
  const {elements,bytes,licence,credit:who}=JSON.parse(raw);
  assert(licence==='ODbL 1.0'&&who===credit&&bytes<=60000000,'credit, licence or download budget');
  const index=new Map(elements.map(o=>[o.type[0]+o.id,o]));
  function by(id,version) {
    const record=index.get(id);
    assert(record&&(!version||record.version===version),'OSM revision '+id);
    assert(!/\bign\b/i.test(JSON.stringify(record.tags)),'excluded provenance '+id);
    return record;
  }
  const {route:r,buildings,monuments,street}=data;
  const [lon,lat]=r.origin, [east,north]=r.projection;
  const xy=id=>{
    const node=by('n'+id);
    return [(node.lon-lon)*east,(lat-node.lat)*north];
  };
  for(const w of r.ways) {
    const way=by('w'+w.id,w.version);
    const nodes=w.backwards?way.nodes.toReversed():way.nodes;
    const at=nodes.indexOf(r.nodes[w.from]);
    assert(at>=0,'start node');
    assert.deepEqual(nodes.slice(at,at+w.to-w.from+1),r.nodes.slice(w.from,w.to+1),'skipped vertex');
    assert(way.tags.oneway!=='yes'||!w.backwards||w.reverse,'one-way exception');
  }
  r.nodes.forEach((n,i)=>assert(distance(xy(n),r.points[i])<.001,'route moved at '+n));
  for(const b of [...buildings,...monuments]) {
    const item=by(b.id,b.version);
    const loops=item.members?['outer','inner'].flatMap(role=>item.members.filter(m=>m.role===role).map(m=>by('w'+m.ref))):[item];
    assert.equal(loops.length,rings(b).length,'lost courtyard '+b.id);
    loops.forEach(({nodes},i)=>{
      const original=nodes.map(xy), chosen=rings(b)[i];
      for(const [a,c] of [[original,chosen],[chosen,original]]) {
        const lines=edges(c);
        for(const p of a)assert(lines.some(([x,y])=>gap(p,x,y)<.35),'shifted outline '+b.id);
      }
    });
    if(b.source.height==='mapped')assert(Math.abs(b.height-Number(item.tags.height))<.15,'height '+b.id);
  }
  for(const obj of [...street.trees,...street.lamps,...street.furniture]){
    if(obj.source==='mapped')assert(distance(xy(by(obj.id,obj.version).id),obj.at)<.001,'street placement '+obj.id);
  }
  return {snapshot:hash(raw),bytes};
}
