// Compile and exercise the offline owner review from the five local proof sets.
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const root=resolve(process.argv[2]);
const template=readFileSync(new URL('page.html',import.meta.url),'utf8');
const read=file=>JSON.parse(readFileSync(file,'utf8'));
const selections=[
  ['etoile','Étoile',['arc','depart','triomphe',450,1050,1800],
    'Les quatre groupes sculptés de l’Arc ont été étudiés séparément. Les volumes des personnages, leurs gestes et la profondeur des reliefs restent approximatifs. Le sol est plat. Les largeurs et les bordures sont estimées. Le fond de certaines avenues reste hors du relevé.'],
  ['opera','Opéra et Vendôme',['garnier','loggia','colonne','vendome',1650,1950],
    'Les photos guident le dessin des sept travées du palais Garnier et des façades de la place Vendôme. La profondeur de la loggia, les dorures et les sculptures sont approximatives. La frise en spirale de la colonne évoque le relief du bronze. Les scènes ne sont pas reproduites. La pente est laissée à zéro.'],
  ['iles','Les Îles',['notre-dame','conciergerie','ville','dieu','tours','michel'],
    'Les tours et la flèche de Notre-Dame suivent des photos prises en 2025. Les roses, les couronnements, les hauteurs des ailes de l’Hôtel-Dieu et les décors des façades sont simplifiés. Le niveau de la Seine, les reflets, la hauteur des parapets et 38 largeurs de voie sur 40 sont estimés. Les karts braquent davantage dans trois virages serrés.'],
  ['montmartre','Montmartre',['blute','radet','sacre-coeur',150,900,1350],
    'Le profil lissé de Copernicus donne environ 34 m de dénivelé. Les largeurs, les hauteurs des immeubles, l’orientation et la portée des ailes des moulins sont estimées. Le jeu montre le Sacré-Cœur dans de brèves trouées calculées au-dessus des toits. La végétation et les hauteurs réelles peuvent changer cette vue.'],
  ['invalides','Invalides',['dome','cour','eiffel','vauban',450,1200],
    'Les nervures du Dôme, le lanternon et les ailes de la cour sont simplifiés. Le sol est plat. Les largeurs utiles et les hauteurs manquantes sont estimées. La visibilité de la tour Eiffel à l’horizon dépend des toitures et des arbres. Deux tronçons de la place Vauban sont parcourus à contresens.'],
];
const names={
  arc:'Arc de Triomphe',depart:'Le Départ des volontaires',triomphe:'Le Triomphe de 1810',resistance:'La Résistance',paix:'La Paix',
  garnier:'Palais Garnier',loggia:'La loggia de l’Opéra',colonne:'Colonne Vendôme',vendome:'Place Vendôme',
  'notre-dame':'Notre-Dame de Paris',fleche:'La flèche restaurée',tours:'Les tours de Notre-Dame',
  conciergerie:'La Conciergerie',ville:'Hôtel de Ville',dieu:'Hôtel-Dieu',change:'La Seine au pont au Change',
  marie:'Pont Marie',tournelle:'Pont de la Tournelle',michel:'La Seine au pont Saint-Michel',seine:'Depuis le pont de la Tournelle',
  blute:'Moulin de la Blute-Fin',radet:'Moulin Radet','sacre-coeur':'Sacré-Cœur',butte:'Sacré-Cœur',
  dome:'Dôme des Invalides',cour:'Cour des Invalides',eiffel:'Tour Eiffel à l’horizon',vauban:'Place Vauban',
};
function collect([id,name,best,note]){
  const dir=join(root,id), proof=join(dir,'proof');
  const {points,ways,start}=read(join(dir,'route.json'));
  const {shots,length}=read(join(proof,'views.json'));
  const labels=[],at=[0];
  for(let i=0;i<points.length-1;i++){
    const k=(start+i)%(points.length-1);
    const [x,z]=points[k],[u,v]=points[k+1];
    at.push(at[i]+Math.hypot(u-x,v-z));
    labels.push(ways.find(w=>w.from<=k&&k<w.to).name);
  }
  const location=s=>({s,street:labels[at.findIndex(d=>d>s*at.at(-1)/length)-1]||name});
  const file=shot=>join(proof,shot.name+'.jpg');
  const series=shots.filter(p=>/^\d+$/.test(p.name));
  assert.deepEqual(series.map(f=>f.s),Array.from({length:Math.ceil(length/150)},(_,i)=>150*i));
  assert(series.every(p=>p.mode==='B'));
  assert.equal(new Set(best).size,6);
  const views=best.map(key=>{
    const shot=typeof key==='number'?series.find(p=>p.s===key):shots.find(p=>p.name===key);
    assert(shot?.mode==='B',id+' missing view '+key);
    return {...location(shot.s),label:names[key],zoom:shot.fov<1.2,high:shot.eye>1.4,image:file(shot)};
  });
  const pairs=shots.filter(p=>p.name.startsWith('A-')).map(a=>{
    const b=shots.find(p=>p.name==='B-'+a.s);
    assert(a.mode==='A'&&b.mode==='B');
    for(const k of ['s','heading','pitch','x','y','z'])assert.equal(a[k],b[k]);
    return {...location(a.s),images:[file(a),file(b)]};
  });
  assert.equal(new Set(pairs.map(p=>p.s)).size,3);
  console.log(name,series.length,'frames',views.map(p=>p.street+' '+p.s).join(' · '));
  return {id,name,length,note,plan:join(dir,'plan.png'),views,pairs};
}

const sources=selections.map(collect);
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER||resolve(process.env.HOME,'.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell')});
try{
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,locale:'fr-FR'});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.route(/^https?:/,r=>{errors.push(r.request().url());return r.abort()});
  const encode=async(path,quality,width)=>{
    const png=path.endsWith('.png');
    const src='data:image/'+(png?'png':'jpeg')+';base64,'+readFileSync(path).toString('base64');
    const url=await page.evaluate(async ({src,quality,width})=>{
      const img=new Image();
      img.src=src;
      await img.decode();
      const canvas=document.createElement('canvas');
      canvas.width=Math.min(width,img.width);
      canvas.height=Math.round(canvas.width*img.height/img.width);
      const g=canvas.getContext('2d');
      g.imageSmoothingQuality='high';
      g.drawImage(img,0,0,canvas.width,canvas.height);
      return canvas.toDataURL('image/webp',quality);
    },{src,quality,width});
    assert(url.startsWith('data:image/webp;base64,'));
    return url;
  };
  for(const c of sources)c.plan=await encode(c.plan,.88,680);
  let html;
  for(const [q,w] of [[.83,480],[.76,480],[.69,480],[.65,448],[.6,416]]){
    const circuits=structuredClone(sources);
    for(const c of circuits){
      for(const v of c.views)v.image=await encode(v.image,q,w);
      for(const p of c.pairs)for(const i of [0,1])p.images[i]=await encode(p.images[i],q,w);
    }
    html=template.replace('/* DATA */[]',()=>JSON.stringify(circuits).replaceAll('<','\\u003c'));
    const size=Buffer.byteLength(html);
    console.log('WebP',w,q,size,'bytes');
    if(size<2_000_000)break;
  }
  assert(Buffer.byteLength(html)<2_000_000);
  assert.equal(html.match(/data:image\/webp;base64,/g).length,65);
  const out=join(root,'page');
  mkdirSync(out,{recursive:true});
  const target=join(out,'index.html');
  writeFileSync(target,html);
  await page.goto(pathToFileURL(target).href);
  // Test the delivered file, including a decoded pair comparison that
  // excludes the two labels above the image and the footer below it.
  for(const width of [320,346,390,412]){
    await page.setViewportSize({width,height:844});
    const count=await page.evaluate(async ()=>{
      const validate=async()=>{
        await photo.decode();
        if(document.documentElement.scrollWidth>innerWidth)throw Error('horizontal overflow');
        for(const b of document.querySelectorAll('button,select,summary,a')){
          const {width,height}=b.getBoundingClientRect();
          if(width&&Math.min(width,height)<48)throw Error('undersized control '+b.outerHTML.slice(0,72)+' '+width+' '+height);
        }
      };
      for(const d of document.querySelectorAll('details')){
        d.open=true;await validate();d.open=false;
      }
      const nav=document.querySelector('nav').children;
      let count=0;
      for(let i=0;i<course.length;i++){
        course.selectedIndex=i;course.dispatchEvent(new Event('change'));
        nav[0].click();
        for(const b of strip.children){b.click();await validate();count++}
        nav[1].click();await validate();count++;
        nav[2].click();
        const g=document.createElement('canvas').getContext('2d');
        g.canvas.height=275;
        for(const b of strip.children){
          b.click();
          const pixels=[];
          for(const toggle of modes.children){
            toggle.click();await validate();count++;
            if(innerWidth===390){
              g.drawImage(photo,0,50,photo.naturalWidth,photo.naturalHeight-90,0,0,240,275);
              pixels.push(g.getImageData(0,0,240,275).data);
            }
          }
          if(pixels.length&&pixels[0].filter((v,j)=>Math.abs(v-pixels[1][j])>16).length<600)throw Error('pair too similar '+i+' '+b.textContent);
        }
      }
      return count;
    });
    assert.equal(count,65);
    console.log('offline',width,count,'views and controls OK');
  }
  assert.deepEqual(errors,[]);
  if(process.env.STREET_SCREENSHOTS){
    await page.reload();
    for(let i=0;i<3;i++){
      await page.locator('nav button').nth(i).click();
      await page.locator('#photo').evaluate(img=>img.decode());
      await page.screenshot({path:join(process.env.STREET_SCREENSHOTS,'page-'+i+'.png')});
    }
  }
}finally{await browser.close()}
