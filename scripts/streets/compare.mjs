// Offline WebGL studies. Photos are read by the reviewer only, after a game frame has been exported.
import {execFileSync} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {chromium} from 'playwright';
import {build} from 'vite';
import {studies} from './studies.mjs';

const [,,folder,pass='before',task='views',first='0',last='9999'] = process.argv;
const dir=resolve(folder), read=p=>JSON.parse(readFileSync(p,'utf8')), id=read(join(dir,'route.json')).id;
const out=resolve(dir,'../detail',id,pass), base=pass==='before', root='src/games/degringolade';
const sections=[];
for(let i=0;existsSync(root+'/parts/streets/data/'+id+i+'.json');i++) sections.push(read(root+'/parts/streets/data/'+id+i+'.json'));
mkdirSync(out,{recursive:true});
const old='1a73b01ff';
const modulePath=p=>'/'+root+'/'+p;
const detail=root+'/detail/', file=detail+'data/'+id+'.json';
const result=await build({configFile:false,cacheDir:'.h2a/vite',logLevel:'error',publicDir:false,
  plugins:[{name:'private-data',enforce:'pre',resolveId(name){
    if(name==='review-data')return '\0'+name;
    if(base && name.endsWith('/streets/reliefs.json'))return '\0old-reliefs';
  },load(name){
    // Only the old research capture can read the previous, withdrawn Arc model.
    if(base && (name==='\0old-reliefs'||name.endsWith('/paris-etoile-sites.ts'))){
      const json=name==='\0old-reliefs';
      const code=execFileSync('git',['show',old+':'+root+'/parts/'+(json?'streets/reliefs.json':'paris-etoile-sites.ts')],{encoding:'utf8'});
      return json?'export default '+code:code;
    }
    if(name!=='\0review-data')return;
    const sculpt=!base && existsSync(detail+id+'.ts'), build=!base && existsSync(file);
    return 'import base from "'+modulePath('parts/paris-'+id+'-sites.ts')+'";'+
      (sculpt?'import model from "/'+detail+id+'.ts";':'const model=b=>b;')+
      (build?'import {decorate} from "/'+detail+'stone.ts";import data from "/'+file+'";export const sites=decorate(data,model(base));':'export const sites=model(base);')+
      'export const id='+JSON.stringify(id)+',sections='+JSON.stringify(sections);
  }}],build:{write:false,target:'es2022',lib:{entry:resolve('scripts/streets/view.mjs'),formats:['iife'],name:'Study'}}});
const code=(Array.isArray(result)?result[0]:result).output.find(f=>f.type==='chunk').code;
const browser=await chromium.launch({executablePath:process.env.BROWSER||resolve(process.env.HOME,'.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell'),
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--disable-background-networking','--mute-audio']});
const save=(name,url)=>writeFileSync(join(out,name),Buffer.from(url.split(',')[1],'base64'));
try {
  const page=await browser.newPage({viewport:{width:480,height:640},deviceScaleFactor:1});
  await page.route(/^https?:/,r=>r.abort());
  page.on('pageerror',e=>console.error(e));
  await page.addScriptTag({content:code});
  await page.evaluate(()=>Study.ready);
  const length=await page.evaluate(()=>Study.length);
  if(task==='speed'){
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:6});
    const times=await page.evaluate(({length,frames})=>{
      const ms=[];
      for(let i=-12;i<frames;i++){
        const start=performance.now();
        Study.draw(i<0?0:Math.floor(length*i/frames),0,0,'B',undefined,true);
        if(i>=0)ms.push(performance.now()-start);
      }
      return ms;
    },{length,frames:+first||150});
    const sorted=times.slice().sort((a,b)=>a-b);
    const summary={id,pass,length,method:'Chromium SwiftShader, CPU ×6, 480 × 640, single city frame and readPixels, 12 warmup frames, uniform stations, no karts',
      n:times.length,p50:sorted[Math.ceil(times.length*.5)-1],p95:sorted[Math.ceil(times.length*.95)-1]};
    console.log(summary);
    writeFileSync(join(out,'speed.json'),JSON.stringify({...summary,times},null,2));
  } else {
    const shots=[];
    const take=async (name,s,landmark,key,yaw=0)=>{
      if(s<+first||s>=+last)return;
      const {jpg,webp,...camera}=await page.evaluate(args=>Study.draw(...args),[s,0,yaw,'B',landmark]);
      shots.push({name,key,...camera});
      save(name+'.webp',webp);
      save(name+'.jpg',jpg);
    };
    if(task!=='sites')for(let s=0;s<length;s+=50)await take(String(s).padStart(4,'0'),s);
    if(task!=='road')for(const [name,s,at,centre,fov,key,eye=1.4] of studies[id])await take(name,s,{at,centre,fov,eye},key);
    writeFileSync(join(out,task+'-'+first+'.json'),JSON.stringify({id,pass,length,shots},null,2));
    console.log(id,pass,task,shots.length);
  }
} finally {await browser.close()}
