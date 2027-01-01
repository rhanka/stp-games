// Run the production geometry functions, including their actual face winding.
// Vite resolves the same TypeScript imports as the game without writing a bundle.
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {area,distance} from './geometry.mjs';

export async function inspector() {
  const vite=await createServer({configFile:false,cacheDir:'.h2a/streets',appType:'custom',
    server:{middlewareMode:true,watch:null,hmr:false},optimizeDeps:{noDiscovery:true}});
  try {
    const {Mason}=await vite.ssrLoadModule('/src/cities/mason.ts');
    const {MODEL_FLOATS}=await vite.ssrLoadModule('/src/cities/engine.ts');
    const {building,neighbours}=await vite.ssrLoadModule('/src/games/degringolade/parts/streets/building.ts');
    const {piece}=await vite.ssrLoadModule('/src/games/degringolade/parts/streets/monument.ts');
    const {measure}=await vite.ssrLoadModule('/src/games/degringolade/parts/streets/line.ts');

    function inspect({houses,monuments,road}) {
      const tops=neighbours(houses);
      let count=0;
      for(const house of houses){
        const m=new Mason();
        // Test the shell separately so a cornice cannot hide a hole.
        building({m,detail:0},{...house,fronts:undefined},0,tops);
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
    return {inspect,close:()=>vite.close()};
  } catch(e) {
    await vite.close();
    throw e;
  }
}
