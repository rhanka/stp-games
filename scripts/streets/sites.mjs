// Extra survey records stay next to their snapshots. Only metres and model
// numbers enter the game, never text, brands, image pixels or contributor IDs.
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {strict as assert} from 'node:assert';
import {area,bounds,close,contains,crosses,distance,edges,gap,mix,overlaps,paved,project,side} from './geometry.mjs';
import {load,checkRing} from './check.mjs';
import {buildingsOf,objectsOf,rotate} from './pack.mjs';

const round=p=>p.map(v=>Math.round(v*100)/100);
function kind(t){
  if(t.location==='underground'||+t.level<0||t.access==='private')return;
  if(t.amenity==='bench')return 2;
  if(t.barrier==='bollard')return 3;
  if(t.highway==='traffic_signals')return 4;
  if(t.advertising==='column')return 5;
  if(t.shop==='kiosk'||t.building==='kiosk')return 8;
  if(t.fountain==='wallace')return /petite/i.test(t.description??'')?13:9;
  if(t.railway==='subway_entrance'&&t.barrier!=='turnstile')return 10;
  if(t.highway==='bus_stop'&&t.shelter==='yes'||t.amenity==='shelter'&&t.shelter_type==='public_transport')return 11;
  if(t.amenity==='outdoor_seating'||t.leisure==='outdoor_seating')return 12;
}
const radius=[.31,.25,1,.16,.25,.75,0,3.3,1.9,.58,1.65,2,1.6,.35];

export async function extract(dir,verify=false){
  const data=load(dir);
  const {route,street,monuments,buildings}=data,{id,origin:[lon,lat]}=route;
  const read=name=>JSON.parse(readFileSync(join(dir,name+'.json')));
  const elements=[];
  if(id==='iles'||id==='opera'){
    const map=id==='opera'?(await import(dir+'/osm/source.mjs')).loadMap():(await import(dir+'/osm/read.mjs')).readMap();
    for(const [type,items] of Object.entries(map))for(const o of items.values())elements.push({...o,type});
  }else for(const file of id==='montmartre'?['osm/source','osm/east','refs/third/basilica']:
    id==='invalides'?['osm/snapshot','refs/third/tour']:['map'])elements.push(...read(file).elements);
  const t=lat*Math.PI/180,k=1-.00669437999014*Math.sin(t)**2,f=Math.PI/180*6378137;
  const [e,n]=route.projection??(id==='opera'?[73369,111208]:[f*Math.cos(t)/Math.sqrt(k),f*(1-.00669437999014)/k**1.5]);
  const pos=new Map(),ways=new Map();
  const allowed=o=>!/\bign\b|bd.?ortho/i.test(JSON.stringify(o.tags??{}));
  for(const o of elements)if(allowed(o)){
    if(o.type==='node')pos.set(o.id,round([((o.lon??o.lonlat[0])-lon)*e,(lat-(o.lat??o.lonlat[1]))*n]));
    if(o.type==='way')ways.set(o.id,o);
  }
  const site={},audit={credit:'© les contributeurs d’OpenStreetMap · ODbL 1.0',furniture:[],course:[]};
  const photos=data.refs.concat(existsSync(join(dir,'refs/third/REGISTER.json'))?read('refs/third/REGISTER').photos:[]);
  // Photo keys are linked to the very same versioned site that supplies
  // the footprint. An estimate never becomes an observed dimension.
  audit.models=({
    etoile:[['w226413508','W90150986 Depart Triomphe Paix Resistance','figure poses, folds, depth, upper relief and frieze profiles']],
    opera:[['w54667456','G OS','loggia depth, arch and column sections, medallions, figures, ribs, stage roof'],
      ['w227762241','VC V1 V9','ribbon relief strokes, shaft taper, bronze tone and statue proportions']],
    iles:[['w201611261','ND-S ND-W ND-E Notre2025 Spire2025 West2025','roof pitches, buttresses, rose tracery, tower openings, spire galleries and finials'],
      ['r536982','CON-N CON-NE','tower radii, window spacing, roof and lantern heights'],
      ['r284089','HV-S HV-S2 HV-W','repeated bays, projecting wings, dormers, chimney and parapet proportions'],
      ['r2449758','Dieu','floor heights, riverfront bays and hipped roof slopes']],
    montmartre:[['w77780940','CBlute','platform, rotor angle and 13 m diameter, timber and roof'],
      ['w307906882','CRadet','sail angle and 11 m diameter, timber and roof on mapped host'],
      ['w23762981','Sacree','ground offset, drum and rib profiles, intervening roof heights and sight lines']],
    invalides:[['w227662017','W33956121 W81661201 W5531204','drums, rib and lantern profiles, portico and finial'],
      ['r1463538','W108273710 W25614885','north court arch, cornices, window depths and dormers'],
      ['w5013364','Eiffel','visible lattice and upper deck thicknesses, antenna, intervening roofs and sight lines']],
  })[id].map(([key,keys,estimated])=>{
    const version=monuments.find(b=>b.id===key)?.version??elements.find(o=>o.type[0]+o.id===key)?.version;
    const observed=keys.split(' ');
    assert(version&&observed.every(k=>photos.some(p=>p.key===k)),'unbound study '+key);
    return {id:key,version,observed,estimated};
  });
  audit.estimated='All model dimensions, repetitions, colours and profiles beyond the mapped and photographed records are approximations. Furniture orientation and appearance are estimated. Spectators belong to the race.';
  const houses=[...buildings,...monuments];
  audit.distant=buildings.filter(b=>b.near!==undefined&&b.plain?.startsWith('Distant outline'))
    .map(({id,version,source,height,levels})=>({id,version,source,height,levels}));
  if(id==='iles'){
    const hospital=elements.find(o=>o.type==='relation'&&o.id===2449758);
    const parts=hospital.members.filter(o=>o.type==='way').sort((a,b)=>b.role.localeCompare(a.role));
    const rings=parts.map(({ref,role})=>{
      const way=ways.get(ref),ring=way.nodes.map(k=>pos.get(k));
      if(area(ring)>0!==(role==='outer'))ring.reverse();
      checkRing(ring,role==='inner');
      return ring;
    });
    const building={footprint:rings[0],holes:rings.slice(1)};
    assert(allowed(hospital)&&parts.filter(o=>o.role==='outer').length===1&&rings.length===12);
    for(const h of houses)if(close(bounds(rings[0]),bounds(h.footprint)))assert(!overlaps(building,h),'hospital overlap '+h.id);
    houses.push(building);
    site.hospital=rings.map(r=>r.slice(1));
    audit.hospital=[['r'+hospital.id,hospital.version],...parts.map(({ref})=>['w'+ref,ways.get(ref).version])];
    site.quays=street.retainingWalls.map(w=>[w.top.value,w.bottom.value,...w.points.map(round)]);
    site.decks=street.bridges.map(b=>({
      outline:b.deck.points.map(round),
      openings:b.geometry.openings.map(({offset,width,springZ,crownZ})=>[offset,width,springZ,crownZ]),
      height:b.geometry.parapetHeightM,
    }));
  }
  if(id==='opera'){
    site.vendome=[];
    for(const b of buildingsOf(data))for(const f of b.faces??[])if(f.evidence.some(k=>/^V(\d|W)/.test(k))){
      site.vendome.push({a:round(b.footprint[f.edge+1]),b:round(b.footprint[f.edge]),bays:f.bays,widths:f.openings,
        levels:f.levels,dormers:f.dormers,central:f.evidence.includes('V20')||f.evidence.includes('V8')});
      audit.models.push({id:b.id,version:b.version,edge:f.edge,observed:f.evidence,estimated:'arch profiles, projection of pilasters and cornices'});
    }
  }
  const paths=edges(route.points);
  const obstacles=[...houses,...paved(route.points).map(footprint=>({footprint}))].map(h=>({h,box:bounds(h.footprint),walls:edges(h.footprint)}));
  const existing=objectsOf(data),seen=new Set(existing.map(o=>o.id));
  const taken=existing.map(o=>[o.at,radius[['tree','lamp','bench','bollard','signal','column','fence','gate'].indexOf(o.kind)]]);
  const free=(p,r,behind)=>!obstacles.some(({h,box,walls})=>close(box,[...p,...p],r+.3)&&(contains(h,p)||walls.some(([a,b])=>gap(p,a,b)<r+.3)))
    &&!taken.some(([q,d])=>q!==behind&&d&&distance(p,q)<r+d+.12);
  site.objects=[];
  for(const o of elements){
    const key=o.type[0]+o.id,t=o.tags??{},model=kind(t);
    if(!model||seen.has(key)||!allowed(o))continue;
    let p=pos.get(o.id),front;
    if(o.type!=='node'){
      if(o.type!=='way'||o.nodes[0]!==o.nodes.at(-1)||(t.building&&model!==8)||!o.nodes.every(k=>pos.has(k)))continue;
      const ring=o.nodes.map(k=>pos.get(k)),[x,z,u,v]=bounds(ring);
      p=round([(x+u)/2,(z+v)/2]);
      if(!contains({footprint:ring},p))continue;
      if(model===8){
        // Standalone kiosk polygons only. The obstacle test below excludes
        // those already in the parcel stream, even with a different ID.
        if(ring.some(q=>distance(p,q)>4))continue;
        front=edges(ring).reduce((best,line)=>distance(...line)>distance(...best)?line:best);
      }
    }
    if(!p)continue;
    const [a,b]=paths.reduce((best,line)=>gap(p,...line)<gap(p,...best)?line:best);
    if(gap(p,a,b)>(model===8?60:32)||!free(p,radius[model]))continue;
    const [u,v]=front??[a,b];
    const flip=front?side(u,v,mix(a,b,project(p,a,b)))<0:side(a,b,p)>0;
    const angle=Math.round(Math.atan2(v[1]-u[1],v[0]-u[0])*180/Math.PI)+(flip?180:0);
    site.objects.push([...p,model,angle]);
    audit.furniture.push({id:key,version:o.version,model,at:p,angle});
    seen.add(key);
    taken.push([p,radius[model]]);
  }
  // Temporary spectators on the closed side of a race barrier, never a POI.
  for(const gate of existing.filter(o=>o.kind==='gate')){
    const nearest=paths.reduce((best,line)=>gap(gate.at,...line)<gap(gate.at,...best)?line:best);
    const i=paths.indexOf(nearest),before=paths.at(i-1)[0],after=paths[(i+1)%paths.length][1];
    if(distance(gate.at,route.points[route.start])>95&&
       Math.abs(side(before,nearest[0],after))/(distance(before,nearest[0])*distance(nearest[0],after))<.4)continue;
    const a=gate.angle*Math.PI/180;
    for(let i=-2;i<=2;i++){
      const p=round([gate.at[0]+Math.sin(a)*.93+i*Math.cos(a)*.91,gate.at[1]-Math.cos(a)*.93+i*Math.sin(a)*.91]);
      if(!free(p,.34,gate.at))continue;
      site.objects.push([...p,14,gate.angle]);
      audit.course.push({at:p,gate:gate.at});
      taken.push([p,.34]);
    }
  }
  if(id==='montmartre'||id==='invalides'){
    const hill=id==='montmartre',target=hill?[604.3,-93.8]:[-1320.76,26.65];
    const parts=hill?[23762981,226727321,226727323,226727324,226727325,226727333,226727335,226727336,226727337,226727338,226727339,226727341,226727342]:[5013364];
    audit.skyline=parts.map(i=>['w'+i,ways.get(i).version]);
    if(hill)site.basilica=ways.get(parts[0]).nodes.slice(1).map(k=>pos.get(k));
    const road=rotate(route);road.push(road[0]);
    const routeEdges=edges(road);
    function ground(p){
      const [a,b]=routeEdges.reduce((a,b)=>gap(p,...b)<gap(p,...a)?b:a);
      return (a[3]??0)+project(p,a,b)*((b[3]??0)-(a[3]??0));
    }
    const roofs=[],screen=[];
    for(const o of ways.values()){
      const t=o.tags??{};
      if(!t.building||!o.nodes.every(k=>pos.has(k))||parts.includes(o.id))continue;
      const p=o.nodes.map(k=>pos.get(k));
      if(!hill&&bounds(p)[0]>-40)continue;
      const h=+t.height||+t['building:levels']*3.4+3||24;
      const y=hill?Math.max(ground(p[0]),Math.min(39,22+(p[0][0]-220)*.05)):0;
      for(const [a,b] of edges(p))roofs.push([a,b,y+h]);
      if(hill&&bounds(p)[0]>415&&bounds(p)[2]<586&&bounds(p)[1]>-176&&bounds(p)[3]<12&&!houses.some(b=>b.id==='w'+o.id)){
        screen.push({o,footprint:p,y,h});
      }
    }
    for(const h of houses)for(const [a,b] of edges(h.footprint))roofs.push([a,b,ground(a)+h.height]);
    // Lowest visible elevation along a ray from the driver's eye. Use the
    // highest obstruction, including map buildings beyond the render strip.
    audit.rays=[];
    let s=0;
    for(const [a,b] of routeEdges){
      const length=distance(a,b);
      for(let j=Math.ceil(s);j<s+length;j++){
        if(hill?(j<460||j>1020):(j<815||j>990))continue;
        const p=mix(a,b,(j-s)/length),y=ground(p)+1.4;
        let low=0;
        for(const [u,v,h] of roofs)if(crosses(u,v,p,target)){
          const left=side(u,v,p),f=left/(left-side(u,v,target));
          low=Math.max(low,y+(h+1-y)/f);
        }
        audit.rays.push([j,...round(p),Math.ceil(low)]);
      }
      s+=length;
    }
    const clear=audit.rays.filter(r=>r[3]<(hill?108:270));
    const spans=[];
    for(const [s] of clear)if(spans.length&&spans.at(-1)[1]===s-1)spans.at(-1)[1]=s;else spans.push([s,s]);
    console.log(id,'skyline ranges',spans);
    site.spans=spans;
    if(hill){
      // Retain the mapped street walls between the sight-line gaps and
      // the hill, including the foreground occluders outside the race strip.
      const origins=spans.map(([s])=>clear.find(r=>r[0]===s).slice(1,3));
      const blocks=screen.filter(b=>edges(b.footprint).some(([a,b])=>distance(a,b)>2.4&&origins.some(p=>
        side(p,target,a)*side(p,target,b)<=0||Math.min(Math.abs(side(p,target,a)),Math.abs(side(p,target,b)))<distance(p,target)*19)));
      audit.screen=blocks.map(({o,y,h})=>({id:'w'+o.id,version:o.version,ground:y,height:h,
        origin:o.tags.height?'mapped':o.tags['building:levels']?'estimated from levels':'estimated'}));
      // Normalise both neighbours before comparing their shared edges.
      for(const {footprint} of blocks){
        if(area(footprint)<0)footprint.reverse();
        checkRing(footprint);
      }
      site.screen=blocks.map(({o,footprint,y,h})=>{
        for(const b of blocks)if(b.o!==o&&close(bounds(footprint),bounds(b.footprint)))
          assert(!overlaps({footprint},b),'overlapping skyline outlines '+o.id+' and '+b.o.id);
        return {ring:footprint.slice(1),base:Math.round(y*10)/10,height:h,
          floors:Number(o.tags['building:levels'])||0,ordinary:o.tags.building==='yes'};
      });
    }
  }
  for(const [path,records,space] of [[join(dir,'proof/sites.json'),audit,2],['src/games/degringolade/parts/streets/data/'+id+'Sites.json',site,0]]){
    const text=JSON.stringify(records,null,space)+'\n';
    if(verify)assert(readFileSync(path,'utf8')===text,'stale sites '+path);
    else writeFileSync(path,text);
  }
  console.log(id,site.objects.reduce((a,[,,i])=>({...a,[i]:(a[i]??0)+1}),{}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  for(const dir of process.argv.slice(2))await extract(resolve(dir));
