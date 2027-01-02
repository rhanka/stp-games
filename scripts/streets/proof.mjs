import { resolve,join } from 'node:path';
import { existsSync,mkdirSync,readFileSync,writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { build } from 'vite';
import assert from 'node:assert/strict';

const dir=resolve(process.argv[2]), data=JSON.parse(readFileSync(join(dir,'route.json')));
const out=join(dir,'proof'),id=data.id;
mkdirSync(out,{recursive:true});
const sources='src/games/degringolade/parts';
const count=Number(readFileSync(join(sources,'paris-'+id+'.ts'),'utf8').match(/, (\d+)\)/)[1]);
const sections=Array.from({length:count},(_,i)=>JSON.parse(readFileSync(join(sources,'streets/data/'+id+i+'.json'))));
const result=await build({configFile:false,cacheDir:'.h2a/vite',logLevel:'error',publicDir:false,
  plugins:[{name:'study-data',resolveId(name){if(name==='review-data')return '\0'+name},
    load(name){if(name==='\0review-data')return 'export {default as sites} from "/'+sources+'/paris-'+id+'-sites.ts";export const id='+JSON.stringify(id)+', sections='+JSON.stringify(sections)}}],
  build:{write:false,target:'es2022',lib:{entry:resolve('scripts/streets/view.mjs'),formats:['iife'],name:'Study'}}});
const code=(Array.isArray(result)?result[0]:result).output.find(f=>f.type==='chunk').code;
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER||resolve(process.env.HOME,'.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell'),
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--disable-background-networking','--mute-audio']});
const save=(name,url)=>writeFileSync(join(out,name),Buffer.from(url.split(',')[1],'base64'));
const pairs={
  etoile:[[1050,32],[1500,-37],[1800,42]],
  opera:[[150,-36],[900,40],[1350,30]],
  iles:[[150,-42],[1500,-40],[2250,42]],
  montmartre:[[150,38],[900,-24],[1200,33]],
  invalides:[[150,-36],[1200,34],[2100,34]],
};
// Stay over the road. Use the high chase view to see over the parapets
// in river studies. Eye height and vertical field of view go in views.json.
const studies={
  etoile:[
    ['arc',539,[2.51,24.59],21,1,'W90150986'],
    ['depart',552,[18.98,16],10,.37,'Depart'],
    ['triomphe',564,[6.15,42.81],10,.37,'Triomphe'],
    ['resistance',792,[-1.13,6.37],10,.42,'Resistance'],
    ['paix',806,[-13.96,33.18],10,.41,'Paix'],
  ],
  opera:[
    ['garnier',837,[-1.54,-601.63],16,1.05,'G'],
    ['loggia',793,[-1.54,-601.63],13,.86,'OS'],
    ['colonne',1291,[-188,-163.8],18,1.12,'VC'],
    ['vendome',1288,[-242,-135],10,.98,'V3'],
  ],
  iles:[
    ['notre-dame',514,[-78,81],38,1.19,'ND-S'],
    ['fleche',472,[-62.18,89.83],64,.51,'Spire2025'],
    ['tours',608,[-116.86,63.92],34,.64,'West2025'],
    ['conciergerie',1266,[-389,-293],14,.83,'CON-N',3.15],
    ['horloge',1230,[-340,-268],19,1.01,'CON-NE'],
    ['ville',1770,[104,-230],14,1.24,'HV-S'],
    ['dieu',1462,[-113,-168],11,1.06,'Dieu',3.15],
    ['change',1256,[-135,-164],-7,.74,'BR-C',3.15],
    ['marie',2245,[-79,73],-5,.68,'BR-M',3.15],
    ['tournelle',2578,[333.02,395.75],1,.92,'BR-T',3.15],
    ['michel',904,[-91,79],-4,.66,'BR-S',3.15],
    ['seine',2522,[-79,73],-9,.57,'ND-E',3.15],
  ],
  montmartre:[
    ['blute',384,[110.45,-203.07],7,.64,'CBlute'],
    ['radet',459,[169.73,-174.91],7,1.13,'CRadet'],
    ['sacre-coeur',751,[604.3,-93.8],84,.34,'Sacree'],
    ['butte',718,[604.3,-93.8],84,.34,'Sacree'],
    ['coupole',573,[604.3,-93.8],84,.31,'Sacree'],
  ],
  invalides:[
    ['dome',2420,[3.17,386.24],44,.74,'W81661201'],
    ['vauban',2305,[3.17,386.24],42,.84,'W33956121'],
    ['cour',1542,[20.5,154.15],18,.69,'W25614885'],
    ['eiffel',946,[-1320.76,26.65],215,.32,'Eiffel'],
  ],
};
try{
  const page=await browser.newPage({viewport:{width:480,height:640},deviceScaleFactor:1});
  await page.route(/^https?:/,r=>r.abort());
  page.on('pageerror',error=>console.error(error.message));
  page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,300))});
  await page.addScriptTag({content:code});
  await page.evaluate(()=>Study.ready);
  const audit=await page.evaluate(()=>Study.compare());
  const length=await page.evaluate(()=>Study.length);
  const shots=[],frames=[],comparisons=[];
  async function render(name,...args) {
    const {webp,jpg,...shot}=await page.evaluate(args=>Study.draw(...args),args);
    shots.push({name,...shot});
    save(name+'.webp',webp);
    save(name+'.jpg',jpg);
    return jpg;
  }
  for(let s=0;s<length;s+=150)frames.push(await render(String(s).padStart(4,'0'),s));
  for(const [s,yaw] of pairs[id]){
    for(const mode of ['A','B'])comparisons.push(await render(mode+'-'+s,s,0,yaw,mode));
    for(const k of ['x','y','z','heading','pitch','s'])assert.equal(shots.at(-1)[k],shots.at(-2)[k]);
  }
  const sites=JSON.parse(readFileSync(join(dir,'monuments.json')));
  const focus={etoile:'arch',opera:'dome',iles:'box',montmartre:'cone',invalides:'dome'}[id];
  const site=sites.find(b=>b.parts?.some(p=>p.kind===focus));
  if(site){
    const target={height:site.height,at:site.parts.find(p=>p.kind===focus).at};
    const stations=await page.evaluate(at=>Study.approaches(at),target.at);
    for(const [n,s] of stations.entries())await render('landmark-'+n,s,0,0,'B',target);
  }
  for(const arg of process.argv.slice(3))await render('detail-'+arg,...arg.split(',').map(Number));
  const refs=JSON.parse(readFileSync(join(dir,'refs/REGISTER.json')));
  for(const [name,s,at,centre,fov,key,eye=1.4] of studies[id]){
    const jpg=await render(name,s,0,0,'B',{at,centre,fov,eye});
    const ref=refs.find(r=>r.key===key),file=ref?.file??ref?.preview;
    const path=file&&!file.startsWith('../')?join(dir,'refs',file.replace(/^refs\//,'')):join(dir,'refs',key+'.jpg');
    const photo='data:image/jpeg;base64,'+readFileSync(existsSync(path)?path:join(dir,'refs/third',key+'.jpg')).toString('base64');
    Object.assign(shots.at(-1),{key,at,centre});
    const pair=await page.evaluate(async ([photo,jpg,key,name])=>{
      const c=document.createElement('canvas');c.width=970;c.height=670;
      const g=c.getContext('2d');g.fillStyle='#1e2835';g.fillRect(0,0,970,670);
      for(const [i,src] of [photo,jpg].entries()){
        const img=new Image();img.src=src;await img.decode();
        const f=Math.min(480/img.width,640/img.height);
        g.drawImage(img,i*490+(480-f*img.width)/2,(640-f*img.height)/2,f*img.width,f*img.height);
      }
      g.fillStyle='white';g.font='15px sans-serif';g.fillText(key+'    ·    '+name,12,661);
      return c.toDataURL('image/jpeg',.95);
    },[photo,jpg,key,name]);
    save('source-'+name+'.jpg',pair);
  }
  for(const [name,images,cols,w] of [['sheet',frames,4,312],['pairs',comparisons,2,360]]){
    const sheet=await page.evaluate(async ({images,cols,w})=>{
      const c=document.createElement('canvas'),h=w*4/3;
      c.width=cols*w;c.height=Math.ceil(images.length/cols)*h;
      const g=c.getContext('2d');
      g.fillStyle='#1e2835';g.fillRect(0,0,c.width,c.height);
      for(let i=0;i<images.length;i++){
        const img=new Image();
        img.src=images[i];await img.decode();
        g.drawImage(img,(i%cols)*w,Math.floor(i/cols)*h,w-2,h-2);
      }
      return c.toDataURL('image/jpeg',.94);
    },{images,cols,w});
    save(name+'.jpg',sheet);
  }
  const treatments={A:'no openings',B:'typical, not surveyed'};
  writeFileSync(join(out,'views.json'),JSON.stringify({id,length,treatments,audit,shots},null,2)+'\n');
  writeFileSync(join(out,'README.md'),[
    '# '+data.name+' · private driving review','',
    '[Plan](../plan.png) · [Every 150 m](sheet.jpg) · [Three comparisons](pairs.jpg) · [Camera log](views.json) · [Survey](../CHECKS.md)','',
    'The '+frames.length+' numbered views follow the centre of the road at 1.4 m above it. Each portrait is 480 × 640. A pair uses the same position and heading for both treatments. The WebGL views use the game renderer and the packed production sections. The additional landmark studies turn towards a mapped site, even where another building screens it.','',
    'A leaves ordinary buildings closed. B uses typical, not surveyed, windows. In this build '+audit.changed+' envelopes change texture. Photographic elevations and restricted exteriors keep identical buffers.','',
    id==='etoile'?'Use `/?paris=etoile#/jeu/degringolade` to see Étoile in the carousel. Use `&facade=A` before the hash to compare the plain volumes.':
    'Choose a kart and driver at `/?paris='+id+'#/jeu/degringolade` for A, or `/?paris='+id+'&facade=B#/jeu/degringolade` for B. Select the private circuit below Classique.','',
    'Each landmark study records the eye height and lens in views.json. Photographs are credited in refs/REGISTER.json or refs/third/REGISTER.json. See scripts/streets/README.md and the owner page for Arc relief credits.','',
    ...studies[id].map(([name,s,,,,key])=>'- ['+name+' · '+s+' m · '+key+'](source-'+name+'.jpg)'),'',
    '[Site inventory](sites.json) · [Private choice](selection.png) · [Grid](grid.png) · [Race](race.png)','',
    '[© les contributeurs d’OpenStreetMap](https://www.openstreetmap.org/copyright) · [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)',''
  ].join('\n'));
  console.log(id,frames.length,'frames',length,'m',comparisons.length/2,'pairs',audit);
}finally{await browser.close()}
