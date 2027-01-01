// Closed rings. In east/south coordinates the outside of a positive ring is on the left while walking it.
export const same = (a,b) => a[0] === b[0] && a[1] === b[1];
export const distance = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
export const side = (a,b,p) => (b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
export const edges = ring => ring.slice(1).map((p,i) => [ring[i],p]);
export const area = ring => edges(ring).reduce((a,[p,q]) => a+side([0,0],p,q),0)/2;
export const mix = (a,b,t) => [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];

export function project(p,a,b) {
  const x=b[0]-a[0], z=b[1]-a[1];
  return Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*z)/(x*x+z*z || 1)));
}
export const gap = (p,a,b) => distance(p,mix(a,b,project(p,a,b)));
const sign = x => Math.abs(x)<1e-8 ? 0 : Math.sign(x);
export function crosses(a,b,c,d) {
  return sign(side(a,b,c))*sign(side(a,b,d))<0 && sign(side(c,d,a))*sign(side(c,d,b))<0;
}
export function apart(a,b,c,d) {
  return crosses(a,b,c,d) ? 0 : Math.min(gap(a,c,d),gap(b,c,d),gap(c,a,b),gap(d,a,b));
}
// Boundary is neither inside nor outside. Check the open interiors separately at shared edges.
export function inside(p, ring) {
  let yes=false;
  for(let i=1;i<ring.length;i++){
    const a=ring[i-1], b=ring[i];
    if (gap(p,a,b)<1e-7) return false;
    if ((a[1]>p[1])!==(b[1]>p[1]) && (side(a,b,p)>0)===(b[1]>a[1])) yes=!yes;
  }
  return yes;
}
export const rings = b => [b.footprint,...(b.holes??[])];
export const contains = (b,p) => inside(p,b.footprint) && !b.holes?.some(r=>inside(p,r)||edges(r).some(([a,c])=>gap(p,a,c)<1e-7));
export function overlaps(a,b) {
  const one=rings(a).flatMap(edges), two=rings(b).flatMap(edges);
  const enters=(lines,other)=>lines.some(([p,q])=>contains(other,p)||contains(other,mix(p,q,.5)));
  return one.some(([p,q])=>two.some(([r,s])=>crosses(p,q,r,s) ||
    (gap(mix(p,q,.5),r,s)<1e-7 && sign(side(r,s,p))===0 && (q[0]-p[0])*(s[0]-r[0])+(q[1]-p[1])*(s[1]-r[1])>0))) || enters(one,b)||enters(two,a);
}

export function kerbs(points){
  return edges(points).map(([a,b])=>{
    const left=a[4]??a[2]/2, right=a[2]-left, len=distance(a,b);
    const corner=(p,d)=>[p[0]-(b[1]-a[1])*d/len,p[1]+(b[0]-a[0])*d/len];
    const l=corner(a,-left);
    return [l,corner(b,-left),corner(b,right),corner(a,right),l];
  });
}
export function bounds(ring) {
  const x=ring.map(p=>p[0]), z=ring.map(p=>p[1]);
  return [Math.min(...x),Math.min(...z),Math.max(...x),Math.max(...z)];
}
export const close = ([x,z,X,Z],[u,v,U,V],pad=0)=>x<=U+pad&&u<=X+pad&&z<=V+pad&&v<=Z+pad;


/** The exact polygons drawn by street(), including the wedges at a change
 * of bearing. Internal joints on a subdivided link are collinear. */
export function paved(points) {
  const links=kerbs(points);
  const result=links.slice();
  links.forEach((r,i)=>{
    const next=links[(i+1)%links.length], end=points[i+1].slice(0,2);
    for(const [a,b] of [[r[1],next[0]],[r[2],next[3]]]){
      const wedge=[end,a,b,end], signed=area(wedge);
      if(Math.abs(signed)>1e-6)result.push(signed<0?wedge.reverse():wedge);
    }
  });
  return result;
}

// A barrier faces down the unused branch. The normal to the outgoing segment
// can point into the approach. Check the whole rail before writing a location.
export function gates({route,buildings,monuments}) {
  const sites=[...paved(route.points).map(footprint=>({footprint})),...buildings,...monuments].map(b=>({
    b,box:bounds(b.footprint),walls:rings(b).flatMap(edges),
  }));
  return route.closures.map(({at:i,side,heading})=>{
    const [x,z]=route.points[i],[a,b]=route.points[i+1];
    const normal=Math.atan2(b-z,a-x)+side*Math.PI/2;
    const headingAngle=heading?Math.atan2(heading[1]-z,heading[0]-x):normal;
    const near=sites.filter(o=>close(o.box,[x,z,x,z],45));
    for(const span of [3.26,.18])for(const turn of [0,.35,-.35,.7,-.7,1.2,-1.2,1.57,-1.57,Math.PI]){
      const angle=headingAngle+turn, dx=Math.cos(angle),dz=Math.sin(angle);
      for(let offset=2;offset<=40;offset+=.5) {
        const at=[x+dx*offset,z+dz*offset];
        const p=[at[0]-dz*span,at[1]+dx*span],q=[at[0]+dz*span,at[1]-dx*span];
        const box=bounds([p,q]);
        // Also reserve room for angle and coordinate quantisation.
        if(near.some(o=>close(o.box,box,.6)&&(contains(o.b,at)||o.walls.some(([a,b])=>apart(p,q,a,b)<.6))))continue;
        return {kind:span>1?'gate':'bollard',source:'estimated',at,angle:Math.round(angle*180/Math.PI)+90};
      }
    }
    throw Error('no clear closure at vertex '+i);
  });
}
