import { resolve,join } from 'node:path';
import { mkdirSync,readFileSync,writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { build } from 'vite';

const dir=resolve(process.argv[2]), data=JSON.parse(readFileSync(join(dir,'route.json')));
const out=join(dir,'proof');
mkdirSync(out,{recursive:true});
const result=await build({configFile:false,cacheDir:'.h2a/vite',logLevel:'error',publicDir:false,
  resolve:{alias:{'review-part':resolve('src/games/degringolade/parts/paris-'+data.id+'.ts')}},
  build:{write:false,target:'es2022',lib:{entry:resolve('scripts/streets/view.mjs'),formats:['iife'],name:'Study'}}});
const code=(Array.isArray(result)?result[0]:result).output.find(f=>f.type==='chunk').code;
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER||resolve(process.env.HOME,'.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell'),
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--disable-background-networking','--mute-audio']});
const save=(path,url)=>writeFileSync(path,Buffer.from(url.split(',')[1],'base64'));
try{
  const page=await browser.newPage({viewport:{width:412,height:915},deviceScaleFactor:1});
  await page.route(/^https?:/,r=>r.abort());
  page.on('pageerror',error=>console.error(error.message));
  await page.setContent('<style>body{margin:0}</style>'+readFileSync(join(dir,'plan.svg'),'utf8'));
  await page.screenshot({path:join(dir,'plan.png')});
  await page.setContent('<html></html>');
  const registry=JSON.parse(readFileSync(join(dir,'refs/REGISTER.json')));
  for(const entry of registry)if(entry.file?.startsWith('../')){
    const raw=readFileSync(join(dir,'refs',entry.file));
    const copy=await page.evaluate(async uri=>{
      const image=new Image();
      image.src=uri;
      await image.decode();
      const k=Math.min(1,1600/Math.max(image.width,image.height));
      const canvas=document.createElement('canvas');
      canvas.width=Math.round(image.width*k);
      canvas.height=Math.round(image.height*k);
      const g=canvas.getContext('2d');
      g.imageSmoothingQuality='high';
      g.drawImage(image,0,0,canvas.width,canvas.height);
      return canvas.toDataURL('image/jpeg',.89);
    },'data:image/jpeg;base64,'+raw.toString('base64'));
    save(join(dir,'refs',entry.key+'.jpg'),copy);
  }
  await page.addScriptTag({content:code});
  const length=await page.evaluate(()=>Study.length);
  const images=[];
  for(let s=0;s<length;s+=150){
    const jpg=await page.evaluate(s=>Study.draw(s),s);
    images.push(jpg);
    save(join(out,String(s).padStart(4,'0')+'.jpg'),jpg);
  }
  for(const arg of process.argv.slice(3)){
    const args=arg.split(',').map(Number);
    save(join(out,'detail-'+arg+'.jpg'),await page.evaluate(a=>Study.draw(...a),args));
  }
  const sheet=await page.evaluate(async images=>{
    const c=document.createElement('canvas');
    c.width=7*216;c.height=Math.ceil(images.length/7)*480;
    const g=c.getContext('2d');
    g.fillStyle='#1e2835';g.fillRect(0,0,c.width,c.height);
    for(let i=0;i<images.length;i++){
      const img=new Image();
      img.src=images[i];await img.decode();
      g.drawImage(img,(i%7)*216,Math.floor(i/7)*480,214,476);
    }
    return c.toDataURL('image/jpeg',.94);
  },images);
  save(join(out,'sheet.jpg'),sheet);
  console.log(images.length,'frames',length,'m');
}finally{await browser.close()}
