// Offline driver studies use the production part, ordinary cache and WebGL renderer.
import { SceneRenderer } from '../../src/gl3d/renderer';
import { orbit,perspective } from '../../src/gl3d/matrix';
import { testTheme } from '../../src/core/testing';
import { buildTrack, placeAt } from '../../src/games/degringolade/track';
import { createWorld } from '../../src/games/degringolade/world';
import part from 'review-part';

const track=buildTrack(part.circuit);
export const length=track.length;
const width=412,height=915;
const world=createWorld(part,track);
const canvas=document.createElement('canvas');
canvas.width=width;
canvas.height=height;
const gl=canvas.getContext('webgl2',{alpha:false,preserveDrawingBuffer:true,antialias:true});
gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
const renderer=new SceneRenderer(gl,{view:{width,height},theme:testTheme,reducedMotion:false,level:'high'});

export function draw(s,d=0,yaw=0) {
  const {x,y,z,wayX,wayZ}=placeAt({},track,s,d);
  const view=new Float32Array(16),projection=new Float32Array(16);
  const heading=Math.atan2(wayX,-wayZ)+yaw*Math.PI/180;
  orbit(view,x,y+1.12,z,-heading,-.024,0);
  perspective(projection,1.38,width/height,.18,1600);
  const look={mood:world.mood,set:'review',whole:true,background:[.69,.82,.94,1],shadows:1,
    stage:{min:[x-46,y-8,z-46],max:[x+46,y+32,z+46]}};
  const camera={views:[{area:{x:0,y:0,width,height},view,projection}]};
  for(let i=0;i<14;i++)renderer.record(scene=>{
    scene.begin(camera,look);
    world.draw(scene,{x,z,lookX:Math.sin(heading),lookZ:-Math.cos(heading),wide:.42},s,true);
  },testTheme,false);
  renderer.draw(width,height,50,{left:0,top:0,scale:1});
  if(gl.getError())throw Error('WebGL '+s);
  const out=document.createElement('canvas');
  out.width=width;out.height=height;
  const g=out.getContext('2d');
  g.drawImage(canvas,0,0);
  g.fillStyle='#10222dda';g.fillRect(0,height-25,width,25);
  g.fillStyle='white';g.font='12px sans-serif';
  g.fillText('© les contributeurs d’OpenStreetMap · ODbL 1.0',10,height-9);
  g.textAlign='right';g.fillText(s+' m',width-10,height-9);
  return out.toDataURL('image/jpeg',.95);
}
