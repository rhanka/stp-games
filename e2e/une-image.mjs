// Since the version of try/one-picture: no picture before the size of the canvas is known, one at most in a browser frame, and never an empty canvas on the screen after that.
if(!(await import('node:fs')).existsSync(process.argv[2]+'/index.html')||!(await import('node:fs')).existsSync((process.argv[3]?.includes('/')?process.argv[3]:process.argv[2])+'/index.html')){console.log('no site there: nothing to do');process.exit(1)}
// browser.sh une-image.mjs [old site folder] <site folder> tour | perte | tous-1 | tous-2     the old one is not opened: suite.sh gives it. env SOFT=1: the software renderer of GitHub. PICTURES=<folder>: keeps the pictures
//   tour    pinball, chess in 3D and in 2D, a game of 2D alone: the phone is turned and turned back. What is seen just after, then beside a round that was opened that way; the same finger on the same square
//   perte   the same games: the context is really lost and given back (WEBGL_lose_context), 2D and 3D are changed in the round, the page is hidden, frozen, turned meanwhile, and comes back
//   tous-n  half of the catalogue: each game opened once, its first picture has the right size, and what is seen is not one flat colour
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import {createRequire} from 'node:module';
const D='/home/antoinefa/src/stp-games/.h2a/';
const base=[process.env.CHECKOUT,D+'worktrees/core-light',D+'worktrees/stack',D+'worktrees/pinball-ody'].find(w=>w&&fs.existsSync(w+'/node_modules/@playwright/test'));
const {chromium}=createRequire(base+'/package.json')('@playwright/test');
const words=process.argv.slice(2);if(words[1]&&fs.existsSync(words[1]+'/index.html'))words.shift();const [SITE,WHAT='tour']=words;
const PORT=+(process.env.PORT??4319),site=`http://127.0.0.1:${PORT}/`,root=path.resolve(SITE),SOFT=!!process.env.SOFT,SLOW=SOFT?3:1;
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2'};
const server=http.createServer((q,r)=>{let p=decodeURIComponent(new URL(q.url,site).pathname);if(p.endsWith('/'))p+='index.html';const f=path.join(root,p);if(!f.startsWith(root)||!fs.existsSync(f)){r.writeHead(404);r.end();return;}r.writeHead(200,{'content-type':TYPES[path.extname(f)]??'application/octet-stream','cache-control':'no-store'});r.end(fs.readFileSync(f));});
await new Promise((d,no)=>server.on('error',no).listen(PORT,'127.0.0.1',d));
const began=Date.now();let passed=0,failed=0;const say=(...a)=>console.log(((Date.now()-began)/1000).toFixed(1).padStart(6),...a);
const check=(name,ok,...more)=>{ok?passed++:failed++;say(ok?'ok    ':'FAILED',name,...more);return ok;};
say('version',/<meta name="version" content="([^"]*)"/.exec(fs.readFileSync(SITE+'/index.html','utf8'))?.[1],WHAT);
const browser=await chromium.launch({args:SOFT?[]:['--use-angle=gl-egl','--ignore-gpu-blocklist','--enable-gpu']});const errors=[];
const UP={width:360,height:640},FLAT={width:740,height:360};
const c=await browser.newContext({viewport:UP,deviceScaleFactor:SOFT?1:2,hasTouch:true,isMobile:true,locale:'fr-FR',reducedMotion:'reduce',serviceWorkers:'block'});
// What the screen shows at the end of each browser frame: a canvas that has changed its size, or has never been drawn, is empty.
await c.addInitScript(()=>{
 let seed=2026;const real=crypto.getRandomValues.bind(crypto);crypto.getRandomValues=a=>{if(a instanceof Uint32Array&&a.length===1){a[0]=seed++;return a;}return real(a);};
 const T=window.T={first:null,empty:0,seen:0,sizes:[],lost:0,back:0,gl:null};const drawn=new WeakSet(),fb=new WeakMap();
 const proto=HTMLCanvasElement.prototype;for(const k of ['width','height']){const d=Object.getOwnPropertyDescriptor(proto,k);Object.defineProperty(proto,k,{...d,set(v){drawn.delete(this);d.set.call(this,v)}})}
 const P=WebGL2RenderingContext.prototype,on=g=>g.canvas instanceof HTMLCanvasElement&&g.canvas.parentElement?.classList.contains('stage');
 const bind=P.bindFramebuffer;P.bindFramebuffer=function(t,f){if(t!==this.READ_FRAMEBUFFER)fb.set(this,f);return bind.call(this,t,f)};
 for(const k of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){const o=P[k];P[k]=function(...a){if(!fb.get(this)&&on(this)&&!this.isContextLost()){drawn.add(this.canvas);T.gl=this;const s=this.canvas.width+'x'+this.canvas.height;if(!T.first)T.first=s;if(T.sizes.at(-1)!==s)T.sizes.push(s)}return o.apply(this,a)}}
 addEventListener('webglcontextlost',()=>T.lost++,true);addEventListener('webglcontextrestored',()=>T.back++,true);
 const raf=requestAnimationFrame.bind(window),after=new MessageChannel();after.port1.onmessage=()=>{const e=document.querySelector('.stage canvas');if(e&&T.first&&!(T.gl&&T.gl.canvas===e&&T.gl.isContextLost())){T.seen++;if(!drawn.has(e))T.empty++}};const tick=()=>{after.port2.postMessage(0);raf(tick)};raf(tick);
});
const eye=await c.newPage();await eye.goto('about:blank');let p;const wait=ms=>p.waitForTimeout(ms*SLOW);
const open=async()=>{p=await c.newPage();p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));p.on('crash',()=>errors.push('the page crashed'));};
/** A picture of the canvas and what lies over it. */
const shoot=async(name,clip)=>{const b=await p.screenshot({clip});if(process.env.PICTURES){fs.mkdirSync(process.env.PICTURES,{recursive:true});fs.writeFileSync(`${process.env.PICTURES}/${name}.png`,b)}return b.toString('base64')};
/** `flat`: share of the most frequent colour; `black`: share of black; `other`: share of the points that are not those of the second picture; `at`: the middle of what changed. */
const look=(a,b)=>eye.evaluate(async([a,b])=>{const read=async s=>{const i=await createImageBitmap(await (await fetch('data:image/png;base64,'+s)).blob());const k=new OffscreenCanvas(i.width,i.height).getContext('2d');k.drawImage(i,0,0);return k.getImageData(0,0,i.width,i.height)};
 const m=await read(a),n=b&&await read(b),d=m.data,by=new Map();let black=0,other=0,x=0,y=0;const all=d.length/4;for(let i=0;i<d.length;i+=4){const key=(d[i]>>3)<<10|(d[i+1]>>3)<<5|d[i+2]>>3;by.set(key,(by.get(key)??0)+1);if(d[i]+d[i+1]+d[i+2]<12)black++;if(n&&Math.abs(d[i]-n.data[i])+Math.abs(d[i+1]-n.data[i+1])+Math.abs(d[i+2]-n.data[i+2])>60){other++;x+=i/4%m.width;y+=Math.floor(i/4/m.width)}}
 return {flat:+(Math.max(...by.values())/all).toFixed(3),colours:by.size,black:+(black/all).toFixed(3),other:n&&m.width===n.width&&m.height===n.height?+(other/all).toFixed(4):n?1:null,at:other?[x/other/m.width,y/other/m.height]:null}},[a,b]);
/** Whether two pictures show the same things at the same places of the board, whatever the quality of the light, which the renderer lowers by itself on a slow device: the share of the strong edges of one that the other has too, half a point away at most. A picture moved by 2 points gives less than 0.9. */
const PLACES=.96,places=async(a,b)=>{const {x,y,width,height}=await board();return +(await eye.evaluate(async([a,b,B,W])=>{const read=async s=>{const i=await createImageBitmap(await (await fetch('data:image/png;base64,'+s)).blob());const k=i.width/W,w=Math.round(B.width*k),h=Math.round(Math.min(B.height,i.height/k-B.y)*k),c=new OffscreenCanvas(w,h).getContext('2d');c.drawImage(i,-Math.round(B.x*k),-Math.round(B.y*k));const d=c.getImageData(0,0,w,h).data,g=new Float32Array(w*h),e=new Uint8Array(w*h);for(let i=0;i<g.length;i++)g[i]=.3*d[4*i]+.59*d[4*i+1]+.11*d[4*i+2];for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x;e[i]=Math.hypot(g[i+1]-g[i-1],g[i+w]-g[i-w])>45?1:0}return {w,h,e}};
 const m=await read(a),n=await read(b);if(m.w!==n.w||m.h!==n.h)return 0;const near=(p,q)=>{let all=0,found=0;for(let y=1;y<m.h-1;y++)for(let x=1;x<m.w-1;x++)if(p[y*m.w+x]){all++;let f=0;for(let j=-1;j<2&&!f;j++)for(let i=-1;i<2;i++)if(q[(y+j)*m.w+x+i]){f=1;break}found+=f}return all>50?found/all:0};return Math.max(near(m.e,n.e),near(n.e,m.e))},[a,b,{x,y,width,height},full().width])).toFixed(3)};
const page=()=>p.evaluate(()=>({...T,gl:0,now:(e=>e&&e.width+'x'+e.height)(document.querySelector('.stage canvas'))}));
const reset=()=>p.evaluate(()=>{T.empty=T.seen=0;T.sizes.length=0});
const board=async()=>{const b=await p.locator('.board').boundingBox();return b};
const full=()=>{const {width,height}=p.viewportSize();return {x:0,y:0,width,height}};
const alive=s=>s.flat<0.9&&s.colours>8&&s.black<0.6;
const start=async(game,choices,size=UP)=>{await p.setViewportSize(size);await p.goto('about:blank');await p.goto(site+'#/jeu/'+game);const go=p.getByRole('button',{name:'Jouer',exact:true}).first();await go.waitFor();await wait(300);
 if(choices.length)await p.evaluate(vs=>{for(const v of vs)[...document.querySelectorAll('input[type=radio]')].find(i=>i.value===v)?.click()},choices);await p.waitForTimeout(700);await go.click();await p.locator('.stage canvas').waitFor();await wait(1500)};
/** Where a finger takes something: the picture changes around it. As shares of the box. */
const touch=async([fx,fy])=>{const b=await board();const at={x:b.x+fx*b.width,y:b.y+fy*b.height};if(at.y>full().height-2||at.y<0)return null;const before=await shoot('doigt-avant',full());await p.touchscreen.tap(at.x,at.y);await wait(500);const after=await shoot('doigt-apres',full());const s=await look(after,before);const near=await look(await shoot('pres',around(at)),await crop(before,around(at)));return {at,other:s.other,near:near.other}};
const around=({x,y})=>{const v=full(),r=22;const l=Math.max(0,Math.round(x-r)),t=Math.max(0,Math.round(y-r));return {x:l,y:t,width:Math.min(2*r,v.width-l),height:Math.min(2*r,v.height-t)}};
const crop=(a,r)=>eye.evaluate(async([a,r,W])=>{const i=await createImageBitmap(await (await fetch('data:image/png;base64,'+a)).blob());const k=i.width/W,o=new OffscreenCanvas(Math.round(r.width*k),Math.round(r.height*k));o.getContext('2d').drawImage(i,-r.x*k,-r.y*k);const b=new Uint8Array(await (await o.convertToBlob({type:'image/png'})).arrayBuffer());let s='';for(const v of b)s+=String.fromCharCode(v);return btoa(s)},[a,r,full().width]);
const ROUNDS=[['flipper',['ile-au-tresor','3d'],'pinball',null],['echecs',['duo','3d'],'chess 3D',true],['echecs',['duo','2d'],'chess 2D',true],[process.env.PLAT??'demineur',[],'a game of 2D alone',null]];
const pawn=async()=>{for(let fy=.93;fy>.55;fy-=.05)for(const fx of [.56,.44]){const t=await touch([fx,fy]);if(t&&t.near>.03&&t.other<.2){return [fx,fy]}}return null};

if(WHAT==='tour'){
 const fresh={};await open();
 for(const [game,choices,name] of ROUNDS){await start(game,choices,FLAT);fresh[name]=await shoot(name.replace(/ /g,'-')+'-ouvert-couche',full())}
 for(const [game,choices,name,finger] of ROUNDS){const file=name.replace(/ /g,'-');await start(game,choices);
  const was=await shoot(file+'-1-debout',full()),s0=await look(was);check(`${name}: upright, there is a picture`,alive(s0),JSON.stringify(s0));
  let where=null;if(finger){where=await pawn();check(`${name}: a finger takes a piece`,!!where,where);if(where){await touch(where)}}
  const rest=await shoot(file+'-2-repos',full());await reset();
  await p.setViewportSize(FLAT);const quick=[];for(let i=0;i<3;i++)quick.push(await look(await shoot(`${file}-3-tourne-${i}`,full())));
  check(`${name}: turned, the first pictures are not empty nor black`,quick.every(alive),quick.map(q=>`flat ${q.flat} black ${q.black}`).join(', '));
  await wait(900);const t=await page();check(`${name}: turned, no browser frame shows an empty canvas`,t.empty===0&&t.seen>5,`${t.empty} of ${t.seen}, sizes ${t.sizes.join(' ')}`);
  const flat=await shoot(file+'-4-couche',full()),like=await places(flat,fresh[name]);
  if(name!=='pinball')check(`${name}: turned, it is the picture of a round opened that way`,like>=PLACES,`${like} of the edges`);else say('       pinball: edges of a round opened that way',like);
  if(where){const f=await touch(where);check(`${name}: turned, the same finger takes the same piece, where it is seen`,!!f&&f.near>.03&&f.other<.2,JSON.stringify(f));await touch(where)}
  await reset();await p.setViewportSize(UP);await wait(1200);const u=await page(),up=await shoot(file+'-5-debout',full()),end=await look(up,rest),again=await places(up,rest);
  check(`${name}: turned back, no empty frame`,u.empty===0&&u.seen>5,`${u.empty} of ${u.seen}`);if(name!=='pinball')check(`${name}: turned back, all is again where it was`,alive(end)&&again>=PLACES,`${again} of the edges`);else check('pinball: turned back, there is a picture',alive(end),JSON.stringify(end))}
}else if(WHAT==='perte'){
 await open();const cdp=await c.newCDPSession(p);
 for(const [game,choices,name] of ROUNDS){const file=name.replace(/ /g,'-');await start(game,choices);const was=await shoot(file+'-perte-1',full());
  const can=await p.evaluate(()=>{window.X=T.gl?.getExtension('WEBGL_lose_context');X?.loseContext();return !!X});await wait(500);const lost=await page();
  check(`${name}: the context is lost, and the round waits`,can&&lost.lost===1&&(await p.locator('.play-body[inert]').count())===1,`lost ${lost.lost}`);
  await p.evaluate(()=>X.restoreContext());await wait(1500);const back=await page();check(`${name}: it is given back`,back.back===1);
  const go=p.getByRole('button',{name:/^(Reprendre|Continuer)/}).first();await go.waitFor();await wait(500);await go.click();await wait(1200);
  const pic=await shoot(file+'-perte-2',full()),now=await look(pic,was),same=await places(pic,was);check(`${name}: then the picture is there again`,alive(now)&&(name==='pinball'||same>=PLACES),`${same} of the edges`,JSON.stringify(now));
  // 2D and 3D in the round.
  const turn=p.locator('.view-switch');if(await turn.count()){await reset();const one=await shoot(file+'-vue-1',full());await turn.click();await wait(1500);const two=await shoot(file+'-vue-2',full()),s=await look(two,one);await turn.click();await wait(1500);const last=await shoot(file+'-vue-3',full()),three=await look(last,one),kept=await places(last,one),t=await page();
   check(`${name}: the other view, then the first one again`,alive(s)&&s.other>.1&&alive(three)&&(name==='pinball'||kept>=PLACES),`${s.other} of the points are others, then ${kept} of the edges again`);check(`${name}: no empty frame between the views`,t.empty===0,`${t.empty} of ${t.seen}`)}
  else say('       '+name+': no other view');
  // Hidden, frozen by the browser, turned meanwhile, and back.
  await p.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'hidden'});document.dispatchEvent(new Event('visibilitychange'))});await wait(400);
  await cdp.send('Page.setWebLifecycleState',{state:'frozen'});await new Promise(d=>setTimeout(d,300));const sized=p.setViewportSize(FLAT);await new Promise(d=>setTimeout(d,500));await cdp.send('Page.setWebLifecycleState',{state:'active'});await sized;
  await p.evaluate(()=>{delete document.hidden;delete document.visibilityState;T.empty=T.seen=0;document.dispatchEvent(new Event('visibilitychange'))});await wait(900);const h=await page(),s=await look(await shoot(file+'-retour',full()));
  check(`${name}: back from a hidden page that was turned: the picture is there, at its size`,alive(s)&&h.empty===0,`${JSON.stringify(s)} ${h.empty} of ${h.seen}, canvas ${h.now}`);
  await go.waitFor();await go.click();await wait(700);check(`${name}: and the round goes on`,(await p.locator('.play-body[inert]').count())===0)}
}else{
 const half=+WHAT.split('-')[1];await open();await p.goto(site+'#/recherche');await p.locator('a.card').first().waitFor();await wait(900);
 const games=(await p.locator('a.card').evaluateAll(l=>[...new Set(l.map(a=>a.getAttribute('href').split('/').pop()))])).sort();say(games.length,'games in the catalogue');check('the catalogue is whole',games.length>=50,games.length);
 const mine=games.filter((_,i)=>i%2===half-1);const flat2=[];
 for(const game of mine){try{await p.evaluate(()=>localStorage.removeItem('stp-games.3d-quality'));/* a slow device keeps a lower quality for the next game */await p.goto('about:blank');await p.goto(site+'#/jeu/'+game);const go=p.getByRole('button',{name:'Jouer',exact:true}).first();await go.waitFor();await p.waitForTimeout(700);/* the page lets no finger through at first */await go.click();await p.locator('.stage canvas').waitFor();await p.waitForFunction(()=>T.first,null,{timeout:15000});await wait(350);
   const t=await page(),s=await look(await shoot('tous-'+game,full()));if(!(await p.locator('.view-switch').count()))flat2.push(game);
   check(game,t.first!=='300x150'&&t.empty===0&&s.flat<.97&&s.colours>5&&s.black<.8,`first ${t.first}, empty ${t.empty} of ${t.seen}, flat ${s.flat}, black ${s.black}`)}catch(e){check(game,false,String(e.message).split('\n')[0])}}
 say('without another view:',flat2.join(' '));
}
check('no error in any page',errors.length===0,errors.slice(0,3).join(' | '));
await browser.close();server.close();say(failed?`${failed} FAILED, ${passed} passed`:`ALL PASSED ${passed} passed`);process.exit(failed?1:0);
