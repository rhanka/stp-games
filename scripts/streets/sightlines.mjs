// The ring and the closed ends of long avenues look past the near survey.
// Keep a second row only where the local OSM snapshot actually sees a wall.
import { area, bounds, close, crosses, distance, edges, gap, mix, project, side } from './geometry.mjs';

export function sightlines({route,buildings,monuments},{elements}) {
  const known=new Set([...buildings,...monuments].map(b=>b.id));
  const island=route.id==='iles',reach=island?205:105;
  const [lon,lat]=route.origin,[east,north]=route.projection??[];
  const nodes=new Map(),ways=new Map(),members=new Set();
  for(const item of elements){
    if(item.type==='node')nodes.set(item.id,island?[item.xy[0],-item.xy[1]]:
      [Math.round((item.lon-lon)*east*1000)/1000,Math.round((lat-item.lat)*north*1000)/1000]);
    if(item.type==='way')ways.set(item.id,item);
    if(item.tags.building&&item.members)for(const m of item.members)members.add(m.ref);
  }
  const street=edges(route.points);
  const roads=route.ways.flatMap(({name,from,to},i)=>{
    if(island)return /^(Pont |Quai )/.test(name)?street.slice(from,to):[];
    if(name==='Place Charles de Gaulle')return street.slice(from,to);
    return name!==route.ways.at(i-1).name?[street[from],street.at(from-1)]:[];
  });
  const candidates=[];
  for(const item of elements){
    const {tags:t,version}=item,id=item.type[0]+item.id;
    if(known.has(id)||item.type==='node'||!t.building||/^(no|construction|roof|shed|garage)$/.test(t.building)||
       t.location==='underground'||+t.layer<0||+t.min_height>0||item.nodes&&members.has(item.id))continue;
    const outer=item.members?.filter(m=>m.role==='outer');
    if(outer&&outer.length!==1)continue;
    const loops=item.members?[...outer,...item.members.filter(m=>m.role==='inner')].map(m=>ways.get(m.ref)?.nodes):[item.nodes];
    if(loops.some(r=>!r||r.at(-1)!==r[0]||r.some(n=>!nodes.has(n))))continue;
    const [footprint,...holes]=loops.map((r,i)=>{
      const points=r.map(n=>nodes.get(n));
      return (area(points)>0)===(i===0)?points:points.reverse();
    });
    // The western tip of Saint-Louis stands between the two arms of
    // the Seine, beyond the survey along the rue des Deux-Ponts.
    if(island&&!footprint.every(([x,z])=>x>159&&x<377&&z>-8&&z<291))continue;
    if(area(footprint)<16||!footprint.some(p=>roads.some(([a,b])=>gap(p,a,b)<reach-2)))continue;
    const near=Math.min(...footprint.map(p=>Math.min(...street.map(([a,b])=>gap(p,a,b)))));
    // Leave the audited near field (including its exclusions) untouched.
    if(near<34)continue;
    const levels=Number(t['building:levels'])||undefined;
    candidates.push({id,version,footprint,holes,levels,near,height:Number(t.height)||((levels||5)*3.15+2.6),
      roof:'flat',materials:['d5c9b5','606979'],faces:[],plain:'Distant outline, no photographic evidence',
      source:{footprint:'mapped',height:Number(t.height)?'mapped':'estimated',levels:levels?'mapped':'estimated',materials:'estimated',roof:'estimated'}});
  }
  const walls=[...buildings,...monuments,...candidates].flatMap(b=>edges(b.footprint).map(line=>({line,box:bounds(line)})));
  return candidates.sort((a,b)=>a.near-b.near).filter(b=>edges(b.footprint).some(([a,c])=>{
    if(distance(a,c)<2)return false;
    const p=mix(a,c,.5);
    return roads.some(([u,v])=>{
      const eye=mix(u,v,project(p,u,v));
      if(distance(p,eye)>reach||side(a,c,eye)>=0)return false;
      const extent=bounds([eye,p]);
      return !walls.some(w=>close(extent,w.box)&&crosses(eye,p,...w.line));
    });
  }));
}
