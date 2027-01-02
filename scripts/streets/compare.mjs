// Offline WebGL studies. Photos are read by the reviewer only, after a game frame has been exported.
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {chromium} from 'playwright';
import {build} from 'vite';
import {details,studies} from './studies.mjs';

const [,,folder,pass='before',task='views',first='0',last='9999'] = process.argv;
const dir=resolve(folder), read=p=>JSON.parse(readFileSync(p,'utf8')), id=read(join(dir,'route.json')).id;
const out=resolve(dir,'../detail',id,pass), base=pass.startsWith('before'), root='src/games/degringolade';
const driver=task==='driver';
const sections=[];
for(let i=0;existsSync(root+'/parts/streets/data/'+id+i+'.json');i++) sections.push(read(root+'/parts/streets/data/'+id+i+'.json'));
mkdirSync(out,{recursive:true});
const modulePath=p=>'/'+root+'/'+p;
const detail=root+'/detail/', file=detail+'data/'+id+(id==='etoile'?'.ts':'.json');
const result=await build({configFile:false,cacheDir:'.h2a/vite',logLevel:'error',publicDir:false,
  define:{__KART_REVIEW__:'true', __DRIVER_STUDY__:String(driver)},
  plugins:[{name:'private-data',enforce:'pre',resolveId(name){
    if(name==='review-data')return '\0'+name;
  },load(name){
    if(name!=='\0review-data')return;
    const sculpt=!base && existsSync(detail+id+'.ts'), build=!base && existsSync(file);
    return 'import base from "'+modulePath((id==='etoile'?'parts':'review')+'/paris-'+id+'-sites.ts')+'";'+
      (sculpt?'import model from "/'+detail+id+'.ts";':'const model=b=>b;')+
      (build?'import {decorate} from "/'+detail+'stone.ts";import data from "/'+file+'";export const sites=decorate(data,model(base));':'export const sites=model(base);')+
      'export const id='+JSON.stringify(id)+',sections='+JSON.stringify(sections);
  }}],build:{write:false,target:'es2022',lib:{entry:resolve(task==='race'||driver?'scripts/streets/race.mjs':'scripts/streets/view.mjs'),formats:['iife'],name:'Study'}}});
const code=(Array.isArray(result)?result[0]:result).output.find(f=>f.type==='chunk').code;
const browser=await chromium.launch({executablePath:process.env.BROWSER||resolve(process.env.HOME,'.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell'),
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--disable-background-networking','--mute-audio']});
const save=(name,url)=>writeFileSync(join(out,name),Buffer.from(url.split(',')[1],'base64'));
try {
  const page=await browser.newPage({viewport:driver?{width:412,height:900}:{width:480,height:640},deviceScaleFactor:1});
  await page.route(/^https?:/,r=>r.abort());
  // Give the game its normal local inventory without opening a network connection.
  await page.route('https://study.invalid/**',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}));
  await page.goto('https://study.invalid/?paris='+id+(base?'&facade=B':''));
  page.on('pageerror',e=>console.error(e));
  await page.addScriptTag({content:code});
  await page.evaluate(()=>Study.ready);
  const length=await page.evaluate(()=>Study.length);
  if(driver){
    const shots=[];
    for(const s of first.split(',').map(Number)){
      if(!Number.isInteger(s)||s<0||s>=length)throw Error('station outside race');
      const {webp,...camera}=await page.evaluate(s=>Study.photo(s),s);
      save('seat-'+String(s).padStart(4,'0')+'.webp',webp);
      shots.push(camera);
    }
    writeFileSync(join(out,'driver.json'),JSON.stringify({id,pass,length,shots},null,2));
    console.log(id,pass,task,shots.length);
  } else if(task==='speed'||task==='race'){
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:6});
    const times=task==='race'?await page.evaluate(n=>Study.run(n),+first||120):await page.evaluate(({length,frames})=>{
      const ms=[];
      for(let i=-12;i<frames;i++){
        const start=performance.now();
        Study.draw(i<0?0:Math.floor(length*i/frames),0,0,'B',undefined,true);
        if(i>=0)ms.push(performance.now()-start);
      }
      return ms;
    },{length,frames:+first||150});
    const sorted=times.slice().sort((a,b)=>a-b);
    const summary={id,pass,length,method:task==='race'?'Chromium SwiftShader, CPU ×6, 480 × 640, 3D chase view with grid and readPixels, default karts, 12 warmup frames, 100 s or finish':'Chromium SwiftShader, CPU ×6, 480 × 640, single city frame and readPixels, 12 warmup frames, uniform stations, no karts',
      n:times.length,p50:sorted[Math.ceil(times.length*.5)-1],p95:sorted[Math.ceil(times.length*.95)-1]};
    console.log(summary);
    writeFileSync(join(out,task+'.json'),JSON.stringify({...summary,times},null,2));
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
    if(task!=='road')for(const [name,s,at,centre,fov,key,eye=1.4] of [...studies[id],...details[id]??[]])await take(name,s,{at,centre,fov,eye},key);
    writeFileSync(join(out,task+'-'+first+'.json'),JSON.stringify({id,pass,length,shots},null,2));
    console.log(id,pass,task,shots.length);
  }
} finally {await browser.close()}
