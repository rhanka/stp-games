import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { edges, gap, distance, rings } from './geometry.mjs';

const hash=data=>createHash('sha256').update(data).digest('hex');
const credit='© les contributeurs d’OpenStreetMap';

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
  const {route:r,buildings,monuments,street,refs}=data;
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
  for(const ref of refs)assert.equal(hash(readFileSync(join(dir,'refs',ref.file))),ref.sha256,'photo '+ref.key);
  const notice=readFileSync(join(dir,'CHECKS.md'),'utf8');
  assert(notice.includes(credit)&&notice.includes('ODbL 1.0'),'attribution');
  return {snapshot:hash(raw),bytes,images:refs.length};
}
