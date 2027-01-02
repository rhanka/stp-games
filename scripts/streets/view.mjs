// Offline driver studies use the production street builder, cache and WebGL renderer.
import { SceneRenderer } from '../../src/gl3d/renderer';
import { MODEL_FLOATS } from '../../src/cities/engine';
import { Mason } from '../../src/cities/mason';
import { orbit,perspective } from '../../src/gl3d/matrix';
import { testTheme } from '../../src/core/testing';
import { buildTrack, placeAt, sideAt } from '../../src/games/degringolade/track';
import { createWorld } from '../../src/games/degringolade/world';
import { streets } from '../../src/games/degringolade/parts/streets/part';
import { assemble,unpack } from '../../src/games/degringolade/parts/streets/layout';
import { building,neighbours } from '../../src/games/degringolade/parts/streets/building';
import { id, sections, sites } from 'review-data';

const packet=assemble(sections);
export const ready=sites.prepare?.();

// Compare the actual browser vertex buffers, including the canvas atlas.
// Only the two UV coordinates on ordinary envelopes may differ.
export function compare(){
  const {houses}=unpack(packet);
  houses.push(...(sites.distant??[]));
  const tops=neighbours(houses,houses.map(b=>b.base??0));
  let changed=0,documented=0;
  for(const house of houses){
    if(house.fronts)documented+=house.fronts.length;
    const model=mode=>{
      const m=new Mason();
      building({m,detail:3},house,house.base??0,tops,0,mode);
      return m.model();
    };
    const a=model('A'),b=model('B');
    if(a.indices.length!==b.indices.length||a.indices.some((n,i)=>n!==b.indices[i]))throw Error('changed topology');
    const left=new Uint32Array(a.vertices.buffer),right=new Uint32Array(b.vertices.buffer);
    if(left.length!==right.length)throw Error('changed vertex count');
    let alternate=false;
    for(let i=0;i<left.length;i++)if(left[i]!==right[i]){
      if(!house.ordinary||house.fronts||i%MODEL_FLOATS!==8)throw Error('changed survey or geometry');
      alternate=true;
    }
    if(alternate)changed++;
  }
  if(!changed||!documented)throw Error('missing façade treatment');
  return {documented,changed};
}
const setup=mode=>{
  const part=streets('paris-'+id,packet,mode,sites);
  const track=buildTrack(part.circuit);
  return {track,world:createWorld(part,track)};
};
const modes={A:setup('A'),B:setup('B')};
export const length=modes.A.track.length;
const width=480,height=640;
const canvas=document.createElement('canvas');
canvas.width=width;
canvas.height=height;
const gl=canvas.getContext('webgl2',{alpha:false,preserveDrawingBuffer:true,antialias:true});
gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
const renderer=new SceneRenderer(gl,{view:{width,height},theme:testTheme,reducedMotion:false,level:'high'});

// Turn the driver's head towards a mapped landmark without shifting the eye.
export function approaches([x,z]){
  const track=modes.A.track;
  const distance=s=>Math.hypot(track.x[s]-x,track.z[s]-z);
  let nearest=0;
  for(let i=1;i<length;i++)if(distance(i)<distance(nearest))nearest=i;
  return [-65,0,65].map(delta=>(nearest+delta+length)%length);
}

export function draw(s,d=0,yaw=0,mode="B",landmark,benchmark=false) {
  const {world,track}=modes[mode];
  if(Math.abs(d)>sideAt(track,s,Math.sign(d))-1.45)throw Error('camera outside race band at '+s);
  const {x,y,z}=placeAt({},track,s,d);
  const view=new Float32Array(16),projection=new Float32Array(16);
  // Look through the next junction. The eye stays exactly on its station.
  const goal=placeAt({},track,s+17);
  const [u,v]=landmark?.at??[goal.x,goal.z];
  const heading=Math.atan2(u-x,z-v)+yaw*Math.PI/180;
  const distance=Math.hypot(u-x,v-z);
  const pitch=landmark?-Math.atan2(landmark.centre??landmark.height*.46,distance):-.055-Math.atan2(goal.y-y,distance);
  const fov=landmark?.fov??1.34;
  const eye=landmark?.eye??1.4;
  orbit(view,x,y+eye,z,-heading,pitch,0);
  perspective(projection,fov,width/height,.2,1600);
  const look={mood:world.mood,set:mode,whole:true,background:[.69,.82,.94,1],shadows:1,
    stage:{min:[x-43,y-9,z-43],max:[x+43,y+32,z+43]}};
  const camera={views:[{area:{x:0,y:0,width,height},view,projection}]};
  for(let i=0;i<(benchmark?1:18);i++)renderer.record(scene=>{
    scene.begin(camera,look);
    world.draw(scene,{x,z,lookX:Math.sin(heading),lookZ:-Math.cos(heading),wide:.67},s,!benchmark);
  },testTheme,false);
  renderer.draw(width,height,50,{left:0,top:0,scale:1});
  if(benchmark){gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));return}
  if(gl.getError())throw Error('WebGL '+s);
  const out=document.createElement('canvas');
  out.width=width;out.height=height;
  const g=out.getContext('2d');
  g.drawImage(canvas,0,0);
  g.fillStyle='#10222df0';g.fillRect(0,height-28,width,28);
  g.fillStyle='white';g.font='12px sans-serif';
  g.fillText('© les contributeurs d’OpenStreetMap · ODbL 1.0',9,height-10);
  g.textAlign='right';g.fillText(s+' m',width-10,height-10);
  const label=sites.house?"Reliefs · Parties estimées":mode==="A"?"A · Volumes":"B · Fenêtres types, non relevées";
  g.fillStyle='#10222ddd';g.fillRect(10,10,g.measureText(label).width+22,28);
  g.fillStyle='white';g.textAlign='left';g.fillText(label,21,28);
  return {jpg:out.toDataURL('image/jpeg',.94),webp:out.toDataURL('image/webp',.83),x,y,z,eye,heading,pitch,fov,s,mode};
}
