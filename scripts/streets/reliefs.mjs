// Make a compact, three-bit stone relief study from each credited view.
// These are tonal samples, not measured depths. The renderer gives the
// broad sculptural masses thickness and uses the fine samples for shade.
import {chromium} from 'playwright';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const dir=resolve(process.argv[2],'refs/third');
const {photos}=JSON.parse(readFileSync(join(dir,'REGISTER.json')));
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER||resolve(process.env.HOME,'.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell')});
try{
  const page=await browser.newPage();
  const records=[];
  for(const [key,...crop] of [['Triomphe',36,33,443,594],['Depart',22,57,442,534],['Resistance',26,15,446,624],['Paix',38,32,420,608]]){
    const {file,author,address,licence,sha256}=photos.find(p=>p.key===key);
    const bytes=readFileSync(join(dir,file));
    assert.equal(createHash('sha256').update(bytes).digest('hex'),sha256);
    const values=await page.evaluate(async ([src,crop])=>{
      const image=new Image();
      image.src=src;await image.decode();
      const canvas=document.createElement('canvas');
      canvas.width=64;canvas.height=80;
      const g=canvas.getContext('2d');
      g.imageSmoothingQuality='high';
      g.drawImage(image,...crop,0,0,64,80);
      const raw=g.getImageData(0,0,64,80).data;
      const pixels=Array.from({length:5120},(_,i)=>(raw[4*i]+2*raw[4*i+1]+raw[4*i+2])/4);
      const sorted=pixels.slice().sort((a,b)=>a-b);
      const lo=sorted[192],hi=sorted[4950];
      return pixels.map(v=>Math.round(7*Math.min(1,Math.max(0,(v-lo)/(hi-lo)))));
    },['data:image/jpeg;base64,'+bytes.toString('base64'),crop]);
    let samples='';
    for(let i=0;i<values.length;i+=2)samples+=String.fromCharCode(48+values[i]*8+values[i+1]);
    records.push({author,address,licence,
      terms:licence==='CC BY 2.0'?'https://creativecommons.org/licenses/by/2.0/':
        licence==='CC BY-SA 3.0'?'https://creativecommons.org/licenses/by-sa/3.0/':undefined,
      adaptation:'Crop, resampling and tone reduction. CC BY-SA 3.0 https://creativecommons.org/licenses/by-sa/3.0/',
      samples});
  }
  writeFileSync('src/games/degringolade/parts/streets/reliefs.json',JSON.stringify(records)+'\n');
}finally{await browser.close()}
