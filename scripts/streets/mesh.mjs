// Run the production geometry functions, including their actual face winding.
// Vite resolves the same TypeScript imports as the game without writing a bundle.
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {area,distance,side} from './geometry.mjs';

export async function inspector() {
  const vite=await createServer({configFile:false,cacheDir:'.h2a/streets',appType:'custom',
    server:{middlewareMode:true,watch:null,hmr:false},optimizeDeps:{noDiscovery:true}});
  try {
    const {Mason}=await vite.ssrLoadModule('/src/cities/mason.ts');
    const {MODEL_FLOATS}=await vite.ssrLoadModule('/src/cities/engine.ts');
    const {building,neighbours}=await vite.ssrLoadModule('/src/games/degringolade/parts/streets/building.ts');
    const {piece}=await vite.ssrLoadModule('/src/games/degringolade/parts/streets/monument.ts');
    const {measure,camera}=await vite.ssrLoadModule('/src/games/degringolade/parts/streets/line.ts');
    const {buildTrack}=await vite.ssrLoadModule('/src/games/degringolade/track.ts');
    const {streets}=await vite.ssrLoadModule('/src/games/degringolade/parts/streets/part.ts');
    const {createCity,SHARE}=await vite.ssrLoadModule('/src/cities/city.ts');

    // Look for the road in the models actually selected by the cache.
    // A correctly stored long way can still disappear behind the camera.
    const surface=new WeakMap();
    function asphalt(model){
      if(surface.has(model))return surface.get(model);
      const triangles=[],{vertices,indices}=model;
      const bytes=new Uint8Array(vertices.buffer,vertices.byteOffset,vertices.byteLength);
      const point=i=>[vertices[i*MODEL_FLOATS],vertices[i*MODEL_FLOATS+2]];
      for(let j=0;j<indices.length;j+=3){
        const offset=indices[j]*MODEL_FLOATS*4+20;
        if(bytes[offset]!==96||bytes[offset+1]!==97||bytes[offset+2]!==100)continue;
        const a=point(indices[j]),b=point(indices[j+1]),c=point(indices[j+2]);
        if(Math.abs(side(a,b,c))>.0001)triangles.push([a,b,c]);
      }
      surface.set(model,triangles);
      return triangles;
    }

    async function stream(id,payload){
      const folder=id==='etoile'?'parts':'review';
      const {default:sites}=await vite.ssrLoadModule('/src/games/degringolade/'+folder+'/paris-'+id+'-sites.ts');
      const {place,theme,circuit}=streets('paris-'+id,payload,undefined,sites);
      const path=circuit.path, city=createCity(place,theme,path),peaks={};
      const track=buildTrack(circuit);
      const contains=([a,b,c],eye)=>side(a,b,eye)<=.002&&side(b,c,eye)<=.002&&side(c,a,eye)<=.002;
      // Cover the chase boom, both rails, the grid and podium orbit as well
      // as the centre line. Use submitted triangles, including corner wedges.
      const road=Array.from({length:city.count},(_,i)=>asphalt(city.build(i,0).model)).flat();
      const view=[0,0,0];
      for(let s=0;s<path.length;s++){
        for(const side of [-1,1]){
          const d=side*(circuit.streets.edge(s,side)-1.45);
          for(const angle of [0,Math.PI/2*side,Math.PI]){
            assert.equal(camera(view,track,s,d,d,6.5,angle),view);
            const [x,z]=view;
            assert(road.some(face=>contains(face,[x,z])),'chase camera outside road at '+s+', '+side+', '+angle);
          }
        }
      }
      for(const [level,limit] of Object.entries(SHARE)){
        let triangles=0,calls=0;
        for(let s=0;s<path.length;s+=5)for(const sign of [-1,1]){
          const sight={x:path.x[s],z:path.z[s],lookX:path.wayX[s]*sign,lookZ:path.wayZ[s]*sign,wide:.82};
          const eye=[sight.x,sight.z];
          let count=0,draws=0,grounded=false,halos=0;
          city.draw({level,push(){},pop(){},translate(){},material(){},mesh(m){draws++;count+=m.indices.length/3},halo(){if(!halos++)draws++;count+=2},still(_,get){
            const model=get();
            count+=model.indices.length/3;
            draws++;
            grounded ||= asphalt(model).some(face=>contains(face,eye));
          }},sight,s,false);
          assert(grounded,'missing pavement at '+s+' m on '+level+' direction '+sign);
          triangles=Math.max(triangles,count);
          calls=Math.max(calls,draws);
        }
        assert(triangles<=limit&&calls<=25,level+' city budget '+triangles+' / '+calls);
        peaks[level]=[triangles,calls];
      }
      return peaks;
    }

    function inspect({houses,monuments,road}) {
      const tops=neighbours(houses,houses.map(()=>0));
      let count=0;
      for(const house of houses){
        const m=new Mason();
        // Test the shell separately so a cornice cannot hide a hole.
        building({m,detail:0},{...house,fronts:undefined},0,tops,0);
        const {vertices,indices}=m.model();
        const xyz=i=>vertices.subarray(indices[i]*MODEL_FLOATS,indices[i]*MODEL_FLOATS+3);
        let cursor=0,topArea=0;
        const triangle=()=>{
          const [a,b,c]=[xyz(cursor),xyz(cursor+1),xyz(cursor+2)];
          cursor+=3;
          const [x,y,z]=[0,1,2].map(j=>b[j]-a[j]);
          const [u,v,w]=[0,1,2].map(j=>c[j]-a[j]);
          return [y*w-z*v,z*u-x*w,x*v-y*u];
        };
        for(const ring of house.rings) {
          topArea+=area([...ring,ring[0]]);
          ring.forEach((a,j)=>{
            const b=ring[(j+1)%ring.length];
            const low=tops.get(a+'/'+b)??-.1;
            const eaves=house.height-house.rise;
            for(const [bottom,top] of [[low,eaves],[Math.max(low,eaves),house.height]]) {
              if(top<=bottom)continue;
              const y=Array.from({length:6},(_,i)=>xyz(cursor+i)[1]);
              assert(Math.abs(Math.min(...y)-bottom)<.0001&&Math.abs(Math.max(...y)-top)<.0001,'unanchored wall');
              for(let i=0;i<2;i++){
                const [x,h,z]=triangle();
                assert(h===0&&x*(b[1]-a[1])-z*(b[0]-a[0])>0,'inward triangle');
                assert(Math.abs(Math.hypot(x,z)-distance(a,b)*(top-bottom))<.015,'wall area');
              }
            }
          });
        }
        let sum=0;
        while(cursor<indices.length){
          assert(Math.abs(xyz(cursor)[1]-house.height)<.0001,'roof elevation');
          const [x,y,z]=triangle();
          assert(x===0&&y>=0&&z===0,'reversed cap');
          sum+=y/2;
        }
        assert(Math.abs(sum-topArea)<.05+topArea*.0001,'cap area including courtyards');
        count+=indices.length/3;
      }
      for(const parts of monuments)for(const detail of [1,2]){
        const m=new Mason();
        parts.forEach(o=>piece({m,detail},o,0));
        const {vertices,indices}=m.model();
        assert(indices.length>0,'missing landmark');
        for(let i=0;i<vertices.length;i+=MODEL_FLOATS)assert(vertices.subarray(i,i+3).every(Number.isFinite),'invalid solid');
      }
      const {path,edge,pace}=measure(road);
      for(let i=0;i<path.length;i++) {
        assert(Number.isFinite(path.wayX[i]+path.wayZ[i]+pace[i])&&pace[i]>0,'impassable vertex');
        assert(edge(i,-1)>0&&edge(i,1)>0,'no usable road');
      }
      return {shellTriangles:count,metres:path.length};
    }
    return {inspect,stream,close:()=>vite.close()};
  } catch(e) {
    await vite.close();
    throw e;
  }
}
