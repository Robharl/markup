/* Photo points: the code of the claude.ai photo app (v22), moved here with its behaviour unchanged.
   Only the storage (this phone instead of the Claude cloud) and the plan picture (drawn by the shell) differ.
   Coordinates are plan pixels at 200 dpi, as in that app; K converts from PDF points. */
export const K=200/72;
let S,cur=null,PXM=200/25.4*10,DEF_R=.15*PXM;     // PXM = plan pixels per metre on site (1:100 until a scale is known); default dot = 300 mm on site
export function setScale(){PXM=K/(cur?.scale?.m||.0254/72*100);DEF_R=.15*PXM}
const rOf=p=>p.r||DEF_R;
const hasVid=p=>p.vlocal||p.still||p.clip;   // a clip kept here, or its still with the time to find the full clip
const isBlank=p=>!(p.local||hasVid(p)||(p.text&&p.text.trim()));
const noPic=p=>!(p.local||hasVid(p));   // no photo and no video, with or without a note
let showBlank=false,blankIdx=-1;let ed=null;const sel=new Set();let band=null;
const LADDER=[100,150,200,300,450,600,900,1200];   // dot diameter, mm real
const mm=p=>Math.round(2*rOf(p)/PXM*1000);
const rFromMm=d=>d/2/1000*PXM;
function step(p,dir){const c=mm(p);let n=c;if(dir>0){n=LADDER.find(v=>v>c+2)||LADDER[LADDER.length-1]}else{n=[...LADDER].reverse().find(v=>v<c-2)||LADDER[0]}p.r=rFromMm(n)}
const $=id=>document.getElementById(id);
const cv=$('cv');let cx;
let W=0,H=0,scale=.2,ox=0,oy=0;
let pins=new Map(),mode='add',openId=null,drag=null;
const P=new Map();
function say(t){$('pmt').textContent=t}

// ---------- storage: point data in the project record, photos and clips as blobs, all on this phone ----------
const urls=new Map();
const kd=k=>({dims:(k.dims||[]).map(d=>({a:[d.a[0],d.a[1]],b:[d.b[0],d.b[1]],t:d.t||''})),notes:(k.notes||[]).map(n=>({a:[n.a[0],n.a[1]],t:n.t||''})),...(k.quads?.length?{quads:k.quads.map(z=>({k:z.k,t:z.t||'',w:z.w||'',h:z.h||'',...(z.o?{o:z.o}:{}),q:z.q.map(a=>[a[0],a[1]])}))}:{})});
const plain=q=>({id:q.id,n:q.n,x:q.x,y:q.y,ang:q.ang??null,r:rOf(q),text:q.text||'',exif:q.exif||null,lens:q.lens||'',...(q.clip?{clip:q.clip}:{}),...(q.mp?.length||q.mpNext?{mpNext:q.mpNext,mp:(q.mp||[]).map(m=>({id:m.id,n:m.n,t:m.t||'',v:m.v||''}))}:{}),...kd(q),kids:(q.kids||[]).map(k=>({id:k.id,parent:k.parent||'root',q:k.q,st:k.st||'unplaced',conf:k.conf||0,w:k.w,h:k.h,name:k.name||'',...(k.exif?{exif:k.exif}:{}),...kd(k)}))});
const bad=e=>{$('sync').textContent='NOT SAVED: '+(e&&(e.message||e.name)||'storage error')};
const key=id=>cur.id+'/'+id, okey=id=>'o/'+cur.id+'/'+id;           // working copy, and the original as the camera gave it
async function idbPut(id,blob,orig){try{await S.put('blob',{id:(orig?okey:key)(id),blob:new Blob([await blob.arrayBuffer()],{type:blob.type||'image/jpeg'})});return true}catch(e){bad(e);throw e}}
const original=async id=>(await S.get('blob',okey(id)))?.blob, working=async id=>(await S.get('blob',key(id)))?.blob;
function localUrl(id,blob){let u=urls.get(id);if(u)URL.revokeObjectURL(u);u=URL.createObjectURL(blob);urls.set(id,u);return u}
function dropQueued(id){for(const k of[key(id),okey(id)])S.del('blob',k).catch(bad);const u=urls.get(id);if(u){URL.revokeObjectURL(u);urls.delete(id)}}
function dropPoint(p){dropQueued(p.id);dropQueued(p.id+'|v');dropQueued(p.id+'|s');(p.kids||[]).forEach(k=>dropQueued(p.id+'|'+k.id));(p.mp||[]).forEach(m=>dropQueued(p.id+'|'+m.id))}
let saving=false;
function persist(){if(saving||!cur||S.readonly)return;saving=true;const c=cur;queueMicrotask(()=>{saving=false;if(c!==cur)return;c.points=[...pins.values()].sort((a,b)=>a.n-b.n).map(plain);S.put('marks',c).then(()=>{$('sync').textContent=''},bad)})}
const unpersist=persist;
function bareUi(){const n=[...pins.values()].filter(noPic).length,b=$('bBlank');b.textContent='Missing photos: '+n;b.style.borderColor=n?'#e07b00':''}
function countMsg(){say(pins.size?pins.size+' point'+(pins.size>1?'s':''):'Press and hold the plan to add a point.')}
const topN=()=>{cur.nextN=Math.max(cur.nextN||1,...[...pins.values()].map(p=>p.n+1))};   // a deleted point's number is never used again, so notes and drawings that name a point stay right
function compact(){persist();countMsg();draw()}

// ---------- links to the shell ----------
export function init(shell){S=shell;cx=S.g}
export async function open(c,w,h){
 shut();urls.forEach(u=>URL.revokeObjectURL(u));urls.clear();pins=new Map();cur=c;W=w*K;H=h*K;setScale();
 for(const q of c.points||[])pins.set(q.id,{...q,asset:'',local:null,vlocal:null,still:null,...(q.mp?{mp:q.mp.map(m=>({...m,local:null}))}:{}),kids:(q.kids||[]).map(k=>({...k,local:null}))});
 for(const r of await S.range('blob',c.id+'/',c.id+'0')){const id=r.id.slice(c.id.length+1),[pid,kid]=id.split('|'),p=pins.get(pid);if(!p)continue;
  if(!kid)p.local=r.url||localUrl(id,r.blob);else if(kid==='v')p.vlocal=r.url||localUrl(id,r.blob);else if(kid==='s')p.still=r.url||localUrl(id,r.blob);else{const k=p.kids.find(x=>x.id===kid)||p.mp?.find(x=>x.id===kid);if(k)k.local=r.url||localUrl(id,r.blob)}}
 blankOff();await upgrade(c);topN();setMode(S.readonly?'pan':'add');countMsg()}
export function shut(){if(!cur)return;if(ed)peClose();if(C)cClose();if(openId)closeSheet();sel.clear();setMode('pan')}
export const openPoint=id=>{const p=pins.get(id);if(!p)return;if(ed)peClose();if(C)cClose();const r=S.rect();scale=Math.max(scale,.35);ox=r.left+r.width*.35-p.x*scale;oy=r.top+r.height/2-p.y*scale;draw();openSheet(id)};
export function start(){setMode('add');countMsg()}
export const now=()=>pins.get(openId);
export const list=()=>[...pins.values()].sort((a,b)=>a.n-b.n), col=p=>hasVid(p)?'#1c7ed6':(p.dims&&p.dims.length)?'#7b3fe4':isBlank(p)?'#808080':noPic(p)?'#e07b00':'#1aa34a';
export {hasVid,clipText,plain,original,working,rOf,exifLine};
/* points made in Survey 1 and 2: first photo becomes the point's photo, the others its detail photos */
async function upgrade(c){if(!c.pins?.length)return;say('Converting points from the previous version...');
 let n=pins.size;for(const o of c.pins){const id='p'+o.id,p={id,n:++n,x:o.x*K,y:o.y*K,ang:null,r:DEF_R,text:o.note||'',asset:'',dims:[],notes:[],kids:[]};
  for(const [j,f] of o.photos.entries()){const rec=await S.get('photo',f.id);if(!rec)continue;const src=new Blob([rec.data],{type:rec.type}),sm=await shrink(src,1600),w=src._ow,h=src._oh;
   const dims=f.dims.map(d=>({a:[d.x1/w,d.y1/h],b:[d.x2/w,d.y2/h],t:d.text||''})),kid=j?f.id:'',k=kid?id+'|'+kid:id;
   await idbPut(k,sm);await idbPut(k,src,true);const u=localUrl(k,sm),z=Math.min(1,1600/Math.max(w,h));
   if(j)p.kids.push({id:kid,parent:'root',q:[[.35,.35],[.65,.35],[.65,.5],[.35,.5]],st:'unplaced',conf:0,w:Math.round(w*z),h:Math.round(h*z),name:'',dims,notes:[],local:u});else Object.assign(p,{local:u,dims,exif:await readExif(src)})}
  pins.set(id,p)}
 const old=c.pins;c.points=list().map(plain);c.pins=[];await S.put('marks',c);for(const o of old)for(const f of o.photos)S.del('photo',f.id).catch(()=>{})}
/* photo with its lines, notes and detail boxes drawn in, for the saved zip; uses the editor's drawing code */
export function markedCopy(p,im,kids){const L=700/Math.max(im.width,im.height),w=im.width*L,h=im.height*L,out=Math.min(1,3000/Math.max(im.width,im.height))/L,c=document.createElement('canvas');c.width=Math.round(w*out);c.height=Math.round(h*out);
 const keep=[ed,pcx,pdpr,pRect,showD,showN];try{pcx=c.getContext('2d');pdpr=out;pRect=()=>({width:w,height:h});showD=showN=true;ed={p:{dims:p.dims||[],notes:p.notes||[],quads:p.quads||[]},img:im,s:L,ox:0,oy:0,sel:-1,nsel:-1,pending:null};peDraw();
  (kids||[]).forEach((k,i)=>{if(k.parent!=='root'||k.st==='unplaced')return;pcx.strokeStyle=pcx.fillStyle='#2ecc71';pcx.lineWidth=1;pcx.beginPath();k.q.forEach((a,j)=>j?pcx.lineTo(a[0]*w,a[1]*h):pcx.moveTo(a[0]*w,a[1]*h));pcx.closePath();pcx.stroke();pcx.font='bold 10px Arial';pcx.textAlign='left';pcx.textBaseline='top';pcx.lineWidth=2;pcx.strokeStyle='#000';pcx.strokeText('D'+(i+1),k.q[0][0]*w+3,k.q[0][1]*h+3);pcx.fillText('D'+(i+1),k.q[0][0]*w+3,k.q[0][1]*h+3)})}
 finally{[ed,pcx,pdpr,pRect,showD,showN]=keep}return c}

// ---------- drawing ----------
const toImg=(sx,sy)=>({x:(sx-ox)/scale,y:(sy-oy)/scale});
const toScr=p=>({x:p.x*scale+ox,y:p.y*scale+oy});
function draw(){if(!cur)return;bareUi();const r=S.rect();S.view(scale*K,ox-r.left,oy-r.top)}   // the shell draws the plan, then calls paint()
export function paint(locked){if(!cur)return;const r=S.rect();scale=S.v.s/K;ox=S.v.x+r.left;oy=S.v.y+r.top;
 cx.setTransform(S.dpr,0,0,S.dpr,-S.dpr*r.left,-S.dpr*r.top);cx.globalAlpha=locked?.45:1;
 pins.forEach(p=>{
  const s=toScr(p),R=Math.max(rOf(p)*scale,S.minR||5),AL=R*.6;
  if(p.ang!==null&&p.ang!==undefined){
   const ex=s.x+Math.cos(p.ang)*(R+AL),ey=s.y+Math.sin(p.ang)*(R+AL);
   const tint=col(p);cx.strokeStyle=tint;cx.fillStyle=tint;cx.lineWidth=Math.max(R*.25,1.5);cx.lineCap='round';
   cx.beginPath();cx.moveTo(s.x+Math.cos(p.ang)*R,s.y+Math.sin(p.ang)*R);cx.lineTo(ex,ey);cx.stroke();
   const a=p.ang,hl=R*.75;cx.beginPath();cx.moveTo(ex+Math.cos(a)*R*.3,ey+Math.sin(a)*R*.3);
   cx.lineTo(ex-Math.cos(a-.5)*hl,ey-Math.sin(a-.5)*hl);cx.lineTo(ex-Math.cos(a+.5)*hl,ey-Math.sin(a+.5)*hl);cx.closePath();cx.fill();
  }
  if(held===p.id||drag&&drag.armed&&drag.p===p){const t=handleAt(p);cx.strokeStyle=cx.fillStyle='#0066ff';cx.lineWidth=3;if(t){cx.beginPath();cx.moveTo(s.x+Math.cos(p.ang)*(R+Math.max(12,R*.7)),s.y+Math.sin(p.ang)*(R+Math.max(12,R*.7)));cx.lineTo(t.x,t.y);cx.stroke();cx.beginPath();cx.arc(t.x,t.y,14,0,7);cx.fill()}
   cx.beginPath();cx.arc(s.x,s.y,R+Math.max(12,R*.7),0,7);cx.lineWidth=4;cx.strokeStyle='#0066ff';cx.stroke()}   // held: ready to move
  if(showBlank&&noPic(p)){cx.beginPath();cx.arc(s.x,s.y,R+Math.max(7,R*.6),0,7);cx.lineWidth=3;cx.strokeStyle='#e000e0';cx.stroke()}
  if(sel.has(p.id)){cx.beginPath();cx.arc(s.x,s.y,R+Math.max(5,R*.45),0,7);cx.lineWidth=3;cx.strokeStyle='#0066ff';cx.stroke()}
  if(S.mark===p.id){cx.beginPath();cx.arc(s.x,s.y,R+5,0,7);cx.lineWidth=5;cx.strokeStyle='#e00000';cx.stroke()}   // laptop viewer: the point whose photo is open
  const col2=col(p);
  cx.beginPath();cx.arc(s.x,s.y,R,0,7);cx.fillStyle=col2;cx.fill();
  cx.lineWidth=Math.max(R*.15,1);cx.strokeStyle=p.pending?'#f0a000':'#fff';cx.stroke();
  if(R>=7){cx.fillStyle='#fff';cx.font='bold '+Math.round(R*(p.n>99?.8:1.05))+'px Arial';cx.textAlign='center';cx.textBaseline='middle';cx.fillText(p.n,s.x,s.y+R*.07)}
 });
if(drag&&drag.armed&&drag.kind==='bg'){cx.beginPath();cx.arc(drag.sx,drag.sy,34,0,7);cx.lineWidth=4;cx.strokeStyle='#0066ff';cx.stroke()}   // held on empty plan: a point will be added here
if(band){cx.setLineDash([6,4]);cx.lineWidth=2;cx.strokeStyle='#0066ff';cx.fillStyle='rgba(0,102,255,.12)';const bx=Math.min(band.x0,band.x1),by=Math.min(band.y0,band.y1),bw=Math.abs(band.x1-band.x0),bh=Math.abs(band.y1-band.y0);cx.fillRect(bx,by,bw,bh);cx.strokeRect(bx,by,bw,bh);cx.setLineDash([])}
 cx.globalAlpha=1;cx.textAlign='left';if(locked||!cur.scale)return;
 const m=[10,5,2,1,.5].find(q=>q*PXM*scale<innerWidth*.6)||.5,L=m*PXM*scale,y=r.bottom-$('sab').offsetHeight,x=r.left;cx.fillStyle='rgba(255,255,255,.9)';cx.fillRect(x+8,y-34,L+20,26);
 cx.strokeStyle='#000';cx.lineWidth=3;cx.lineCap='butt';cx.beginPath();cx.moveTo(x+16,y-20);cx.lineTo(x+16+L,y-20);cx.stroke();
 cx.fillStyle='#000';cx.font='12px Arial';cx.textBaseline='alphabetic';cx.fillText(m+' m',x+18,y-24);
}

// ---------- hit testing ----------
function hit(sx,sy){
 let best=null,bd=1e9;
 pins.forEach(p=>{const s=toScr(p),R=Math.max(rOf(p)*scale,S.minR||5),AL=R*.6;
  const dd=Math.hypot(sx-s.x,sy-s.y);
  if(p.ang!==null&&p.ang!==undefined){const ex=s.x+Math.cos(p.ang)*(R+AL+R*.15),ey=s.y+Math.sin(p.ang)*(R+AL+R*.15);
   const dt=Math.hypot(sx-ex,sy-ey);
   if(dt<=Math.max(R*.8,12)&&dt<dd&&dt<bd){best={p,part:'tip'};bd=dt}}
  if(dd<=Math.max(R+3,13)&&dd<bd){best={p,part:'dot'};bd=dd}});
 if(best)return best;
 pins.forEach(p=>{const s=toScr(p),dd=Math.hypot(sx-s.x,sy-s.y);if(dd<=24&&dd<bd){best={p,part:'dot',near:true};bd=dd}});   // small dots: a near miss still grabs the dot to move it
 return best;
}

// in Select mode a touch on a dot always beats a neighbour's arrow tip; selected dots win over others
function hitSelectMode(sx,sy){
 let best=null,bd=1e9;
 [true,false].forEach(wantSel=>{if(best)return;pins.forEach(p=>{if(sel.has(p.id)!==wantSel)return;const s=toScr(p),R=Math.max(rOf(p)*scale,S.minR||5),d=Math.hypot(sx-s.x,sy-s.y);if(d<=Math.max(R+6,18)&&d<bd){best={p,part:'dot'};bd=d}})});
 return best||hit(sx,sy);
}
let gMove=false;const HOLD=400,STAY=2000,HANDLE=64;
// after a press and hold the point stays selected for STAY ms, so the finger can be lifted and the dot or the long arrow handle dragged in the clear
let held=null,heldT=0;
function drop(){clearTimeout(heldT);if(held){held=null;countMsg();draw()}}
function keep(p){held=p.id;clearTimeout(heldT);heldT=setTimeout(drop,STAY);say(p.ang==null?'Drag the dot.':'Drag dot or handle.');draw()}
function handleAt(p){if(p.ang==null)return null;const s=toScr(p),l=Math.max(rOf(p)*scale,S.minR||5)+HANDLE;return{x:s.x+Math.cos(p.ang)*l,y:s.y+Math.sin(p.ang)*l}}
cv.addEventListener('contextmenu',e=>e.preventDefault());
// ---------- pointer ----------
cv.addEventListener('pointerdown',e=>{
 if(e.isPrimary&&P.size){const d=drag;P.clear();drag=null;if(d&&(d.dragged||d.changed)&&d.p)persist(d.p)}   // first finger down: any other touch still listed was lifted without the page being told
 cv.setPointerCapture(e.pointerId);P.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(P.size>1){if(drag?.kind==='dot'){drag.p.x=drag.x0;drag.p.y=drag.y0;draw()}   // second finger = zoom, so put the dot back
  drag={kind:'pinch'};return}
if(mode==='select'&&gMove&&sel.size){drag={kind:'gdrag',p:null,sx:e.clientX,sy:e.clientY,moved:0};return}
 const h=mode==='select'?hitSelectMode(e.clientX,e.clientY):hit(e.clientX,e.clientY);
 if(mode==='select'){
  if(h){const inSel=sel.has(h.p.id);
   drag=(h.part==='tip'&&inSel)?{kind:'gtip',p:h.p,sx:e.clientX,sy:e.clientY,moved:0}
       :inSel?{kind:'gdrag',p:h.p,sx:e.clientX,sy:e.clientY,moved:0}
       :{kind:'seltap',p:h.p,sx:e.clientX,sy:e.clientY,moved:0}}
  else drag={kind:'band',sx:e.clientX,sy:e.clientY,moved:0};
  return}
 if(S.readonly){drag={kind:'bg',p:h&&h.p,sx:e.clientX,sy:e.clientY,moved:0};return}
 if(mode==='pan'){drag={kind:'bg',p:h&&h.p,sx:e.clientX,sy:e.clientY,moved:0};return}   // Pan never moves or opens a point
 if(held){clearTimeout(heldT);const p=pins.get(held);
  if(p){const s=toScr(p),t=handleAt(p),a=Math.hypot(e.clientX-s.x,e.clientY-s.y),b=t?Math.hypot(e.clientX-t.x,e.clientY-t.y):1e9;
   if(Math.min(a,b)<=32){drag={kind:b<a?'tip':'dot',p,again:true,armed:true,x0:p.x,y0:p.y,sx:e.clientX,sy:e.clientY,moved:0};draw();return}}
  drop()}
 // Add/Edit: adding a point, moving one or turning its arrow needs a press and hold; a quick drag just pans, a quick tap opens a point
 const d=drag=h?{kind:h.part,p:h.p,near:h.near,x0:h.p.x,y0:h.p.y,sx:e.clientX,sy:e.clientY,moved:0}:{kind:'bg',sx:e.clientX,sy:e.clientY,moved:0};
 setTimeout(()=>{if(drag===d&&d.moved<=10){d.armed=true;say(d.kind==='bg'?'Let go to add a point.':'Point '+d.p.n+': drag or let go.');draw()}},HOLD);
});
cv.addEventListener('pointermove',e=>{
 if(!P.has(e.pointerId)||!drag)return;
 const o=P.get(e.pointerId),nx=e.clientX,ny=e.clientY;
 if(drag.kind==='pinch'&&P.size==2){
  const old=[...P.values()].map(q=>({...q}));P.set(e.pointerId,{x:nx,y:ny});const b=[...P.values()];
  const d0=Math.hypot(old[0].x-old[1].x,old[0].y-old[1].y),d1=Math.hypot(b[0].x-b[1].x,b[0].y-b[1].y);
  const c0={x:(old[0].x+old[1].x)/2,y:(old[0].y+old[1].y)/2},c1={x:(b[0].x+b[1].x)/2,y:(b[0].y+b[1].y)/2};
  const ip=toImg(c0.x,c0.y);scale=Math.min(Math.max(scale*d1/d0,.02),4);ox=c1.x-ip.x*scale;oy=c1.y-ip.y*scale;draw();return}
 P.set(e.pointerId,{x:nx,y:ny});
 drag.moved=Math.hypot(nx-drag.sx,ny-drag.sy);
if(drag.kind==='band'){if(drag.moved>10){band={x0:drag.sx,y0:drag.sy,x1:nx,y1:ny};draw()}return}
 if(drag.kind==='gdrag'){if(drag.moved>10){const dx=(nx-o.x)/scale,dy=(ny-o.y)/scale;sel.forEach(id=>{const q=pins.get(id);if(q){q.x+=dx;q.y+=dy}});drag.dragged=true;draw()}return}
 if(drag.kind==='gtip'){const s=toScr(drag.p),dx=nx-s.x,dy=ny-s.y;const off=Math.hypot(dx,dy)<Math.max(rOf(drag.p)*scale,S.minR||5)*1.2;const a=off?null:Math.atan2(dy,dx);sel.forEach(id=>{const q=pins.get(id);if(q)q.ang=a});drag.changed=true;draw();return}
 if(drag.kind==='seltap')return;
 if((drag.kind==='dot'||drag.kind==='tip')&&!drag.armed){if(drag.moved<=10)return;drag.kind='bg'}
 if(drag.kind==='bg'&&drag.armed&&drag.moved>10){drag.armed=false;countMsg()}
 if(drag.kind==='bg'){if(mode==='pan'||drag.moved>10){ox+=nx-o.x;oy+=ny-o.y;draw()}}
 else if(drag.kind==='dot'){if(drag.moved>10||drag.dragged){drag.p.x=drag.x0+(nx-drag.sx)/scale;drag.p.y=drag.y0+(ny-drag.sy)/scale;drag.dragged=true;draw()}}
 else if(drag.kind==='tip'){if(drag.moved<=6&&!drag.changed)return;const s=toScr(drag.p),dx=nx-s.x,dy=ny-s.y;
  if(Math.hypot(dx,dy)<Math.max(rOf(drag.p)*scale,S.minR||5)*1.2){drag.p.ang=null}else{drag.p.ang=Math.atan2(dy,dx)}drag.changed=true;draw()}
});
function up(e){
 if(!P.has(e.pointerId))return;P.delete(e.pointerId);
 if(!drag)return;
 if(drag.kind==='pinch'){if(P.size==0){drag=null;if(held&&pins.get(held))keep(pins.get(held))}return}
 const d=drag;drag=null;
if(d.kind==='band'){
  if(d.moved>10&&band){const x0=Math.min(band.x0,band.x1),x1=Math.max(band.x0,band.x1),y0=Math.min(band.y0,band.y1),y1=Math.max(band.y0,band.y1);
   sel.clear();pins.forEach(p=>{const s=toScr(p);if(s.x>=x0&&s.x<=x1&&s.y>=y0&&s.y<=y1)sel.add(p.id)})}
  else if(e.type==='pointerup')sel.clear();
  band=null;selUi();return}
 if(d.kind==='seltap'){if(d.moved<=10&&e.type==='pointerup'){sel.add(d.p.id)}selUi();return}
 if(d.kind==='gdrag'){if(d.dragged){sel.forEach(id=>{const q=pins.get(id);if(q)persist(q)})}else if(e.type==='pointerup'&&d.p){sel.delete(d.p.id)}selUi();return}
 if(d.kind==='gtip'){if(d.changed)sel.forEach(id=>{const q=pins.get(id);if(q)persist(q)});selUi();return}
 if(S.readonly){if(d.p&&d.moved<=10&&e.type==='pointerup')openSheet(d.p.id);return}
 if(d.armed&&(d.kind==='dot'||d.kind==='tip')){if(d.dragged||d.changed)persist(d.p);
  if(d.again&&d.kind==='dot'&&!d.dragged&&e.type==='pointerup'){drop();openSheet(d.p.id)}else keep(d.p);return}
 if(d.armed){countMsg();draw()}
 if(d.kind==='bg'&&d.moved<=10&&mode==='pan'&&d.p&&e.type==='pointerup')say('Pan is on. Tap Add/Edit to open or move points.');
 else if(d.kind==='bg'&&d.moved<=10&&mode==='add'&&e.type==='pointerup'){if(d.armed)addPin(e.clientX,e.clientY);else if(!S.other?.(e.clientX,e.clientY))say('Press and hold to add.')}
 else if(d.kind==='dot'){if(d.dragged)persist(d.p);else if(e.type==='pointerup')openSheet(d.p.id)}
 else if(d.kind==='tip'&&d.changed){persist(d.p)}
}
cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
cv.addEventListener('wheel',e=>{e.preventDefault();const ip=toImg(e.clientX,e.clientY);scale=Math.min(Math.max(scale*Math.exp(-e.deltaY*.0015),.02),4);ox=e.clientX-ip.x*scale;oy=e.clientY-ip.y*scale;draw()},{passive:false});

// ---------- points ----------
function addPin(sx,sy){
 const q=toImg(sx,sy);if(q.x<0||q.y<0||q.x>W||q.y>H){say('Tap on the plan to add a point.');return}topN();
 const id='p'+Date.now().toString(36)+Math.random().toString(36).slice(2,5);
 let prev=null;pins.forEach(o=>{if(!prev||o.n>prev.n)prev=o});   // new point copies size and arrow (on/off and direction) from the previous one
 const p={id,n:cur.nextN,x:q.x,y:q.y,ang:prev?(prev.ang===undefined?-Math.PI/2:prev.ang):-Math.PI/2,r:prev?rOf(prev):DEF_R,text:'',asset:''};
 pins.set(id,p);topN();persist(p);countMsg();draw();openSheet(id);
}
// ---------- sheet ----------
const clipText=c=>c?(c.t?'Filmed '+c.t.slice(0,10)+' '+c.t.slice(11,19):'Film time not known')+(c.d?', '+(c.d<60?c.d.toFixed(1)+' s':Math.floor(c.d/60)+' min '+Math.round(c.d%60)+' s'):''):'';
function fillVid(){const p=pins.get(openId),v=$('vid'),s=$('still');if(!p){v.style.display=s.style.display='none';return}
 const u=p.vlocal||'',st=!u&&p.still||'';
 if(u){if(v.getAttribute('data-u')!==u){v.setAttribute('data-u',u);v.src=u}v.style.display='block'}else{v.pause();v.removeAttribute('src');v.removeAttribute('data-u');v.load();v.style.display='none'}
 if(st){if(s.getAttribute('src')!==st)s.src=st;s.style.display='block'}else{s.removeAttribute('src');s.style.display='none'}
 const has=hasVid(p);$('bRmVid').style.display=has?'':'none';$('lblVid').textContent=has?'Replace video':'Add short video';
 $('vmsg').textContent=!has?'':clipText(p.clip)+(p.clip&&!u?'. Still only: the full clip is in the Camera app.':'')}
/* film time and length from the clip itself (QuickTime header). Apple's local time wins; else the header's UTC time */
async function clipInfo(f){let o=0,m=null;for(let n=0;n<40&&o+16<=f.size;n++){const h=new DataView(await f.slice(o,o+16).arrayBuffer());let z=h.getUint32(0);const k=h.getUint32(4);if(z===1)z=Number(h.getBigUint64(8));if(z===0)z=f.size-o;if(z<8)break;if(k===0x6d6f6f76){m=new Uint8Array(await f.slice(o,o+Math.min(z,3e7)).arrayBuffer());break}o+=z}
 if(!m)return{};const s=new TextDecoder('latin1').decode(m),i=s.indexOf('mvhd');if(i<0)return{};const d=new DataView(m.buffer),v1=m[i+4]===1,c=v1?Number(d.getBigUint64(i+8)):d.getUint32(i+8),ts=d.getUint32(i+(v1?24:16)),du=v1?Number(d.getBigUint64(i+28)):d.getUint32(i+20);
 const a=s.match(/\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:Z|[+-]\d\d:?\d\d)/);return{t:a?a[0]:c>2082844800?new Date((c-2082844800)*1000).toISOString().slice(0,19)+'Z':'',d:ts?du/ts:0}}
/* one picture out of the clip */
function clipStill(f){const v=document.createElement('video'),u=URL.createObjectURL(f);v.muted=true;v.playsInline=true;v.preload='auto';
 const work=(async()=>{await new Promise((ok,no)=>{v.onloadeddata=ok;v.onerror=()=>no(new Error('clip could not be read'));v.src=u;v.load()});try{await v.play();v.pause()}catch(e){}
  await new Promise(ok=>{v.onseeked=ok;v.currentTime=Math.min(1,(v.duration||1)/2)});const k=Math.min(1,1600/Math.max(v.videoWidth,v.videoHeight)),c=document.createElement('canvas');c.width=Math.round(v.videoWidth*k);c.height=Math.round(v.videoHeight*k);c.getContext('2d').drawImage(v,0,0,c.width,c.height);
  return new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(new Error('no picture')),'image/jpeg',.85))})();
 return Promise.race([work,timeout(20000)]).finally(()=>{v.removeAttribute('src');v.load();URL.revokeObjectURL(u)})}
const timeout=ms=>new Promise((_,no)=>setTimeout(()=>no(new Error('took too long')),ms));
const VMAX=100*1024*1024;
$('vfile').addEventListener('change',async e=>{const f=e.target.files[0];e.target.value='';const p=pins.get(openId);if(!f||!p)return;const say2=t=>{if(openId===p.id)$('vmsg').textContent=t};
 try{say2('Reading the video...');const info=await clipInfo(f).catch(()=>({}));let still=null;try{still=await clipStill(f)}catch(x){}
  // a clip filmed from this app's own menu may exist nowhere else, so only the user can say it is safe to keep just a still
  const only=still&&info.t&&await S.ask('Is this clip also in the Photos app on this phone?','Yes: keep a still here only','No, I filmed it here: keep the clip');
  if(!only&&f.size>VMAX){say2('NOT SAVED: '+(f.size/1048576).toFixed(0)+' MB is too big to keep here (limit 100 MB). Film it with the Camera app instead.');return}
  const v=p.id+'|v',s=p.id+'|s';say2('Saving...');if(!only)await idbPut(v,f);if(still)await idbPut(s,still);
  p.clip={t:info.t||'',d:info.d||0,name:f.name||'',size:f.size,kept:!only};if(only){dropQueued(v);p.vlocal=null}else p.vlocal=localUrl(v,f);
  if(still)p.still=localUrl(s,still);else{dropQueued(s);p.still=null}persist(p);if(openId===p.id)fillVid();draw()}
 catch(x){say2('NOT SAVED: '+(x.message||x))}});
$('bRmVid').onclick=()=>{const p=pins.get(openId);if(!p)return;p.vlocal=p.still=null;delete p.clip;dropQueued(p.id+'|v');dropQueued(p.id+'|s');persist(p);fillVid();draw()};
function fillPhoto(){
 const p=pins.get(openId);if(!p)return;const im=$('ph');
 const u=(p.local||'');
 if(u){if(im.getAttribute('src')!==u)im.src=u;im.style.display='block'}else{im.removeAttribute('src');im.style.display='none'}
 if($('bElev'))$('bElev').hidden=!(u&&cur.scanPlan);$('bRmPhoto').style.display=u?'inline-block':'none';$('bComp').style.display=u?'inline-block':'none';{const n=(p.kids||[]).length,m=(p.kids||[]).filter(k=>k.st==='unplaced').length;$('bComp').textContent='Detail photos'+(n?' ('+n+(m?', '+m+' not placed':'')+')':'')}$('bEdit').style.display=u?'inline-block':'none';
 $('exl').textContent=u?exifLine(p.exif):'';$('lensSel').value=p.lens||'';$('lensSel').parentNode.style.display=u?'flex':'none';
}
const editText=p=>{const c=(n,w)=>n?[n+' '+w+(n>1?'s':'')]:[],a=[...c((p.dims||[]).length,'dim'),...c((p.quads||[]).length,'quad'),...c((p.notes||[]).length,'note')];$('bEdit').textContent='Zoom / dimension lines'+(a.length?' ('+a.join(', ')+')':'')};
let openedAt=0;
function openSheet(id){listOff();clearTimeout(heldT);held=null;openedAt=Date.now();
 openId=id;const p=pins.get(id);if(!p)return;
 $('sh').textContent='Point '+p.n;$('szl').textContent=mm(p)+' mm';$('ptxt').value=p.text||'';$('ph').classList.remove('big');
 $('ph').removeAttribute('src');$('up').textContent='';editText(p);fillPhoto();fillVid();fillDim();arrowUi(p);$('sheet').style.display='block';$('sheet').scrollTop=0;growAll();
}
function closeSheet(){clearTimeout(tt);try{$("vid").pause()}catch(e){}const p=pins.get(openId);if(p&&p._dirty){p._dirty=false;persist(p)}openId=null;$('sheet').style.display='none';$('ph').classList.remove('big');draw()}
let tt=0;
for(const [b,i] of[['lblPhoto','file'],['lblDet','cfile'],['lblVid','vfile'],['bDimP','dfile']])$(b).onclick=()=>$(i).click();   // a label tap did not open the picker on the iPhone
$('ptxt').addEventListener('input',()=>{const p=pins.get(openId);if(!p)return;p.text=$('ptxt').value;p._dirty=true;draw();clearTimeout(tt);tt=setTimeout(()=>{p._dirty=false;persist(p)},700)});
$('bClose').onclick=closeSheet;

$('bSm').onclick=()=>{const p=pins.get(openId);if(!p)return;step(p,-1);persist(p);draw();$('szl').textContent=mm(p)+' mm'};
$('bBg').onclick=()=>{const p=pins.get(openId);if(!p)return;step(p,1);persist(p);draw();$('szl').textContent=mm(p)+' mm'};
const arrowUi=p=>{const on=p.ang!=null;$('bArrow').textContent=on?'Arrow: on':'Arrow: off';$('bArrow').classList.toggle('on',on)};
$('bArrow').onclick=()=>{const p=pins.get(openId);if(!p)return;p.ang=(p.ang===null||p.ang===undefined)?-Math.PI/2:null;arrowUi(p);persist(p);draw()};
let delArm=0;
$('bDel').onclick=async()=>{const p=pins.get(openId);if(!p)return;
 if(!delArm){$('bDel').textContent='Sure? Tap again';delArm=setTimeout(()=>{delArm=0;$('bDel').textContent='Delete point'},3000);return}
 clearTimeout(delArm);delArm=0;$('bDel').textContent='Delete point';
 const id=p.id;dropPoint(p);pins.delete(id);closeSheet();unpersist(id);compact()};
$('bRmPhoto').onclick=async()=>{const p=pins.get(openId);if(!p)return;p.local=null;p.exif=null;dropQueued(p.id);$('up').textContent='';persist(p);fillPhoto();draw()};

async function readExif(file){const x=await exifOf(file);if(x.err)x.added=stamp();return x}
const stamp=(d=new Date())=>[d.getFullYear(),d.getMonth()+1,d.getDate()].map(n=>String(n).padStart(2,'0')).join('-')+' '+[d.getHours(),d.getMinutes()].map(n=>String(n).padStart(2,'0')).join(':');
/* which lens: the 35 mm figure less digital zoom gives the lens itself; the figure with zoom tells 2x and 8x */
function lensOf(x){const f=x&&!x.err&&x.fl35;if(!f)return'';const b=f/Math.max(1,x.zoom||1),o=[...$('lensSel').options].map(q=>q.value);return o.find(v=>v.startsWith(b<18?'Ultra-wide':b>=85?(f>=180?'Telephoto 8x':'Telephoto 4x'):f>=40?'2x':'Main 1x'))||''}
async function exifOf(file){
 try{const buf=await file.slice(0,262144).arrayBuffer(),v=new DataView(buf);
  if(v.getUint16(0)!==0xFFD8)return {err:'not a JPEG ('+(file.type||'unknown')+')'};
  let o=2,t=-1;while(o<v.byteLength-4){const m=v.getUint16(o);if(m===0xFFE1&&v.getUint32(o+4)===0x45786966){t=o+10;break}if((m&0xFF00)!==0xFF00)break;o+=2+v.getUint16(o+2)}
  if(t<0)return {err:'no camera data in this file'};
  const le=v.getUint16(t)===0x4949,u16=x=>v.getUint16(x,le),u32=x=>v.getUint32(x,le);
  const sz={1:1,2:1,3:2,4:4,5:8,7:1,9:4,10:8};
  function ifd(off){const out={};const n=u16(t+off);for(let i=0;i<n;i++){const e=t+off+2+i*12,tag=u16(e),ty=u16(e+2),c=u32(e+4),len=(sz[ty]||1)*c,p=len>4?t+u32(e+8):e+8;let val;
    if(ty===2){let r='';for(let k=0;k<c&&p+k<v.byteLength;k++){const ch=v.getUint8(p+k);if(!ch)break;r+=String.fromCharCode(ch)}val=r.trim()}
    else if(ty===3)val=u16(p);else if(ty===4)val=u32(p);else if(ty===5||ty===10){const d=u32(p+4);val=d?(ty===10?v.getInt32(p,le):u32(p))/(ty===10?v.getInt32(p+4,le):d):0}
    out[tag]=val}return out}
  const a=ifd(u32(t+4)),x=a[0x8769]?ifd(a[0x8769]):{};
  const r={make:a[0x010F],model:a[0x0110],orient:a[0x0112],lens:x[0xA434],fl:x[0x920A],fl35:x[0xA405],fn:x[0x829D],exp:x[0x829A],iso:x[0x8827],dt:x[0x9003],w:x[0xA002],h:x[0xA003],sd:x[0x9206],zoom:x[0xA404]};
  Object.keys(r).forEach(k=>{if(r[k]===undefined||r[k]===''||Number.isNaN(r[k]))delete r[k]});
  return (r.model||r.lens||r.fl)?r:{err:'no camera data in this file'}
 }catch(e){return {err:'could not read camera data'}}
}
function exifLine(x){if(!x)return '';if(x.err)return (x.added?'Added '+x.added+'. ':'')+'No camera data: the iPhone removes it from photos taken inside this app. Take it with the Camera app, then choose it from the photo library.';
 const b=[];if(x.model)b.push(x.model);if(x.lens)b.push(x.lens.replace(x.model||'~','').trim());
 if(x.fl)b.push(x.fl.toFixed(2).replace(/\.?0+$/,'')+' mm'+(x.fl35?' ('+x.fl35+' mm equiv)':''));
 if(x.fn)b.push('f/'+(+x.fn).toFixed(1));if(x.exp)b.push(x.exp<1?'1/'+Math.round(1/x.exp)+' s':x.exp+' s');if(x.iso)b.push('ISO '+x.iso);
 if(x.ow)b.push('original '+x.ow+'x'+x.oh);if(x.sd)b.push('subject '+(+x.sd).toFixed(2)+' m');if(x.dt)b.push(x.dt);return b.join(' · ')}
function shrink(file,max){return new Promise((res,rej)=>{const u=URL.createObjectURL(file),i=new Image();
 i.onload=()=>{file._ow=i.naturalWidth;file._oh=i.naturalHeight;const k=Math.min(1,max/Math.max(i.width,i.height));const c=document.createElement('canvas');c.width=Math.round(i.width*k);c.height=Math.round(i.height*k);
  c.getContext('2d').drawImage(i,0,0,c.width,c.height);URL.revokeObjectURL(u);c.toBlob(b=>b?res(b):rej(new Error('encode')),'image/jpeg',.82)};
 i.onerror=()=>{URL.revokeObjectURL(u);rej(new Error('read'))};i.src=u})}
$('lensSel').addEventListener('change',()=>{const p=pins.get(openId);if(!p)return;p.lens=$('lensSel').value;persist(p)});
$('file').addEventListener('change',async e=>{
 const f=e.target.files[0];e.target.value='';const p=pins.get(openId);if(!f||!p)return;
 $('up').textContent='Preparing photo...';
 try{const ex=await readExif(f);const blob=await shrink(f,1600);if(ex&&!ex.err&&f._ow)Object.assign(ex,{ow:f._ow,oh:f._oh});p.exif=ex;p.lens=lensOf(ex);
  await idbPut(p.id,blob);await idbPut(p.id,f,true);p.local=localUrl(p.id,blob);persist(p);if(openId===p.id){fillPhoto();$('up').textContent='Photo saved.'}draw();navigator.storage?.persist?.();
 }catch(err){$('up').textContent='Photo failed: '+((err&&(err.message||err.code))||'error')}
});
// ---------- dim photos: photos of a measurement (iPhone Measure), kept in a group behind the one view they belong to ----------
const later=p=>{p._dirty=true;clearTimeout(tt);tt=setTimeout(()=>{p._dirty=false;persist(p)},700)};
const grow=t=>{t.style.height='auto';if(t.scrollHeight)t.style.height=t.scrollHeight+2+'px'},growAll=()=>{for(const t of $('dpl').querySelectorAll('textarea'))grow(t)};   // a box is as tall as its text, so all of it can be seen and edited
function fillDim(){const p=pins.get(openId),L=$('dpl');if(!p)return;const a=p.mp||[];$('bDimP').textContent=a.length?'Add more dim photos':'Add dim photos';
 $('dph').textContent=a.length?a.length+' dim photo'+(a.length>1?'s':'')+' for this view':'';
 L.replaceChildren(...a.map(m=>{const r=document.createElement('div'),im=new Image(),box=document.createElement('div'),h=document.createElement('b'),t=document.createElement('textarea'),v=document.createElement('textarea'),x=document.createElement('button');r.className='dpr';r.dataset.id=m.id;
  im.loading='lazy';im.alt='Dim photo M'+m.n;if(m.local)im.src=m.local;im.onclick=()=>dimView(p,m.id);h.textContent='M'+m.n;
  t.value=m.t||'';t.placeholder='What is measured';t.rows=v.rows=1;v.setAttribute('autocorrect','off');v.spellcheck=false;t.className='what';v.value=m.v||'';v.placeholder='Readings (optional)';v.className='val';
  t.oninput=()=>{m.t=t.value;grow(t);later(p)};v.oninput=()=>{m.v=v.value.replace(/(\d),(?=\d)/g,'$1.');grow(v);later(p)};v.onblur=()=>{v.value=m.v||''};t.readOnly=v.readOnly=!!S.readonly;
  x.textContent='Remove';x.className='danger';let arm=0;x.onclick=()=>{if(!arm){x.textContent='Sure? Tap again';arm=setTimeout(()=>{arm=0;x.textContent='Remove'},3000);return}clearTimeout(arm);dropQueued(p.id+'|'+m.id);p.mp=p.mp.filter(q=>q!==m);persist(p);fillDim()};
  const top=document.createElement('div');top.className='dpt';top.append(h,t);const low=document.createElement('div');low.className='dpt';low.append(v);if(!S.readonly)low.append(x);box.append(top,low);r.append(im,box);return r}));growAll()}
$('dfile').addEventListener('change',async e=>{const fs=[...e.target.files];e.target.value='';const p=pins.get(openId);if(!fs.length||!p)return;const tell=t=>{if(openId===p.id)$('dph').textContent=t};let ok=0;
 for(const f of fs){tell('Saving dim photo '+(ok+1)+' of '+fs.length+'...');
  try{const blob=await shrink(f,1600),id='m'+uid(),k=p.id+'|'+id;await idbPut(k,blob);await idbPut(k,f,true);if(pins.get(p.id)!==p){dropQueued(k);return}
   p.mp??=[];p.mpNext=Math.max(p.mpNext||1,...p.mp.map(m=>m.n+1));p.mp.push({id,n:p.mpNext++,t:'',v:'',local:localUrl(k,blob)});ok++;persist(p);if(openId===p.id)fillDim()}
  catch(err){tell('NOT SAVED, stopped after '+ok+' of '+fs.length+': '+((err&&(err.message||err.code))||'error'));return}}
 tell(ok+' added. '+p.mp.length+' dim photo'+(p.mp.length>1?'s':'')+' for this view');navigator.storage?.persist?.()});
// a dim photo full screen: pinch, drag, double tap or mouse wheel to zoom; < and > go through the group. Works in the phone app and in the laptop viewer
let DV=null;
function dimView(p,id){
 if(!DV){const el=(t,css,txt)=>{const e=document.createElement(t);e.style.cssText=css;if(txt)e.textContent=txt;return e},B='min-width:52px;min-height:46px;border:0;border-radius:10px;background:#36435a;color:#fff;font:bold 17px Arial;padding:0 14px;flex:none;touch-action:manipulation';
  const o=el('div','position:fixed;inset:0;z-index:36;background:#111;display:none;flex-direction:column;-webkit-user-select:none;user-select:none'),bar=el('div','display:flex;gap:8px;align-items:center;padding:calc(6px + env(safe-area-inset-top)) 8px 6px;background:#1c2430'),cap=el('div','flex:1;min-width:0;color:#fff;font:15px/1.3 Arial;max-height:60px;overflow:hidden'),
   st=el('div','flex:1;min-height:0;position:relative;overflow:hidden;touch-action:none;cursor:grab'),im=el('img','position:absolute;max-width:none;max-height:none;pointer-events:none;-webkit-touch-callout:none'),msg=el('div','position:absolute;left:0;right:0;top:45%;text-align:center;color:#fff;font:16px Arial'),prev=el('button',B,'<'),next=el('button',B,'>'),done=el('button',B,'Done');
  o.id='dv';cap.id='dvcap';st.id='dvst';im.id='dvim';prev.id='dvprev';next.id='dvnext';done.id='dvdone';im.draggable=false;prev.setAttribute('aria-label','Previous dim photo');next.setAttribute('aria-label','Next dim photo');
  bar.append(prev,next,cap,done);st.append(im,msg);o.append(bar,st);document.body.append(o);
  const P=new Map();DV={o,cap,st,im,msg,prev,next,s:0,x:0,y:0,f:0,P,tap:null};
  const at=e=>{const r=st.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top}};
  const pair=()=>{const[a,b]=[...P.values()];return{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)||1}};
  st.onpointerdown=e=>{if(e.button)return;e.preventDefault();try{st.setPointerCapture(e.pointerId)}catch(_){}const q=at(e);if(P.size>1)P.clear();P.set(e.pointerId,q);DV.tap=P.size===1?{...q,t:Date.now()}:null};
  st.onpointermove=e=>{if(!P.has(e.pointerId))return;const q=at(e),two=P.size===2,a=two&&pair(),old=P.get(e.pointerId);P.set(e.pointerId,q);
   if(two){const b=pair();DV.x+=b.x-a.x;DV.y+=b.y-a.y;dvZoom(b.x,b.y,b.d/a.d)}else{DV.x+=q.x-old.x;DV.y+=q.y-old.y;dvDraw()}if(DV.tap&&Math.hypot(q.x-DV.tap.x,q.y-DV.tap.y)>10)DV.tap=null};
  const up=e=>{if(!P.delete(e.pointerId)||e.type!=='pointerup')return;const t=DV.tap,l=DV.last;DV.tap=null;DV.last=null;if(!t||Date.now()-t.t>350)return;
   if(l&&Date.now()-l.t<400&&Math.hypot(l.x-t.x,l.y-t.y)<40){if(DV.s>DV.f*1.05)dvFit();else dvZoom(t.x,t.y,3)}else DV.last={x:t.x,y:t.y,t:Date.now()}};
  st.onpointerup=st.onpointercancel=up;st.addEventListener('wheel',e=>{e.preventDefault();const q=at(e);dvZoom(q.x,q.y,Math.exp(-e.deltaY*.0015))},{passive:false});
  prev.onclick=()=>dvStep(-1);next.onclick=()=>dvStep(1);done.onclick=dvClose;addEventListener('resize',()=>{if(o.style.display!=='none')dvFit()});
  addEventListener('keydown',e=>{if(o.style.display==='none')return;if(e.key==='Escape')dvClose();else if(e.key==='ArrowLeft')dvStep(-1);else if(e.key==='ArrowRight')dvStep(1);else return;e.stopImmediatePropagation();e.preventDefault()},true)}
 document.activeElement?.blur?.();DV.p=p;DV.id=id;DV.o.style.display='flex';dvShow()}
function dvClose(){DV.o.style.display='none';DV.P.clear();DV.id=null;DV.im.removeAttribute('src');if(DV.big){URL.revokeObjectURL(DV.big);DV.big=null}}
function dvStep(k){const a=DV.p.mp||[],i=a.findIndex(m=>m.id===DV.id)+k;if(a[i]){DV.id=a[i].id;dvShow()}}
function dvFit(){const r=DV.st.getBoundingClientRect();if(!DV.w)return;DV.f=DV.s=Math.min(r.width/DV.w,r.height/DV.h);DV.x=DV.y=0;dvDraw()}
function dvZoom(x,y,k){if(!DV.w)return;const s=Math.min(Math.max(DV.s*k,DV.f),DV.f*12);k=s/DV.s;DV.x=x-(x-DV.x)*k;DV.y=y-(y-DV.y)*k;DV.s=s;dvDraw()}
function dvDraw(){if(!DV.w)return;const r=DV.st.getBoundingClientRect(),w=DV.w*DV.s,h=DV.h*DV.s,keep=(v,a,b)=>b<=a?(a-b)/2:Math.min(0,Math.max(a-b,v));DV.x=keep(DV.x,r.width,w);DV.y=keep(DV.y,r.height,h);   // the photo never slides off the screen
 Object.assign(DV.im.style,{width:w+'px',height:h+'px',left:DV.x+'px',top:DV.y+'px'})}
async function dvShow(){const p=DV.p,id=DV.id,a=p.mp||[],i=a.findIndex(m=>m.id===id),m=a[i];if(!m)return dvClose();DV.cap.textContent='M'+m.n+' ('+(i+1)+' of '+a.length+')'+(m.t?': '+m.t:'')+(m.v?' = '+m.v:'');
 DV.prev.style.opacity=i?1:.35;DV.next.style.opacity=i<a.length-1?1:.35;DV.w=0;DV.P.clear();DV.last=null;DV.im.style.width='0';if(DV.big){URL.revokeObjectURL(DV.big);DV.big=null}
 const load=u=>new Promise((ok,no)=>{const q=new Image();q.onload=()=>ok(q);q.onerror=no;q.src=u}),here=()=>DV.id===id;DV.msg.textContent='Loading...';
 try{const q=await load(m.local);if(!here())return;DV.msg.textContent='';DV.w=q.naturalWidth;DV.h=q.naturalHeight;DV.im.src=m.local;dvFit()}catch(_){if(here())DV.msg.textContent='This photo could not be opened.';return}
 // then the full size original, if it is kept here: sharper when zoomed in
 let u=null;try{const r=await S.get?.('blob',okey(p.id+'|'+id));if(!r?.blob||!here())return;u=URL.createObjectURL(r.blob);const q=await load(u);if(!here()||q.naturalWidth<=DV.w||Math.abs(q.naturalWidth/q.naturalHeight-DV.w/DV.h)>.02){URL.revokeObjectURL(u);return}
  const k=DV.w/q.naturalWidth;DV.w=q.naturalWidth;DV.h=q.naturalHeight;DV.s*=k;DV.f*=k;DV.big=u;DV.im.src=u;dvDraw()}catch(_){if(u)URL.revokeObjectURL(u)}}
// ---------- photo editor: zoom + numbered dimension lines ----------
let showD=true,showN=true;try{const z=JSON.parse(localStorage.roofshow||'{}');if(z.d===false)showD=false;if(z.n===false)showN=false}catch(e){}
const pe=$('pe'),pc=$('pc');let pcx=pc.getContext('2d');let pdpr=1;const EP=new Map();
let pRect=()=>$('pcw').getBoundingClientRect();
const pLocal=e=>{const r=pRect();return{x:e.clientX-r.left,y:e.clientY-r.top,cx:e.clientX,cy:e.clientY}};
const toS=n=>({x:ed.ox+n[0]*ed.img.width*ed.s,y:ed.oy+n[1]*ed.img.height*ed.s});
const toN=(x,y)=>[Math.min(Math.max((x-ed.ox)/(ed.img.width*ed.s),0),1),Math.min(Math.max((y-ed.oy)/(ed.img.height*ed.s),0),1)];
function peOpen(kid,owner){
 const pin=owner||pins.get(openId);const p=(kid&&kid.id)?kid:pin;if(!p||!pin)return;const u=(p.local||'');if(!u)return;
 const im=new Image();im.onload=()=>{p.dims=(p.dims||[]).map(d=>({a:[d.a[0],d.a[1]],b:[d.b[0],d.b[1]],t:d.t||''}));p.notes=(p.notes||[]).map(n=>({a:[n.a[0],n.a[1]],t:n.t||''}));p.quads=(p.quads||[]).map(z=>({...z,q:z.q.map(a=>[a[0],a[1]])}));ed={p,pin,live:true,qsel:-1,qfree:-1,qt:0,img:im,s:1,ox:0,oy:0,mode:'line',pending:null,sel:-1,nsel:-1,drag:null,dirty:false,tt:0};
  pe.style.display='flex';peMode(S.readonly?'pan':p.quads.length&&!p.dims.length?'quad':'line');peShow(true);peResize();peFit();peList();peDraw()};im.src=u;
}
function peResize(){const r=pRect();pdpr=window.devicePixelRatio||1;pc.width=Math.round(r.width*pdpr);pc.height=Math.round(r.height*pdpr);pc.style.width=r.width+'px';pc.style.height=r.height+'px';if(ed)peDraw()}
function peFit(){const r=pRect();ed.s=Math.min(r.width/ed.img.width,r.height/ed.img.height);ed.ox=(r.width-ed.img.width*ed.s)/2;ed.oy=(r.height-ed.img.height*ed.s)/2;ed.fit=true}
/* the list below grows and shrinks: keep the whole photo in view, unless it has been zoomed or moved */
new ResizeObserver(()=>{if(!ed||!ed.live||ed.drag)return;const f=ed.fit;peResize();if(f){peFit();peDraw()}}).observe($('pcw'));
function peMode(m){if(ed){ed.mode=m;ed.pending=null}$('peLine').classList.toggle('on',m==='line');$('peNote').classList.toggle('on',m==='note');$('pePan').classList.toggle('on',m==='pan');$('peQuad').classList.toggle('on',m==='quad');$('peMsg').textContent=m==='quad'?(ed?.qfree>=0?QDOTS:QHOLD):m==='line'?'Tap start, then end, of a dimension line.':m==='note'?'Tap the photo to place a note.':'Drag to move the photo.';if(ed)peDraw()}
function peShow(noList){try{localStorage.roofshow=JSON.stringify({d:showD,n:showN})}catch(e){}$('peShD').classList.toggle('on',showD);$('peShN').classList.toggle('on',showN);if(ed&&!noList){peList();peDraw()}}
function peSave(){if(!ed)return;clearTimeout(ed.tt);ed.tt=setTimeout(()=>{persist(ed.pin);ed.dirty=false},600);ed.dirty=true}
function peSelRows(){[...$('pl').children].forEach(c=>{const k=c.dataset.k;if(k)c.classList.toggle('sel',k==='d'+ed.sel||k==='n'+ed.nsel||k==='q'+ed.qsel)})}
function peList(){
 const L=$('pl');L.innerHTML='';const d=ed.p.dims,nt=ed.p.notes,qs=ed.p.quads;
 const head=t=>{const h=document.createElement('div');h.className='lh';h.textContent=t;L.appendChild(h)};
 if(qs.length)head('Quadltrls: give the wall its width and height, and the rest is worked out');
 qs.forEach((x,i)=>{const row=document.createElement('div');row.className='drow qrow'+(i===ed.qsel?' sel':'');row.dataset.k='q'+i;
  const n=document.createElement('div');n.className='num';n.textContent='Q'+(i+1);n.style.background=QC[x.k]||QC.Other;n.onclick=()=>{ed.qsel=i;peDraw();peSelRows()};
  const k=document.createElement('select');k.append(...Object.keys(QC).map(z=>new Option(z,z)));k.value=x.k;k.disabled=!!S.readonly;k.onchange=()=>{x.k=k.value;ed.qsel=i;peSave();peList();peDraw()};row.append(n,k);
  const box=(key,ph,cls)=>{const t=document.createElement('input');t.type='text';t.placeholder=ph;t.value=x[key]||'';t.className=cls;t.addEventListener('focus',()=>{ed.qsel=i;peDraw();peSelRows()});
   t.addEventListener('input',()=>{x[key]=cls==='qs'?t.value.replace(',','.'):t.value;peSave();qOut();peDraw()});row.append(t)};
  if(x.k==='Wall'){box('w','Width m','qs');box('h','Height m','qs')}else box('t','Name (optional)','qn');
  const del=document.createElement('button');del.textContent='\u00D7';del.setAttribute('aria-label','Delete quadltrl '+(i+1));del.onclick=()=>{qs.splice(i,1);ed.qsel=ed.qfree=-1;peSave();peList();peDraw()};if(!S.readonly)row.append(del);
  const o=document.createElement('div');o.className='qout';row.append(o);L.appendChild(row)});
 if(qs.length)qOut();
 if(showD){if(d.length)head('Dimensions');
  d.forEach((x,i)=>{const row=document.createElement('div');row.className='drow'+(i===ed.sel?' sel':'');row.dataset.k='d'+i;
   const n=document.createElement('div');n.className='num';n.textContent=i+1;
   const inp=document.createElement('input');inp.type='text';inp.placeholder='Dimension, e.g. 450 mm';inp.value=x.t||'';
   inp.addEventListener('focus',()=>{ed.sel=i;ed.nsel=-1;peDraw();peSelRows()});
   inp.addEventListener('input',()=>{x.t=inp.value;peSave();peDraw()});
   const del=document.createElement('button');del.textContent='\u00D7';del.setAttribute('aria-label','Delete line '+(i+1));
   del.onclick=()=>{d.splice(i,1);ed.sel=-1;peSave();peList();peDraw()};
   row.append(n,inp,del);L.appendChild(row)})}
 if(showN){if(nt.length)head('Notes');
  nt.forEach((x,i)=>{const row=document.createElement('div');row.className='drow nrow'+(i===ed.nsel?' sel':'');row.dataset.k='n'+i;
   const n=document.createElement('div');n.className='num';n.textContent='N'+(i+1);
   const ta=document.createElement('textarea');ta.placeholder='Note text';ta.value=x.t||'';
   ta.addEventListener('focus',()=>{ed.nsel=i;ed.sel=-1;peDraw();peSelRows()});
   ta.addEventListener('input',()=>{x.t=ta.value;peSave();peDraw()});
   const del=document.createElement('button');del.textContent='\u00D7';del.setAttribute('aria-label','Delete note '+(i+1));
   del.onclick=()=>{nt.splice(i,1);ed.nsel=-1;peSave();peList();peDraw()};
   row.append(n,ta,del);L.appendChild(row)})}
 if(!L.children.length)L.textContent=(!d.length&&!nt.length)?'No dimension lines or notes yet. Use Add line, Add note or Quadltrl.':'Dimensions and notes are hidden. Use the Dims and Notes buttons to show them.';
}
function wrapText(t,maxW){const out=[];String(t||'').split('\n').forEach(par=>{let line='';par.split(' ').forEach(w=>{const test=line?line+' '+w:w;if(line&&pcx.measureText(test).width>maxW){out.push(line);line=w}else line=test});out.push(line)});return out}
/* quadltrls: four dragged corners round a wall, window or door. With the wall's width and height, everything else on that wall is worked out through its perspective */
const QC={Wall:'#ff5fb0',Window:'#4db8ff',Door:'#ffb020',Other:'#8ee000'};
export function quadSizes(quads){const out=(quads||[]).map(()=>null),num=t=>parseFloat(String(t||'').replace(',','.'));
 const walls=(quads||[]).map((z,i)=>({z,i,w:num(z.w),h:num(z.h)})).filter(o=>o.z.k==='Wall'&&o.w>0&&o.h>0).map(o=>({...o,H:homog(o.z.q,[[0,0],[o.w,0],[o.w,o.h],[0,o.h]])})).filter(o=>o.H);
 (quads||[]).forEach((z,i)=>{if(z.k==='Wall')return;const cx=z.q.reduce((s,a)=>s+a[0],0)/4,cy=z.q.reduce((s,a)=>s+a[1],0)/4,o=walls.find(o=>inPoly(cx,cy,o.z.q));if(!o)return;
  const P=z.q.map(a=>app3(o.H,a[0],a[1])),xs=P.map(a=>a[0]).sort((a,b)=>a-b),ys=P.map(a=>a[1]).sort((a,b)=>a-b),l=(xs[0]+xs[1])/2,rr=(xs[2]+xs[3])/2,t=(ys[0]+ys[1])/2,b=(ys[2]+ys[3])/2;
  if(![l,rr,t,b].every(isFinite))return;out[i]={wall:o.i,left:l,width:rr-l,right:o.w-rr,sill:o.h-b,height:b-t,above:t}});return out}
export const quadText=(quads,i,s=quadSizes(quads)[i])=>{const z=quads[i],f=v=>v.toFixed(2);return z.k==='Wall'?(z.w&&z.h?z.w+' x '+z.h+' m':''):s?'~'+f(s.width)+' wide x '+f(s.height)+' high; '+f(s.left)+' from left, '+f(s.right)+' from right; '+f(s.sill)+' above floor':''};
function qOut(){if(!ed)return;const s=quadSizes(ed.p.quads),any=ed.p.quads.some(z=>z.k==='Wall');[...$('pl').querySelectorAll('.qout')].forEach((o,i)=>{const z=ed.p.quads[i];if(!z)return;o.textContent=z.k==='Wall'?'':quadText(ed.p.quads,i,s[i])||(any?'Sizes show once the wall has a width and height.':'')})}
/* the same rule as for a box on the plan: a press and hold brings up the white dots and changes nothing; then a dot or the label can be dragged; the dots go after 5 seconds */
const QDOTS='Drag a white dot onto a corner, or the Q label to move it all.',QHOLD='Press and hold a shape until white dots show, then let go and drag a dot. Tap Quadltrl for a new one.';
const qStay=()=>{if(!ed)return;clearTimeout(ed.qt);const e0=ed;ed.qt=setTimeout(()=>{if(ed!==e0)return;ed.qfree=-1;if(ed.mode==='quad')$('peMsg').textContent=QHOLD;peDraw()},5000)};
const segD=(x,y,a,b)=>{const dx=b.x-a.x,dy=b.y-a.y,t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy||1)));return Math.hypot(x-a.x-t*dx,y-a.y-t*dy)};
/* the shape under the finger: its edge or label, else the inside of a window or door; the wall only by its edge or label */
function quadAt(x,y){let best=-1,bd=22;ed.p.quads.forEach((z,i)=>{const s=z.q.map(toS),m=qMid(z),d=Math.min(Math.hypot(x-m.x,y-m.y),...s.map((a,j)=>segD(x,y,a,s[(j+1)%4])));if(d<bd){bd=d;best=i}});
 if(best<0)ed.p.quads.forEach((z,i)=>{if(z.k!=='Wall'&&inPoly(x,y,z.q.map(a=>{const s=toS(a);return[s.x,s.y]})))best=i});return best}
function quadAdd(){if(!ed||S.readonly)return;const r=pRect(),a=Math.min(r.width,r.height)*.22,x=r.width/2,y=r.height/2,n=(X,Y)=>[(X-ed.ox)/(ed.img.width*ed.s),(Y-ed.oy)/(ed.img.height*ed.s)];
 ed.p.quads.push({k:ed.p.quads.some(z=>z.k==='Wall')?'Window':'Wall',t:'',w:'',h:'',q:[n(x-a,y-a),n(x+a,y-a),n(x+a,y+a),n(x-a,y+a)]});ed.qsel=ed.qfree=ed.p.quads.length-1;qStay();ed.sel=ed.nsel=-1;peMode('quad');peSave();peList();peDraw();$('pl').querySelector('[data-k="q'+ed.qsel+'"]')?.scrollIntoView({block:'nearest'})}
const qMid=z=>{const s=z.q.map(toS);return{x:s.reduce((a,b)=>a+b.x,0)/4,y:s.reduce((a,b)=>a+b.y,0)/4}};
function quadDraw(u){(ed.p.quads||[]).forEach((z,i)=>{const s=z.q.map(toS),col=QC[z.k]||QC.Other,on=ed.live&&i===ed.qsel;
  for(const[c,w]of[['#000',on?5:Math.max(2,4*u)],[col,on?2.5:Math.max(1,2*u)]]){pcx.strokeStyle=c;pcx.lineWidth=w;pcx.lineJoin='round';pcx.beginPath();s.forEach((a,j)=>j?pcx.lineTo(a.x,a.y):pcx.moveTo(a.x,a.y));pcx.closePath();pcx.stroke()}
  if(ed.live&&i===ed.qfree)for(const a of s){pcx.beginPath();pcx.arc(a.x,a.y,13,0,7);pcx.fillStyle='rgba(255,255,255,.4)';pcx.fill();pcx.lineWidth=4;pcx.strokeStyle='#000';pcx.stroke();pcx.lineWidth=2.5;pcx.strokeStyle='#fff';pcx.stroke()}
  const m=qMid(z),R=Math.max(8,14*u);pcx.beginPath();pcx.arc(m.x,m.y,R,0,7);pcx.fillStyle=col;pcx.fill();pcx.lineWidth=Math.max(1,2*u);pcx.strokeStyle='#000';pcx.stroke();pcx.fillStyle='#000';pcx.font='bold '+Math.max(8,12*u)+'px Arial';pcx.textAlign='center';pcx.textBaseline='middle';pcx.fillText('Q'+(i+1),m.x,m.y+.5)});
 // a magnifier while a corner is dragged, because the finger covers it
 const d=ed.drag;if(ed.live&&d?.kind==='qc'&&d.changed){const z=ed.p.quads[d.i],a=toS(z.q[d.k]),r=pRect(),M=130,g=3,x0=a.x<r.width/2?r.width-M-8:8,y0=8;pcx.save();pcx.beginPath();pcx.rect(x0,y0,M,M);pcx.clip();pcx.fillStyle='#111';pcx.fillRect(x0,y0,M,M);
  const cx0=x0+M/2,cy0=y0+M/2,T=q=>({x:cx0+(q.x-a.x)*g,y:cy0+(q.y-a.y)*g}),o=T({x:ed.ox,y:ed.oy});pcx.drawImage(ed.img,o.x,o.y,ed.img.width*ed.s*g,ed.img.height*ed.s*g);pcx.lineWidth=1.5;pcx.strokeStyle=QC[z.k]||QC.Other;pcx.beginPath();for(const j of[(d.k+3)%4,(d.k+1)%4]){const b=T(toS(z.q[j]));pcx.moveTo(cx0,cy0);pcx.lineTo(b.x,b.y)}pcx.stroke();
  pcx.beginPath();pcx.arc(cx0,cy0,3,0,7);pcx.fillStyle='#fff';pcx.fill();pcx.restore();pcx.lineWidth=3;pcx.strokeStyle='#fff';pcx.strokeRect(x0,y0,M,M)}}
function peDraw(){
 if(!ed)return;const r=pRect();pcx.setTransform(pdpr,0,0,pdpr,0,0);pcx.fillStyle='#111';pcx.fillRect(0,0,r.width,r.height);
 pcx.imageSmoothingQuality='high';pcx.drawImage(ed.img,ed.ox,ed.oy,ed.img.width*ed.s,ed.img.height*ed.s);
 const f0=Math.min(r.width/ed.img.width,r.height/ed.img.height),u=Math.min(1,Math.max(.3,ed.s/(f0*3)));
 if(showD)ed.p.dims.forEach((d,i)=>{
  const a=toS(d.a),b=toS(d.b),col=i===ed.sel?'#ffee00':'#00e5e5';
  const ang=Math.atan2(b.y-a.y,b.x-a.x),nx=-Math.sin(ang)*9*u,ny=Math.cos(ang)*9*u;
  [['#000',Math.max(2.5,6*u)],[col,Math.max(1,2.5*u)]].forEach(([c,w])=>{pcx.strokeStyle=c;pcx.lineWidth=w;pcx.lineCap='round';pcx.beginPath();pcx.moveTo(a.x,a.y);pcx.lineTo(b.x,b.y);
   pcx.moveTo(a.x+nx,a.y+ny);pcx.lineTo(a.x-nx,a.y-ny);pcx.moveTo(b.x+nx,b.y+ny);pcx.lineTo(b.x-nx,b.y-ny);pcx.stroke()});
  [a,b].forEach(q=>{pcx.beginPath();pcx.arc(q.x,q.y,Math.max(2.5,5*u),0,7);pcx.fillStyle=col;pcx.fill();pcx.lineWidth=Math.max(1,1.5*u);pcx.strokeStyle='#000';pcx.stroke()});
  const mx=(a.x+b.x)/2,my=(a.y+b.y)/2;
  pcx.beginPath();pcx.arc(mx,my,Math.max(7,12*u),0,7);pcx.fillStyle=col;pcx.fill();pcx.lineWidth=Math.max(1,2*u);pcx.strokeStyle='#000';pcx.stroke();
  pcx.fillStyle='#000';pcx.font='bold '+Math.max(9,14*u)+'px Arial';pcx.textAlign='center';pcx.textBaseline='middle';pcx.fillText(i+1,mx,my+1);
  if(d.t){const fs=Math.max(10,15*u),ox=Math.max(10,16*u);pcx.font='bold '+fs+'px Arial';pcx.textAlign='left';pcx.lineWidth=Math.max(2,4*u);pcx.strokeStyle='#000';pcx.strokeText(d.t,mx+ox,my);pcx.fillStyle=col;pcx.fillText(d.t,mx+ox,my)}
 });
 if(showN)ed.p.notes.forEach((nn,i)=>{
  const q=toS(nn.a),col=i===ed.nsel?'#ffee00':'#ff9900',R=Math.max(5,8*u);
  pcx.beginPath();pcx.moveTo(q.x,q.y-R);pcx.lineTo(q.x+R,q.y);pcx.lineTo(q.x,q.y+R);pcx.lineTo(q.x-R,q.y);pcx.closePath();pcx.fillStyle=col;pcx.fill();pcx.lineWidth=Math.max(1,2*u);pcx.strokeStyle='#000';pcx.stroke();
  const fs=Math.max(10,14*u);pcx.font='bold '+fs+'px Arial';pcx.textBaseline='top';pcx.textAlign='left';
  const lines=wrapText('N'+(i+1)+(nn.t?': '+nn.t:''),Math.max(110,200*Math.max(u,.6))),lh=fs*1.2,pad=Math.max(3,5*u);
  let bw=0;lines.forEach(l=>{bw=Math.max(bw,pcx.measureText(l).width)});bw+=pad*2;const bh=lines.length*lh+pad*2;
  let bx=q.x+R+4,by=q.y-bh/2;if(bx+bw>r.width-2)bx=q.x-R-4-bw;if(by<2)by=2;if(by+bh>r.height-2)by=r.height-2-bh;
  pcx.fillStyle='rgba(255,255,255,.92)';pcx.fillRect(bx,by,bw,bh);pcx.lineWidth=Math.max(1,2*u);pcx.strokeStyle=col;pcx.strokeRect(bx,by,bw,bh);
  pcx.fillStyle='#000';lines.forEach((l,k)=>pcx.fillText(l,bx+pad,by+pad+k*lh))});
 quadDraw(u);
 if(ed.pending){const q=toS(ed.pending);pcx.beginPath();pcx.arc(q.x,q.y,7,0,7);pcx.fillStyle='#ff4081';pcx.fill();pcx.lineWidth=2;pcx.strokeStyle='#fff';pcx.stroke()}
}
function peHit(x,y){
 let best=null,bd=1e9;
 const f=ed.p.quads[ed.qfree];if(f){f.q.forEach((a,k)=>{const s=toS(a),dd=Math.hypot(x-s.x,y-s.y);if(dd<=34&&dd<bd){bd=dd;best={i:ed.qfree,k,quad:'qc'}}});if(best)return best;const m=qMid(f);if(Math.hypot(x-m.x,y-m.y)<=24)return{i:ed.qfree,k:-1,quad:'qm'}}
 if(showN){ed.p.notes.forEach((n,i)=>{const s=toS(n.a),dd=Math.hypot(x-s.x,y-s.y);if(dd<=22&&dd<bd){bd=dd;best={i,k:'note'}}});if(best)return best}
 if(!showD)return null;
 ed.p.dims.forEach((d,i)=>{['a','b'].forEach(k=>{const s=toS(d[k]),dd=Math.hypot(x-s.x,y-s.y);if(dd<=22&&dd<bd){bd=dd;best={i,k}}})});
 if(best)return best;
 ed.p.dims.forEach((d,i)=>{const a=toS(d.a),b=toS(d.b),dd=Math.hypot(x-(a.x+b.x)/2,y-(a.y+b.y)/2);if(dd<=20&&dd<bd){bd=dd;best={i,k:'lbl'}}});
 return best;
}
pc.addEventListener('pointerdown',e=>{if(!ed)return;if(e.isPrimary)EP.clear();pc.setPointerCapture(e.pointerId);const q=pLocal(e);const now=Date.now();for(const [k,v] of [...EP]){if(k!==e.pointerId&&now-(v.t||0)>1500)EP.delete(k)}if(!EP.size)ed.drag=null;q.t=now;EP.set(e.pointerId,q);
 if(EP.size>1){ed.drag={kind:'pinch'};$('peMsg').textContent='Two touches seen, lift all fingers and tap again.';return}
 clearTimeout(ed.ht);clearTimeout(ed.qt);const qi=ed.pending||S.readonly?-1:quadAt(q.x,q.y);
 const h=ed.pending||S.readonly?null:peHit(q.x,q.y);
 if(document.activeElement&&document.activeElement.tagName==='INPUT')document.activeElement.blur();
 if(h?.quad){ed.qsel=h.i;ed.sel=ed.nsel=-1;ed.drag={kind:h.quad,i:h.i,k:h.k,q0:ed.p.quads[h.i].q.map(a=>[a[0],a[1]]),sx:q.x,sy:q.y,cx0:q.cx,cy0:q.cy,moved:0};peSelRows();peDraw();return}
 if(qi>=0&&qi!==ed.qfree){const e0=ed;ed.ht=setTimeout(()=>{const d=ed===e0&&ed.drag;if(!d||EP.size!==1||d.moved>10||d.changed||d.kind==='pinch')return;ed.qfree=ed.qsel=qi;ed.sel=ed.nsel=-1;ed.drag={kind:'qready',moved:0};$('peMsg').textContent='White dots showing. Now let go.';peSelRows();peDraw()},400)}
 ed.drag=h?{kind:h.k==='note'?'note':(h.k==='lbl'?'lbl':'handle'),i:h.i,k:h.k,sx:q.x,sy:q.y,cx0:q.cx,cy0:q.cy,moved:0}:{kind:'bg',sx:q.x,sy:q.y,cx0:q.cx,cy0:q.cy,moved:0}});
pc.addEventListener('pointermove',e=>{if(!ed||!EP.has(e.pointerId)||!ed.drag)return;const q=pLocal(e),o=EP.get(e.pointerId),d=ed.drag;q.t=Date.now();
 if(d.kind==='pinch'&&EP.size==2){const old=[...EP.values()].map(z=>({...z}));EP.set(e.pointerId,q);const b=[...EP.values()];
  const d0=Math.hypot(old[0].x-old[1].x,old[0].y-old[1].y),d1=Math.hypot(b[0].x-b[1].x,b[0].y-b[1].y);
  const c0={x:(old[0].x+old[1].x)/2,y:(old[0].y+old[1].y)/2},c1={x:(b[0].x+b[1].x)/2,y:(b[0].y+b[1].y)/2};
  const k=d1/d0,ix=(c0.x-ed.ox)/ed.s,iy=(c0.y-ed.oy)/ed.s;ed.s=Math.min(Math.max(ed.s*k,.02),12);ed.ox=c1.x-ix*ed.s;ed.oy=c1.y-iy*ed.s;ed.fit=false;peDraw();return}
 EP.set(e.pointerId,q);if(d.kind==='qready')return;d.moved=Math.hypot(q.cx-d.cx0,q.cy-d.cy0);
 if(d.kind==='qc'||d.kind==='qm'){if(d.moved<4&&!d.changed)return;d.changed=true;const z=ed.p.quads[d.i],dx=(q.cx-d.cx0)/(ed.img.width*ed.s),dy=(q.cy-d.cy0)/(ed.img.height*ed.s),lim=t=>Math.min(2,Math.max(-1,t));   // the corner moves with the finger, not under it; it may lie outside the photo
  z.q=d.q0.map((a,j)=>d.kind==='qm'||j===d.k?[lim(a[0]+dx),lim(a[1]+dy)]:a);qOut();peDraw()}
 else if(d.kind==='handle'){if(d.moved<7&&!d.changed)return;ed.p.dims[d.i][d.k]=toN(q.x,q.y);ed.sel=d.i;d.changed=true;peDraw()}
 else if(d.kind==='note'){if(d.moved<7&&!d.changed)return;ed.p.notes[d.i].a=toN(q.x,q.y);ed.nsel=d.i;ed.sel=-1;d.changed=true;peDraw()}
 else if(d.kind==='bg'){if(ed.mode==='pan'||d.moved>(ed.mode==='quad'?6:16)){ed.ox+=q.cx-o.cx;ed.oy+=q.cy-o.cy;ed.fit=false;peDraw()}}});
function peUp(e){if(!ed||!EP.has(e.pointerId))return;EP.delete(e.pointerId);clearTimeout(ed.ht);if(ed.qfree>=0)qStay();const d=ed.drag;if(!d)return;
 if(d.kind==='qready'){ed.drag=null;$('peMsg').textContent=QDOTS;$('pl').querySelector('[data-k="q'+ed.qfree+'"]')?.scrollIntoView({block:'nearest'});peDraw();return}
 if(d.kind==='pinch'){if(EP.size<2){EP.clear();ed.drag=null}return}
 ed.drag=null;
 if((d.kind==='qc'||d.kind==='qm')&&(d.changed||ed.mode!=='line')){if(d.changed)peSave();peDraw();$('pl').querySelector('[data-k="q'+d.i+'"]')?.scrollIntoView({block:'nearest'})}
 else if((d.kind==='handle'||d.kind==='note')&&d.changed){peSave()}
 else if(d.kind==='note'){ed.nsel=d.i;ed.sel=-1;peList();peDraw();const r=$('pl').querySelector('[data-k="n'+d.i+'"]');if(r)r.scrollIntoView({block:'nearest'})}
 else if(d.kind==='lbl'||(d.kind==='handle'&&!d.changed&&ed.mode!=='line')){ed.sel=d.i;ed.nsel=-1;peList();peDraw();const r=$('pl').querySelector('[data-k="d'+d.i+'"]');if(r)r.scrollIntoView({block:'nearest'})}
 else if(d.kind==='bg'&&d.moved<=6&&ed.mode==='quad'){const q=pLocal(e),i=quadAt(q.x,q.y);if(i>=0){ed.qsel=i;peSelRows();$('peMsg').textContent=i===ed.qfree?QDOTS:QHOLD}peDraw()}
 else if(d.kind==='bg'&&d.moved<=16&&ed.mode==='note'&&e.type==='pointerup'){const q=pLocal(e);ed.p.notes.push({a:toN(q.x,q.y),t:''});if(!showN){showN=true;peShow(true)}ed.nsel=ed.p.notes.length-1;ed.sel=-1;peSave();peList();peDraw();$('peMsg').textContent='Type the note below, or tap to place another.';const r=$('pl').querySelector('[data-k="n'+ed.nsel+'"]');if(r)r.scrollIntoView({block:'nearest'})}
 else if((d.kind==='bg'||d.kind==='handle'||d.kind==='qc'||d.kind==='qm')&&d.moved<=16&&ed.mode==='line'&&(e.type==='pointerup'||(e.type==='pointercancel'&&d.moved<=6))){
  const q=pLocal(e);const n=toN(q.x,q.y);
  if(!ed.pending){ed.pending=n;$('peMsg').textContent='Now tap the end point.'}
  else{ed.p.dims.push({a:ed.pending,b:n,t:''});ed.pending=null;ed.sel=ed.p.dims.length-1;ed.nsel=-1;if(!showD){showD=true;peShow(true)}peSave();peList();$('peMsg').textContent='Type the dimension below, or tap the next start.';const r=$('pl').querySelector('[data-k="d'+ed.sel+'"]');if(r)r.scrollIntoView({block:'nearest'})}
  peDraw()}
 else if(ed.mode==='line'&&e.type!=='lostpointercapture'){$('peMsg').textContent='Tap not used ('+e.type+', '+d.kind+', moved '+Math.round(d.moved)+'). Try again.'}}
pc.addEventListener('lostpointercapture',peUp);pc.addEventListener('pointerup',peUp);pc.addEventListener('pointercancel',peUp);
pc.addEventListener('wheel',e=>{if(!ed)return;e.preventDefault();const q=pLocal(e),ix=(q.x-ed.ox)/ed.s,iy=(q.y-ed.oy)/ed.s;ed.s=Math.min(Math.max(ed.s*Math.exp(-e.deltaY*.0015),.02),12);ed.ox=q.x-ix*ed.s;ed.oy=q.y-iy*ed.s;ed.fit=false;peDraw()},{passive:false});
export const keepNow=()=>persist();
/* for Make room: open one point's photo with the corner shapes, put a first Wall shape on it if there is none, and say when it is closed */
let peAfter=null;
export function corners(id,after){const p=pins.get(id);if(!p?.local)return after();peOpen(null,p);const t0=Date.now(),wait=()=>{if(!ed||ed.p!==p){if(Date.now()-t0<8000)setTimeout(wait,40);else after();return}peAfter=after;peMode('quad');
  if(!p.quads.some(z=>z.k==='Wall')&&!S.readonly){p.quads.unshift({k:'Wall',t:'',w:'',h:'',q:[[.12,.12],[.88,.12],[.88,.88],[.12,.88]]});ed.qsel=ed.qfree=0;qStay();peSave();peList();peMode('quad');$('peMsg').textContent='Drag the 4 white dots to the corners of the wall: 2 at the ceiling, 2 at the floor. Then Quadltrl for each window or door, then Done.'}};wait()}
function peClose(){if(!ed)return;const back=peAfter;peAfter=null;if(back)queueMicrotask(back);clearTimeout(ed.tt);clearTimeout(ed.qt);clearTimeout(ed.ht);if(ed.dirty){persist(ed.pin)}const p=ed.p,wasKid=p!==ed.pin;ed=null;pe.style.display='none';EP.clear();
 if(wasKid){if(C)cList()}else editText(p);draw()}
$('bEdit').onclick=()=>peOpen();$('peDone').onclick=peClose;$('peLine').onclick=()=>peMode('line');$('peNote').onclick=()=>peMode('note');$('peShD').onclick=()=>{showD=!showD;peShow()};$('peShN').onclick=()=>{showN=!showN;peShow()};$('pePan').onclick=()=>peMode('pan');$('peQuad').onclick=quadAdd;
$('peFit').onclick=()=>{if(ed){peFit();peDraw()}};
$('peUndo').onclick=()=>{if(!ed)return;if(ed.pending){ed.pending=null;$('peMsg').textContent='Start cancelled.'}else if(ed.mode==='quad'){if(ed.p.quads.length){ed.p.quads.pop();ed.qsel=ed.qfree=-1;peSave();peList()}}else if(ed.mode==='note'&&ed.p.notes.length){ed.p.notes.pop();ed.nsel=-1;peSave();peList()}else if(ed.p.dims.length){ed.p.dims.pop();ed.sel=-1;peSave();peList()}peDraw()};
addEventListener('resize',()=>{if(ed)peResize()});
$('ph').onclick=()=>{if($('ph').getAttribute('src')&&Date.now()-openedAt>400)peOpen()};   // the tap that opened the point must not also open its photo

// ---------- composite: detail photos placed on their parent photo ----------
export function homog(src,dst){const A=[];for(let i=0;i<4;i++){const x=src[i][0],y=src[i][1],u=dst[i][0],v=dst[i][1];A.push([x,y,1,0,0,0,-u*x,-u*y,u]);A.push([0,0,0,x,y,1,-v*x,-v*y,v])}
 const n=8;for(let c=0;c<n;c++){let m=c;for(let r=c+1;r<n;r++)if(Math.abs(A[r][c])>Math.abs(A[m][c]))m=r;const t=A[c];A[c]=A[m];A[m]=t;const pv=A[c][c];if(Math.abs(pv)<1e-12)return null;
  for(let j=c;j<=n;j++)A[c][j]/=pv;for(let r=0;r<n;r++)if(r!==c){const f=A[r][c];if(f)for(let j=c;j<=n;j++)A[r][j]-=f*A[c][j]}}
 return[A[0][n],A[1][n],A[2][n],A[3][n],A[4][n],A[5][n],A[6][n],A[7][n],1]}
const mul3=(a,b)=>{const o=[];for(let i=0;i<3;i++)for(let j=0;j<3;j++)o.push(a[i*3]*b[j]+a[i*3+1]*b[3+j]+a[i*3+2]*b[6+j]);return o};
export const app3=(H,x,y)=>{const w=H[6]*x+H[7]*y+H[8];return[(H[0]*x+H[1]*y+H[2])/w,(H[3]*x+H[4]*y+H[5])/w]};
function inv3(m){const a=m[0],b=m[1],c=m[2],d=m[3],e=m[4],f=m[5],g=m[6],h=m[7],i=m[8];const A=e*i-f*h,B=-(d*i-f*g),Cc=d*h-e*g;const det=a*A+b*B+c*Cc;if(Math.abs(det)<1e-14)return null;
 return[A/det,-(b*i-c*h)/det,(b*f-c*e)/det,B/det,(a*i-c*g)/det,-(a*f-c*d)/det,Cc/det,-(a*h-b*g)/det,(a*e-b*d)/det]}
const m3d=H=>'matrix3d('+[H[0],H[3],0,H[6],H[1],H[4],0,H[7],0,0,1,0,H[2],H[5],0,H[8]].join(',')+')';
const inPoly=(x,y,P)=>{let c=false;for(let i=0,j=P.length-1;i<P.length;j=i++){if(((P[i][1]>y)!==(P[j][1]>y))&&(x<(P[j][0]-P[i][0])*(y-P[i][1])/(P[j][1]-P[i][1])+P[i][0]))c=!c}return c};
/* In-page photo placement: FAST corners + BRIEF descriptors + RANSAC similarity. No network needed. */
const MT=(()=>{
const PW=1600;
function scaled(img,w,h){let sw=img.naturalWidth||img.width,sh=img.naturalHeight||img.height,src=img;
 while(sw/2>w*1.01){const c=document.createElement('canvas');c.width=Math.ceil(sw/2);c.height=Math.ceil(sh/2);const x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(src,0,0,c.width,c.height);src=c;sw=c.width;sh=c.height}
 const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';x.drawImage(src,0,0,w,h);return x.getImageData(0,0,w,h).data}
function gray(img,w,h){const d=scaled(img,w,h),g=new Uint8Array(w*h);for(let i=0,j=0;j<g.length;i+=4,j++)g[j]=(d[i]*77+d[i+1]*150+d[i+2]*29)>>8;return g}
function box(g,w,h,r){const o=new Uint8Array(w*h),t=new Uint16Array(w*h),n=2*r+1;
 for(let y=0;y<h;y++){let s=0;const b=y*w;for(let x=-r;x<=r;x++)s+=g[b+Math.min(Math.max(x,0),w-1)];for(let x=0;x<w;x++){t[b+x]=s;s+=g[b+Math.min(x+r+1,w-1)]-g[b+Math.max(x-r,0)]}}
 for(let x=0;x<w;x++){let s=0;for(let y=-r;y<=r;y++)s+=t[Math.min(Math.max(y,0),h-1)*w+x];for(let y=0;y<h;y++){o[y*w+x]=Math.round(s/(n*n));s+=t[Math.min(y+r+1,h-1)*w+x]-t[Math.max(y-r,0)*w+x]}}
 return o}
const CI=[[0,-3],[1,-3],[2,-2],[3,-1],[3,0],[3,1],[2,2],[1,3],[0,3],[-1,3],[-2,2],[-3,1],[-3,0],[-3,-1],[-2,-2],[-1,-3]];
function fast(g,w,h,T,maxN){const B=18,sc=new Int32Array(w*h),off=CI.map(c=>c[1]*w+c[0]);const pts=[];
 for(let y=B;y<h-B;y++)for(let x=B;x<w-B;x++){const i=y*w+x,p=g[i];let hi=0,lo=0;
  for(let k=0;k<16;k+=4){const a=g[i+off[k]];if(a>p+T)hi++;else if(a<p-T)lo++}
  if(hi<2&&lo<2)continue;
  let run=0,best=0,s=0,m=0;// brighter
  for(let k=0;k<32;k++){const a=g[i+off[k&15]]-p;if(a>T){run++;if(k<16)s+=a-T;if(run>best)best=run}else run=0}
  let runD=0,bestD=0,sD=0;for(let k=0;k<32;k++){const a=p-g[i+off[k&15]];if(a>T){runD++;if(k<16)sD+=a-T;if(runD>bestD)bestD=runD}else runD=0}
  const v=best>=9?s:(bestD>=9?sD:0);if(v>0){sc[i]=v;pts.push(i)}}
 const out=[];for(const i of pts){const v=sc[i];let ok=true;for(let dy=-1;dy<=1&&ok;dy++)for(let dx=-1;dx<=1;dx++){if((dx||dy)&&sc[i+dy*w+dx]>v){ok=false;break}}if(ok)out.push([i%w,(i/w)|0,v])}
 // spread: keep strongest per 24px cell (up to 3), then global cap
 const cell=new Map();out.sort((a,b)=>b[2]-a[2]);const keep=[];for(const p of out){const key=((p[0]/24)|0)+','+((p[1]/24)|0),c=cell.get(key)||0;if(c<3){cell.set(key,c+1);keep.push(p)}}
 return keep.slice(0,maxN)}
let PAIRS=null;function pairs(){if(PAIRS)return PAIRS;let s=12345;const r=()=>{s=(s*1103515245+12345)&0x7fffffff;return s/0x7fffffff};
 PAIRS=new Int8Array(256*4);for(let i=0;i<256;i++)for(let j=0;j<4;j++){let v=0;for(let k=0;k<3;k++)v+=r()*2-1;PAIRS[i*4+j]=Math.max(-14,Math.min(14,Math.round(v*6)))}return PAIRS}
function brief(gb,w,pts){const P=pairs(),D=new Int32Array(pts.length*8);
 for(let n=0;n<pts.length;n++){const b=pts[n][1]*w+pts[n][0];for(let i=0;i<256;i++){const a=gb[b+P[i*4+1]*w+P[i*4]],c=gb[b+P[i*4+3]*w+P[i*4+2]];if(a<c)D[n*8+(i>>5)]|=(1<<(i&31))}}return D}
const pc=v=>{v=v-((v>>>1)&0x55555555);v=(v&0x33333333)+((v>>>2)&0x33333333);return(((v+(v>>>4))&0x0f0f0f0f)*0x01010101)>>>24};
function match(dk,nk,dp,np,ratio){const m=[];
 for(let i=0;i<nk;i++){let b1=999,b2=999,bj=-1;const o=i*8;
  for(let j=0;j<np;j++){const q=j*8;const d=pc(dk[o]^dp[q])+pc(dk[o+1]^dp[q+1])+pc(dk[o+2]^dp[q+2])+pc(dk[o+3]^dp[q+3])+pc(dk[o+4]^dp[q+4])+pc(dk[o+5]^dp[q+5])+pc(dk[o+6]^dp[q+6])+pc(dk[o+7]^dp[q+7]);
   if(d<b1){b2=b1;b1=d;bj=j}else if(d<b2)b2=d}
  if(bj>=0&&b1<=90&&b1<ratio*b2)m.push([i,bj])}
 return m}
function fitSim(S,T,idx){let n=idx.length,sx=0,sy=0,tx=0,ty=0;for(const i of idx){sx+=S[i][0];sy+=S[i][1];tx+=T[i][0];ty+=T[i][1]}sx/=n;sy/=n;tx/=n;ty/=n;
 let a=0,b=0,d=0;for(const i of idx){const x=S[i][0]-sx,y=S[i][1]-sy,u=T[i][0]-tx,v=T[i][1]-ty;a+=x*u+y*v;b+=x*v-y*u;d+=x*x+y*y}
 if(d<1e-6)return null;const A=a/d,Bv=b/d;return[A,Bv,tx-(A*sx-Bv*sy),ty-(Bv*sx+A*sy)]}
const ap=(M,x,y)=>[M[0]*x-M[1]*y+M[2],M[1]*x+M[0]*y+M[3]];
function ransac(S,T,thr){const n=S.length;if(n<6)return null;let best=null,bc=0,s=7;const rnd=m=>{s=(s*1664525+1013904223)>>>0;return s%m};
 for(let it=0;it<700;it++){const i=rnd(n);let j=rnd(n);if(i===j)continue;const dx=S[j][0]-S[i][0],dy=S[j][1]-S[i][1],d2=dx*dx+dy*dy;if(d2<400)continue;
  const ex=T[j][0]-T[i][0],ey=T[j][1]-T[i][1],A=(dx*ex+dy*ey)/d2,Bv=(dx*ey-dy*ex)/d2,sc=Math.hypot(A,Bv);if(sc<.55||sc>1.8||Math.abs(Math.atan2(Bv,A))>.35)continue;
  const M=[A,Bv,T[i][0]-(A*S[i][0]-Bv*S[i][1]),T[i][1]-(Bv*S[i][0]+A*S[i][1])];let c=0;
  for(let k=0;k<n;k++){const p=ap(M,S[k][0],S[k][1]);if(Math.hypot(p[0]-T[k][0],p[1]-T[k][1])<thr)c++}
  if(c>bc){bc=c;best=M}}
 if(!best)return null;
 for(let r=0;r<3;r++){const idx=[];for(let k=0;k<n;k++){const p=ap(best,S[k][0],S[k][1]);if(Math.hypot(p[0]-T[k][0],p[1]-T[k][1])<thr)idx.push(k)}if(idx.length<4)break;const M=fitSim(S,T,idx);if(!M)break;best=M;bc=idx.length}
 return{M:best,n:bc}}
const tick=()=>new Promise(r=>setTimeout(r,0));
async function place(parImg,kidImg,onProg,hint){
 const pw0=parImg.naturalWidth,ph0=parImg.naturalHeight,kw0=kidImg.naturalWidth,kh0=kidImg.naturalHeight;
 const sP=PW/Math.max(pw0,ph0),W=Math.round(pw0*sP),H=Math.round(ph0*sP);
 const gp=gray(parImg,W,H),pts=fast(gp,W,H,8,6000),dp=brief(box(box(gp,W,H,2),W,H,2),W,pts);
 const ptsP=hint?pts.filter(p=>p[0]/W>=hint[0]&&p[0]/W<=hint[2]&&p[1]/H>=hint[1]&&p[1]/H<=hint[3]):pts;const dpf=hint?brief(box(box(gp,W,H,2),W,H,2),W,ptsP):dp;let best=null;const fr=[.1,.125,.16,.2,.25,.32,.4,.5,.63,.8,1.0];
 for(let fi=0;fi<fr.length;fi++){
  if(onProg)onProg(fi/fr.length);await tick();
  const w=Math.max(60,Math.round(fr[fi]*PW)),h=Math.max(45,Math.round(w*kh0/kw0));if(w>1800||h>1800)continue;
  const gk=gray(kidImg,w,h),pk=fast(gk,w,h,8,2500);if(pk.length<12)continue;
  const dk=brief(box(box(gk,w,h,2),w,h,2),w,pk),m=match(dk,pk.length,dpf,ptsP.length,.9);if(m.length<8)continue;
  const S=m.map(a=>[pk[a[0]][0],pk[a[0]][1]]),T=m.map(a=>[ptsP[a[1]][0],ptsP[a[1]][1]]);
  const r=ransac(S,T,9);if(!r)continue;
  if(!best||r.n>best.n){const c=[[0,0],[w,0],[w,h],[0,h]].map(q=>ap(r.M,q[0],q[1]));best={n:r.n,m:m.length,q:c.map(p=>[p[0]/W,p[1]/H]),f:fr[fi]}}}
 if(onProg)onProg(1);
 if(!best)return{ok:false,conf:0,inliers:0};
 return{ok:best.n>=14,conf:Math.min(1,best.n/40),inliers:best.n,matches:best.m,q:best.q}}
return{place}})();

let C=null;const cw=$('cw'),cst=$('cstage'),csvg=$('csvg');
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const kidUrl=k=>k.local||'';
const cName=k=>k.name||('Detail '+(C.p.kids.indexOf(k)+1));
const cClamp=v=>Math.min(Math.max(v,C.s0*.8),C.s0*150);
function cOpen(){
 const p=pins.get(openId);if(!p)return;const u=(p.local||'');if(!u)return;
 p.kids=(p.kids||[]).map(k=>({id:k.id,asset:k.asset,local:k.local||null,pending:!!k.pending,full:k.full||'',parent:k.parent||'root',q:k.q.map(a=>[a[0],a[1]]),st:k.st||'unplaced',conf:k.conf||0,w:k.w,h:k.h,name:k.name||'',exif:k.exif||null,...kd(k)}));
 C={p,els:new Map(),s:1,s0:1,ox:0,oy:0,sel:null,boxes:true,mv:false,ptr:new Map(),drag:null,tt:0,dirty:false,rw:0,rh:0,order:[],Hs:new Map(),busy:false};
 cst.innerHTML='';cst.appendChild(csvg);csvg.style.display='block';const r=new Image();r.draggable=false;
 r.onload=()=>{r.onload=null;if(!C||C.p!==p)return;C.rw=r.naturalWidth;C.rh=r.naturalHeight;r.style.width=C.rw+'px';r.style.height=C.rh+'px';cst.style.width=C.rw+'px';cst.style.height=C.rh+'px';cBuildEls();cFit();cList()};
 if(!S.readonly)(async()=>{let n=0;for(const k of p.kids)if(!k.exif){const b=await original(p.id+'|'+k.id).catch(()=>null);if(b){const x=await exifOf(b);if(!x.err){k.exif=x;n++}}}if(n){persist(p);if(C&&C.p===p)cList()}})();
 C.rootUrl=u;r.src=u;cst.appendChild(r);C.root=r;$('cm').style.display='flex';$('cBox').classList.add('on');$('cMv').classList.remove('on');
 $('cMsg').textContent='Pinch to zoom. Detail photos fade in as you zoom.';
}
function cWantBig(){}
function cBuildEls(){
 [...cst.querySelectorAll('img.kid')].forEach(e=>e.remove());C.els.clear();
 C.p.kids.forEach(k=>{const im=new Image();im.className='kid';im.draggable=false;im.style.display='none';im.style.width=k.w+'px';im.style.height=k.h+'px';im.src=kidUrl(k);cst.appendChild(im);C.els.set(k.id,im)});
 cLayout();cView();cParOpts()}
function cFit(){const r=cw.getBoundingClientRect();C.s0=C.s=Math.min(r.width/C.rw,r.height/C.rh);C.ox=(r.width-C.rw*C.s)/2;C.oy=(r.height-C.rh*C.s)/2;cLayout();cView()}
function cLayout(){
 const kids=C.p.kids,Hs=new Map();Hs.set('root',{H:[1,0,0,0,1,0,0,0,1],w:C.rw,h:C.rh});
 const order=[],done=new Set(['root']);let g=0;
 while(order.length<kids.length&&g++<8){kids.forEach(k=>{if(done.has(k.id))return;if(done.has(k.parent)||!kids.some(x=>x.id===k.parent)){order.push(k);done.add(k.id)}})}
 order.forEach((k,i)=>{const par=Hs.get(k.parent)||Hs.get('root');const dst=k.q.map(a=>[a[0]*par.w,a[1]*par.h]);
  const Hl=homog([[0,0],[k.w,0],[k.w,k.h],[0,k.h]],dst);if(!Hl)return;Hs.set(k.id,{H:mul3(par.H,Hl),w:k.w,h:k.h});
  const el=C.els.get(k.id);if(el){el.style.transform=m3d(Hs.get(k.id).H);el.style.zIndex=i+1}});
 C.order=order.filter(k=>Hs.has(k.id));C.Hs=Hs}
function cQuadR(k){const e=C.Hs.get(k.id);if(!e)return null;return[[0,0],[k.w,0],[k.w,k.h],[0,k.h]].map(a=>app3(e.H,a[0],a[1]))}
function cQuad(k){const e=C.Hs.get(k.id);if(!e)return null;return[[0,0],[k.w,0],[k.w,k.h],[0,k.h]].map(a=>{const r=app3(e.H,a[0],a[1]);return[r[0]*C.s+C.ox,r[1]*C.s+C.oy]})}
function cView(){
 cst.style.transform='translate('+C.ox+'px,'+C.oy+'px) scale('+C.s+')';
 const r=cw.getBoundingClientRect(),vw=r.width,vh=r.height;let top='Main photo';
 C.order.forEach(k=>{const el=C.els.get(k.id);if(!el)return;const q=cQuad(k);if(!q)return;
  const xs=q.map(p=>p[0]),ys=q.map(p=>p[1]);const bw=Math.max(...xs)-Math.min(...xs);
  const w0=bw/vw*C.s0/C.s,lo=Math.max(.12,1.1*w0),hi=Math.max(.3,1.5*w0);   // never covers the main photo at Fit, fades in on zoom
  let a=Math.min(1,Math.max(0,(bw/vw-lo)/(hi-lo)));if(k.st==='unplaced')a=0;
  const vis=Math.max(...xs)>0&&Math.min(...xs)<vw&&Math.max(...ys)>0&&Math.min(...ys)<vh;
  const dg=C.drag,ghost=dg&&(dg.t==='handle'||dg.t==='body'||dg.t==='size')&&dg.k===k&&(dg.changed||dg.moved>=4);
  if(ghost){el.style.display='block';el.style.opacity=.5}
  else if(a<=.01||!vis){el.style.display='none'}else{el.style.display='block';el.style.opacity=a}
  if(a>.5&&vis)top=cName(k)});
 let h='';const u=1/C.s;
 if(C.boxes)C.order.forEach(k=>{const q=cQuadR(k);if(!q)return;const sel=k.id===C.sel,col=sel?'#ffe600':(k.st==='unplaced'?'#ff3b30':'#2ecc71');
  h+='<polygon points="'+q.map(p=>p[0].toFixed(1)+','+p[1].toFixed(1)).join(' ')+'" fill="'+(sel?'rgba(255,230,0,.10)':'none')+'" stroke="'+col+'" stroke-width="'+((sel?3:2)*u).toFixed(3)+'"'+(k.st==='unplaced'?' stroke-dasharray="'+(7*u).toFixed(2)+' '+(5*u).toFixed(2)+'"':'')+'/>';
  h+='<text x="'+(q[0][0]+4*u).toFixed(1)+'" y="'+(q[0][1]+16*u).toFixed(1)+'" font-size="'+(14*u).toFixed(2)+'" font-weight="bold" fill="'+col+'" stroke="#000" stroke-width="'+(.5*u).toFixed(3)+'">D'+(C.p.kids.indexOf(k)+1)+'</text>';
  if(sel&&!C.mv&&!S.readonly)q.forEach(p=>{h+='<circle cx="'+p[0].toFixed(1)+'" cy="'+p[1].toFixed(1)+'" r="'+(Math.min(11,Math.max(5,Math.hypot(q[2][0]-q[0][0],q[2][1]-q[0][1])/u*.15))*u).toFixed(2)+'" fill="#ffe600" fill-opacity=".85" stroke="#000" stroke-width="'+(2*u).toFixed(3)+'"/>'})});
 csvg.setAttribute('width',C.rw);csvg.setAttribute('height',C.rh);csvg.innerHTML=h;C.view=top;$('cMsg').dataset.v=top;
 if(!C.keepMsg)$('cMsg').textContent='Showing: '+top;}
function cParOpts(){const sel=$('cPar'),cur=C.sel||'root';sel.innerHTML='';
 const o=document.createElement('option');o.value='root';o.textContent='Attach to: Main photo';sel.appendChild(o);
 C.p.kids.forEach((k,i)=>{const o=document.createElement('option');o.value=k.id;o.textContent='Attach to: '+cName(k);sel.appendChild(o)});sel.value=[...sel.options].some(x=>x.value===cur)?cur:'root'}
function cDesc(id){const out=new Set([id]);let ch=true;while(ch){ch=false;C.p.kids.forEach(k=>{if(!out.has(k.id)&&out.has(k.parent)){out.add(k.id);ch=true}})}return out}
function cList(){
 const L=$('cl');L.innerHTML='';const ks=C.p.kids;
 if(!ks.length){L.textContent='No detail photos yet. Tap "Add detail photo". New photos attach to the photo named in the box next to it.';return}
 ks.forEach((k,i)=>{const row=document.createElement('div');row.className='drow krow'+(k.id===C.sel?' sel':'');row.dataset.k=k.id;
  const n=document.createElement('div');n.className='num';n.textContent='D'+(i+1);
  const inp=document.createElement('input');inp.type='text';inp.placeholder='Detail '+(i+1);inp.value=k.name||'';
  inp.addEventListener('input',()=>{k.name=inp.value;C.dirty=true;cSaveSoon();cParOpts()});
  inp.addEventListener('focus',()=>{if(C.sel!==k.id)cSelect(k.id,true)});
  const go=document.createElement('button');go.textContent='Go';go.onclick=()=>{cSelect(k.id);cGo(k)};
  const del=document.createElement('button');del.textContent='\u00D7';del.setAttribute('aria-label','Delete detail '+(i+1));
  del.onclick=()=>cDel(k,del);
  const st=document.createElement('small');st.textContent=k.st==='unplaced'?'Not placed':(k.st==='auto'?'Auto-placed'+(k.conf?' ('+Math.round(k.conf*100)+'%)':''):'Placed by hand');
  const ps=document.createElement('select');const bad=cDesc(k.id);
  [['root','on Main photo']].concat(ks.filter(x=>!bad.has(x.id)).map(x=>[x.id,'on '+cName(x)])).forEach(([v,t])=>{const o=document.createElement('option');o.value=v;o.textContent=t;ps.appendChild(o)});ps.value=k.parent;
  ps.onchange=()=>{k.parent=ps.value;k.st='unplaced';k.conf=0;k.q=cDefQ(k);C.dirty=true;cSaveSoon();cLayout();cView();cList()};
  row.addEventListener('click',e=>{if(e.target.tagName==='DIV'||e.target===n||e.target===st)cSelect(k.id)});
  const l1=document.createElement('div'),l2=document.createElement('div');l1.className='l';l2.className='l';const dm=document.createElement('button');dm.className='dmb';dm.textContent='Dims'+((k.dims&&k.dims.length)?' ('+k.dims.length+')':'')+((k.notes&&k.notes.length)?' +'+k.notes.length+'n':'');dm.onclick=()=>peOpen(k,C.p);
  l1.append(n,inp,go,dm,del);l2.append(st,ps);const xl=document.createElement('small');xl.textContent=k.exif?(k.exif.err?(k.exif.added?'Added '+k.exif.added+'. ':'')+'No camera data':[exifLine(k.exif),lensOf(k.exif)].filter(Boolean).join(' · ')):'';row.append(l1,l2,xl);L.appendChild(row)})}
function cSelect(id,keep){C.sel=id;cParOpts();cView();if(!keep)cList();else[...$('cl').children].forEach(c=>c.classList.toggle('sel',c.dataset.k===id));
 const k=C.p.kids.find(x=>x.id===id);if(k){C.keepMsg=true;$('cMsg').textContent=k.st==='unplaced'?'Not placed: drag its yellow corners onto the area it shows on its parent photo, or ask Claude to place it.':'Drag a yellow corner to adjust.';setTimeout(()=>{C.keepMsg=false},4000)}}
function cGo(k){const q=cQuad(k);if(!q)return;const xs=q.map(p=>p[0]),ys=q.map(p=>p[1]);const r=cw.getBoundingClientRect();
 const bx=Math.min(...xs),by=Math.min(...ys),bw=Math.max(...xs)-bx,bh=Math.max(...ys)-by;const f=Math.min(r.width/bw,r.height/bh)*.9;
 const ns=cClamp(C.s*f),ff=ns/C.s,cx=bx+bw/2,cy=by+bh/2;C.ox=r.width/2-(cx-C.ox)*ff;C.oy=r.height/2-(cy-C.oy)*ff;C.s=ns;cView()}
function cDefQ(k){const par=C.Hs.get(k.parent)||C.Hs.get('root');const wn=.3,hn=wn*(k.h/k.w)*(par.w/par.h);const x0=.5-wn/2,y0=Math.max(0,.5-hn/2);return[[x0,y0],[x0+wn,y0],[x0+wn,y0+hn],[x0,y0+hn]]}
let cDelArm=0;
async function cDel(k,btn){
 if(cDelArm!==k.id){cDelArm=k.id;btn.textContent='Sure?';setTimeout(()=>{if(cDelArm===k.id){cDelArm=0;if(btn.isConnected)btn.textContent='\u00D7'}},3000);return}
 cDelArm=0;const gone=cDesc(k.id);
 gone.forEach(id=>dropQueued(C.p.id+'|'+id));C.p.kids=C.p.kids.filter(x=>!gone.has(x.id));if(gone.has(C.sel))C.sel=null;persist(C.p);cBuildEls();cList()}
function cSaveSoon(){clearTimeout(C.tt);C.tt=setTimeout(()=>{if(C&&C.dirty){C.dirty=false;persist(C.p)}},500)}
function cClose(){if(!C)return;clearTimeout(C.tt);const p=C.p;if(C.dirty){C.dirty=false;persist(p)}C=null;$('cm').style.display='none';cst.innerHTML='';csvg.innerHTML='';fillPhoto();draw()}
function cToParent(k,sx,sy){const par=C.Hs.get(k.parent)||C.Hs.get('root');const inv=inv3(par.H);if(!inv)return null;const p=app3(inv,(sx-C.ox)/C.s,(sy-C.oy)/C.s);return[p[0]/par.w,p[1]/par.h]}
function cMark(k){k.st='manual';k.conf=0;C.dirty=true}
function cZoomAt(x,y,f){const ns=cClamp(C.s*f),ff=ns/C.s;C.ox=x-(x-C.ox)*ff;C.oy=y-(y-C.oy)*ff;C.s=ns}
const cPt=e=>{const r=cw.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top}};
function cStartDrag(q){
 const k=C.boxes&&C.sel&&!S.readonly?C.p.kids.find(x=>x.id===C.sel):null;
 if(k){const qs=cQuad(k);if(qs){if(C.mv)return{t:'body',k,sx:q.x,sy:q.y,sp:qs,moved:0,changed:false};   // moving: corners do not catch, any drag moves the box
  let bi=-1,bd=Math.min(28,Math.max(14,Math.hypot(qs[2][0]-qs[0][0],qs[2][1]-qs[0][1])*.35));qs.forEach((p,i)=>{const d=Math.hypot(p[0]-q.x,p[1]-q.y);if(d<bd){bd=d;bi=i}});
  if(bi>=0)return{t:'handle',k,i:bi,moved:0,changed:false};
  }}
 return{t:'pan',moved:0}}
cw.addEventListener('pointerdown',e=>{if(!C||!C.rw)return;if(e.isPrimary)C.ptr.clear();try{cw.setPointerCapture(e.pointerId)}catch(_){}
 const q=cPt(e),now=Date.now();C.ptr.forEach((v,k)=>{if(now-v.t>1500)C.ptr.delete(k)});
 C.ptr.set(e.pointerId,{x:q.x,y:q.y,t:now});
 if(C.ptr.size===1)C.drag=cStartDrag(q);
 else if(C.ptr.size===2){const v=[...C.ptr.values()],k=C.boxes&&C.mv&&C.sel?C.p.kids.find(x=>x.id===C.sel):null,sp=k&&cQuad(k);if(C.drag&&C.drag.changed)cSaveSoon();
  if(sp){C.drag={t:'size',k,sp,d0:Math.hypot(v[0].x-v[1].x,v[0].y-v[1].y)||1,mx:(v[0].x+v[1].x)/2,my:(v[0].y+v[1].y)/2,moved:99,changed:false};return}
  C.drag={t:'pinch',d0:Math.hypot(v[0].x-v[1].x,v[0].y-v[1].y)||1,s0:C.s,mx:(v[0].x+v[1].x)/2,my:(v[0].y+v[1].y)/2,moved:99}}
 else C.drag=null});
cw.addEventListener('pointermove',e=>{if(!C||!C.ptr.has(e.pointerId))return;const q=cPt(e),v=C.ptr.get(e.pointerId),px=v.x,py=v.y;v.x=q.x;v.y=q.y;v.t=Date.now();const d=C.drag;if(!d)return;
 if(d.t==='size'){if(C.ptr.size<2)return;const a=[...C.ptr.values()],f=Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y)/d.d0,mx=(a[0].x+a[1].x)/2,my=(a[0].y+a[1].y)/2,cx=d.sp.reduce((s,p)=>s+p[0],0)/4,cy=d.sp.reduce((s,p)=>s+p[1],0)/4;   // two fingers size and move the selected box
  const ns=d.sp.map(p=>cToParent(d.k,cx+(p[0]-cx)*f+mx-d.mx,cy+(p[1]-cy)*f+my-d.my));if(ns.every(Boolean)){d.k.q=ns;cMark(d.k);d.changed=true;cLayout();cView()}return}
 if(d.t==='pinch'){if(C.ptr.size<2)return;const a=[...C.ptr.values()],dist=Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y),mx=(a[0].x+a[1].x)/2,my=(a[0].y+a[1].y)/2;
  C.ox+=mx-d.mx;C.oy+=my-d.my;d.mx=mx;d.my=my;cZoomAt(mx,my,cClamp(d.s0*dist/d.d0)/C.s);cView();return}
 d.moved+=Math.hypot(q.x-px,q.y-py);
 if(d.t==='pan'){C.ox+=q.x-px;C.oy+=q.y-py;cView()}
 else if(d.t==='handle'){if(d.moved<4&&!d.changed)return;const n=cToParent(d.k,q.x,q.y);if(n){d.k.q[d.i]=n;cMark(d.k);d.changed=true;cLayout();cView()}}
 else if(d.t==='body'){if(d.moved<6&&!d.changed)return;const dx=q.x-d.sx,dy=q.y-d.sy;const ns=d.sp.map(p=>cToParent(d.k,p[0]+dx,p[1]+dy));if(ns.every(Boolean)){d.k.q=ns;cMark(d.k);d.changed=true;cLayout();cView()}}});
function cUp(e){if(!C||!C.ptr.has(e.pointerId))return;const q=cPt(e);C.ptr.delete(e.pointerId);const d=C.drag;
 if(C.ptr.size===0){if(d&&(d.t==='handle'||d.t==='body')&&d.changed){cSaveSoon();cList()}else if(d&&d.moved<8&&(d.t==='pan'||d.t==='body'||d.t==='handle'))cTap(q.x,q.y);C.drag=null;cView()}
 else if(C.ptr.size===1){if(d&&d.t==='size'&&d.changed){cSaveSoon();cList()}C.drag={t:'none',moved:99};cView()}}
cw.addEventListener('pointerup',cUp);cw.addEventListener('pointercancel',cUp);
cw.addEventListener('wheel',e=>{if(!C)return;e.preventDefault();const q=cPt(e);cZoomAt(q.x,q.y,Math.exp(-e.deltaY*.0015));cView()},{passive:false});
function cTap(x,y){if(!C.boxes)return;let hit=null;for(let i=C.order.length-1;i>=0;i--){const k=C.order[i],qs=cQuad(k);if(qs&&inPoly(x,y,qs)){hit=k;break}}
 if(hit)cSelect(hit.id);else{C.sel=null;cParOpts();cView();cList()}}
$('cfile').addEventListener('change',async e=>{
 const fs=[...e.target.files];e.target.value='';if(!C||!fs.length)return;
 if(C.busy)return;C.busy=true;C.boxes=true;$('cBox').classList.add('on');const p=C.p,par=$('cPar').value||'root';let added=0;const nk=[];
 for(const f of fs){
  try{C.keepMsg=true;$('cMsg').textContent='Preparing photo '+(added+1)+' of '+fs.length+'...';
   const blob=await shrink(f,1600);const dim=await new Promise((res,rej)=>{const u=URL.createObjectURL(blob),i=new Image();i.onload=()=>{URL.revokeObjectURL(u);res({w:i.naturalWidth,h:i.naturalHeight})};i.onerror=()=>rej(new Error('read'));i.src=u});
   const k={id:uid(),exif:await readExif(f),parent:par,q:[],st:'unplaced',conf:0,w:dim.w,h:dim.h,name:''};
   const qk=p.id+'|'+k.id;await idbPut(qk,blob);await idbPut(qk,f,true);k.local=localUrl(qk,blob);
   if(C&&C.p===p){k.q=cDefQ(k)}else{k.q=[[.35,.35],[.65,.35],[.65,.5],[.35,.5]]}
   p.kids.push(k);nk.push(k);added++;persist(p);
   if(C&&C.p===p){C.sel=k.id;cBuildEls();cList();cView()}
  }catch(err){$('cMsg').textContent='Photo failed: '+((err&&(err.message||err.code))||'error');break}}
 if(C&&C.p===p){C.busy=false;for(const k of nk){if(!C||C.p!==p)break;await cAuto(k)}}
 if(C&&C.p===p){C.keepMsg=true;setTimeout(()=>{if(C){C.keepMsg=false;cView()}},6000)}});
const cLoad=u=>new Promise((res,rej)=>{if(!u)return rej(new Error('missing'));const i=new Image();i.onload=()=>res(i);i.onerror=()=>rej(new Error('load'));i.src=u});
async function cAuto(k){
 const p=C.p,pk=k.parent==='root'?null:p.kids.find(x=>x.id===k.parent),pu=pk?kidUrl(pk):C.rootUrl;let r;
 try{C.keepMsg=true;$('cMsg').textContent='Placing '+cName(k)+'...';
  const [pi,ki]=await Promise.all([cLoad(pu),cLoad(kidUrl(k))]);
  r=await MT.place(pi,ki,f=>{if(C&&C.p===p)$('cMsg').textContent='Placing '+cName(k)+'... '+Math.round(f*100)+'%'})}
 catch(e){if(C&&C.p===p)$('cMsg').textContent='Cannot place '+cName(k)+': parent photo not available on this phone. Drag the corners.';return}
 if(!C||C.p!==p)return;
 if(r.ok){k.q=r.q;k.st='auto';k.conf=r.conf;$('cMsg').textContent=cName(k)+' placed ('+Math.round(r.conf*100)+'%). Check it, drag corners to fix.'}
 else{k.st='unplaced';$('cMsg').textContent=cName(k)+': no match found. Drag the box onto the spot and pinch to size it. Then tap Move box off and zoom in to see it.';C.boxes=true;$('cBox').classList.add('on');C.sel=k.id;C.mv=true;$('cMv').classList.add('on');cView()}
 C.dirty=true;cSaveSoon();cLayout();cView();cList()}
async function cAutoAll(){if(!C||C.busy)return;C.busy=true;const p=C.p;const ks=p.kids.filter(k=>k.st==='unplaced');if(!ks.length){C.busy=false;$('cMsg').textContent='Nothing to place: all details are placed.';return}
 for(const k of ks){if(!C||C.p!==p)break;await cAuto(k)}if(C&&C.p===p)C.busy=false}
$('cDone').onclick=cClose;$('cFit').onclick=()=>{if(C)cFit()};$('bComp').onclick=cOpen;
$('cBox').onclick=()=>{if(!C)return;C.boxes=!C.boxes;$('cBox').classList.toggle('on',C.boxes);cView()};
$('cMv').onclick=()=>{if(!C)return;C.mv=!C.mv;$('cMv').classList.toggle('on',C.mv);cView();C.keepMsg=true;$('cMsg').textContent=C.mv?C.sel?'Drag the box to move it, pinch to size it. Zoom works again when this is off.':'Tap a box first, then drag to move it or pinch to size it.':'Move box off.';setTimeout(()=>{if(C)C.keepMsg=false},3000)};
$('cAuto').onclick=()=>cAutoAll();
$('cPar').onchange=()=>{};
addEventListener('resize',()=>{if(C&&C.rw)cView()});
// ---------- bar ----------
function setMode(m){mode=m;clearTimeout(heldT);held=null;$('bMark').classList.toggle('on',m==='add');$('bPan').classList.toggle('on',m==='pan');$('bSel').classList.toggle('on',m==='select');listOff();if(m!=='select'){sel.clear();band=null;gMove=false;$('gMove').classList.remove('on')}selUi();if(m==='select')say('Drag a box round dots, or tap dots, to select them.');draw()}
function selUi(){const n=sel.size;$('gbar').style.display=(mode==='select'&&n)?'flex':'none';$('gcount').textContent=n+' selected';if(mode==='select'&&n)say(n+' selected.');draw()}
const selPins=()=>[...sel].map(id=>pins.get(id)).filter(Boolean);
function gStep(dir){const a=selPins().sort((x,y)=>x.n-y.n);if(!a.length)return;const ref=a[0];step(ref,dir);a.forEach(p=>{p.r=ref.r;persist(p)});say(a.length+' set to '+mm(ref)+' mm.');draw()}
$('gSm').onclick=()=>gStep(-1);$('gBg').onclick=()=>gStep(1);
$('g300').onclick=()=>{selPins().forEach(p=>{p.r=DEF_R;persist(p)});say('Selected set to 300 mm.');draw()};
$('gArrow').onclick=()=>{const a=selPins();if(!a.length)return;const allOn=a.every(p=>p.ang!==null&&p.ang!==undefined);const src=a.find(p=>p.ang!==null&&p.ang!==undefined);const ang=allOn?null:(src?src.ang:-Math.PI/2);a.forEach(p=>{p.ang=ang;persist(p)});draw()};
let gdArm=0;
$('gDel').onclick=async()=>{const a=selPins();if(!a.length)return;const ph=a.filter(p=>p.asset||p.local).length;
 if(!gdArm){$('gDel').textContent='Delete '+a.length+(ph?' ('+ph+' with photos)':'')+'? Tap again';gdArm=setTimeout(()=>{gdArm=0;$('gDel').textContent='Delete'},4000);return}
 clearTimeout(gdArm);gdArm=0;$('gDel').textContent='Delete';
 a.forEach(p=>{dropPoint(p);pins.delete(p.id);unpersist(p.id)});
 sel.clear();compact();selUi()};
$('gMove').onclick=()=>{gMove=!gMove;$('gMove').classList.toggle('on',gMove);say(gMove?'Move group ON: drag anywhere to move the selected dots.':'Move group off.')};
$('gDone').onclick=()=>setMode('add');
$('bSel').onclick=()=>setMode(mode==='select'?'add':'select');
$('bMark').onclick=()=>setMode('add');$('bPan').onclick=()=>setMode('pan');
const listOff=()=>{$('cpy').style.display='none';$('bList').textContent='List';$('bList').classList.remove('on')};
$('bList').onclick=()=>{const c=$('cpy');if(c.style.display==='block'){listOff();return}
 $('bList').textContent='Close list';$('bList').classList.add('on');
 const a=[...pins.values()].sort((x,y)=>x.n-y.n);c.value=a.length?a.map(p=>p.n+(p.local?' [photo]':'')+(hasVid(p)?' [video]':'')+(noPic(p)?' [NO PHOTO]':'')+': '+(p.text||'')+((p.dims&&p.dims.length)?'\n   Dimensions: '+p.dims.map((d,i)=>(i+1)+' = '+(d.t||'?')).join('; '):'')+((p.notes&&p.notes.length)?'\n   Notes: '+p.notes.map((n,i)=>'N'+(i+1)+' = '+(n.t||'?')).join('; '):'')).join('\n'):'No points yet.';c.style.display='block';c.select()};
function blankOff(){showBlank=false;blankIdx=-1;$('bBlank').classList.remove('on');$('bBlankX').style.display='none'}
$('bBlankX').onclick=()=>{blankOff();countMsg();draw()};
$('bBlank').onclick=()=>{listOff();
 const a=[...pins.values()].filter(noPic).sort((x,y)=>x.n-y.n);
 if(!a.length){blankOff();say(pins.size?'Every point has a photo or video.':'No points yet.');draw();return}
 const i=a.findIndex(p=>p.n>blankIdx);   // the next one after the last shown, also when that one now has its photo
 if(i<0){blankOff();countMsg();draw();return}
 showBlank=true;$('bBlank').classList.add('on');$('bBlankX').style.display='';
 const p=a[i];blankIdx=p.n;scale=Math.max(scale,1.2);ox=innerWidth/2-p.x*scale;oy=innerHeight/2-p.y*scale;
 say('Point '+p.n+' has no photo'+(isBlank(p)?' or note':'')+' ('+(i+1)+' of '+a.length+'). Tap the dot to add one, or tap Missing photos for the next.');draw()};
let rsArm=0;$('bReset').onclick=()=>{if(!rsArm){$('bReset').textContent='Sure? 300 mm';rsArm=setTimeout(()=>{rsArm=0;$('bReset').textContent='Reset sizes'},3000);return}
 clearTimeout(rsArm);rsArm=0;$('bReset').textContent='Reset sizes';pins.forEach(p=>{p.r=DEF_R;persist(p)});draw();say('All dots set to 300 mm.')};
