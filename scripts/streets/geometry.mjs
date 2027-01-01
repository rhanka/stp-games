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
