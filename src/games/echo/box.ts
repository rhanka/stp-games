import type { BoxKit } from '../../core/box';

export function box({ room, ball, turned, rod }: BoxKit) {
  room({ ground:'#4e8091', eye:[0,3.6,4.6], at:[0,0.67,0] });
  const slate = '#203b52', sun = '#ffbd48';
  for (const r of [0.87,1.1]) turned([0,0,0],[[r+0.05,0],[r+0.02,0.05],[r,0],[r+0.05,0]],sun);
  ball([-0.86,0.25,0.25],[0.76,0.51,0.84],slate);
  ball([0.82,0.26,0.54],[0.86,0.54,0.86],'#659252');
  ball([0,0.81,0],[1.52,1.04,1.38],{color:sun,glow:0.2});
  ball([0,1.13,0.52],0.2,slate);
  for (let i=0;i<8;i++) {
    const x = Math.cos(i*Math.PI/4), y = Math.sin(i*Math.PI/4);
    rod([0.29*x,1.1+0.2*y,0.48-0.2*y],[0.43*x,1.06+0.29*y,0.44-0.29*y],0.04,slate);
  }
}
