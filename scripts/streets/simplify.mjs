import { gap, same, rings } from './geometry.mjs';

// Keep party-wall vertices and both ends of each documented elevation.
// A replacement chord has to pass every original vertex, including very short returns.
export function simplify(items) {
  const counts=new Map();
  for(const b of items)for(const r of rings(b))for(const v of r.slice(0,-1))counts.set(v+'',(counts.get(v+'')??0)+1);
  return items.map(b=>{
    const faces=b.faces?.map(f=>({...f}));
    function clean(r,outer){
      const out=[];
      const required=new Set(outer?faces?.flatMap(f=>[f.edge,f.edge+1]):[]);
      const short=p=>p.map(v=>Math.round(v*10)/10);
      function span(i,j){
        let worst=.235, index=-1;
        for(let k=i+1;k<j;k++) {
          const d=gap(r[k],r[i],r[j]);
          if(d>worst){worst=d;index=k}
        }
        if(index>=0){span(i,index);span(index,j);return}
        if(outer)for(const f of faces??[])if(f.edge===i)f.edge=out.length;
        if(!out.length||!same(short(out.at(-1)),short(r[i])))out.push(r[i]);
      }
      let start=0;
      for(let i=1;i<r.length;i++)if(required.has(i)||counts.get(r[i]+'')>1||i===r.length-1){
        span(start,i);
        start=i;
      }
      if(out.length&&same(short(out[0]),short(out.at(-1))))out.pop();
      return out.length>=3?[...out,out[0]]:r;
    }
    return {...b,footprint:clean(b.footprint,true),holes:(b.holes??[]).map(r=>clean(r,false)),faces};
  });
}
