/* the site page: surveyed buildings (plans made from room scans) laid on any other plan, a drawing or an aerial picture.
   cur.site = [{plan, e:[{x,y},{x,y}] the two ends of the roof ridge on the page in PDF points, q quarter turns, t the building plan's own turn when placed, src}].
   The middle of the ridge line is the middle of the building, so equal overhangs cancel; the line gives the direction. */
import * as Scan from './scans.js';
import * as Out from './outside.js';
let S,ov=null,pn=null,sel=-1,on=false,busy=false;const F=new Map,P=new Map,nn=Scan.nn,f2=v=>v.toFixed(2),f1=v=>(Math.round(v*10)/10)+'\u00b0',R=Math.PI/180,mod=a=>((a%360)+360)%360;
const el=(t,a={},...k)=>{const e=document.createElement(t),{style,...z}=a;if(style)e.style.cssText=style;Object.assign(e,z);e.append(...k);return e};
export function init(s){S=s}
export const active=()=>on;
const list=()=>S.cur()?.site||[];
/* the outline of a building in metres about its middle, y down as on the page */
function foot(c,name){const V=Out.views(c);if(!V)return null;const[x0,x1,y0,y1]=V.box,cx=(x0+x1)/2,cy=(y0+y1)/2,T=p=>[p[0]-cx,-(p[1]-cy)],{at}=Scan.layout(c),L=(c.rooms||[]).filter(r=>at[r.id]),X=c.ext||{},w=x1-x0,h=y1-y0,roof=['gable','hip','mono','flat'].includes(X.roof)?X.roof:'',
  ry=roof&&roof!=='flat'?X.ridge==='y':h>w,ov=roof?nn(X.ov)||0:0,vg=roof==='gable'||roof==='mono'?nn(X.vg)??ov:ov,ops=[];
 for(const r of L){const a=at[r.id];for(const q of a.sh.ops){const e=a.sh.E[q.i],p=v=>T(Scan.world(a,[e.O[0]+e.d[0]*v,e.O[1]+e.d[1]*v]));ops.push({k:q.k,P:[p(q.a),p(q.b)]})}}
 const along=ry?h:w,across=ry?w:h,A=ry?[across/2+ov,along/2+vg]:[along/2+vg,across/2+ov];
 return{name,w,h,roof,ry,ridge:Math.max(.5,roof==='hip'?along-across:along+2*vg),n:c.compass?.n??(X.sun?.north??null),turn:c.scanTurn||0,
  out:L.map(r=>Scan.grow(at[r.id].P,Scan.thick(c,r)).map(p=>T(Scan.world(at[r.id],p)))),rooms:L.map(r=>({name:r.name,P:at[r.id].P.map(p=>T(Scan.world(at[r.id],p)))})),ops,
  eaves:roof?[[-A[0],-A[1]],[A[0],-A[1]],[A[0],A[1]],[-A[0],A[1]]]:null}}
export async function load(){F.clear();const id=S.cur()?.id;for(const b of list())if(!F.has(b.plan))await one(b.plan);return S.cur()?.id===id}
async function one(id){try{const c=await S.get('marks',id),f=c?.scanPlan&&foot(c,S.nameOf(id));if(f)F.set(id,f);else F.delete(id);return f}catch{return null}}
const k=()=>1/(S.cur().scale?.m||1);                                     // page points per metre
const line=b=>Math.atan2(b.e[1].y-b.e[0].y,b.e[1].x-b.e[0].x)/R;
/* how far the building's plan is turned on the page, degrees clockwise */
const angle=(b,f)=>mod(line(b)-(f.ry?90:0)+90*(b.q||0)+90*(f.turn-(b.t||0)));
const mid=b=>({x:(b.e[0].x+b.e[1].x)/2,y:(b.e[0].y+b.e[1].y)/2});
const span=b=>Math.hypot(b.e[1].x-b.e[0].x,b.e[1].y-b.e[0].y)/k();
const north=(b,f)=>S.north()==null?null:mod(S.north()-angle(b,f));
const place=(b,f)=>{const m=mid(b),a=angle(b,f)*R,C=Math.cos(a),Z=Math.sin(a),s=k();return p=>({x:m.x+(p[0]*C-p[1]*Z)*s,y:m.y+(p[0]*Z+p[1]*C)*s})};
/* everything to draw, in page points: the screen and the PDF use the same list */
export function shapes(c=S.cur()){const out=[];if(!c.scale)return out;(c.site||[]).forEach((b,i)=>{const f=F.get(b.plan);if(!f)return;const T=place(b,f),w=Math.min(1.1,.06*k()),me=on&&i===sel;
  if(f.eaves)out.push({P:f.eaves.map(T),close:true,stroke:'#b3261e',w:w*.8,dash:[w*5,w*3]});
  for(const q of f.out)out.push({P:q.map(T),close:true,fill:me?'#7fb894':'#8fa3bf',stroke:'#1c2430',w});
  for(const q of f.rooms)out.push({P:q.P.map(T),close:true,fill:'#ffffff',al:.88});
  for(const q of f.ops)out.push({P:q.P.map(T),stroke:q.k==='Window'?'#3d8fd1':'#e07b00',w:w*2.4});
  const s=Math.min(9,f.w*k()/Math.max(8,f.name.length)*1.5),m=mid(b);if(!me)out.push({t:f.name,x:m.x,y:m.y,s},{t:{aerial:'from the picture',plan:'placed on the plan'}[b.src]||b.src,x:m.x,y:m.y+s*1.2,s:s*.7})});return out}
export function paint(g){const s=S.v().s;for(const q of shapes()){g.globalAlpha=q.al??1;if(q.t){g.font='600 '+q.s+'px Arial';g.textAlign='center';g.textBaseline='middle';g.lineWidth=q.s*.25;g.strokeStyle='#ffffffdd';g.strokeText(q.t,q.x,q.y);g.fillStyle='#1c2430';g.fillText(q.t,q.x,q.y);continue}
  g.beginPath();q.P.forEach((p,i)=>i?g.lineTo(p.x,p.y):g.moveTo(p.x,p.y));if(q.close)g.closePath();if(q.fill){g.fillStyle=q.fill;g.fill()}if(q.stroke){g.strokeStyle=q.stroke;g.lineWidth=Math.max(q.w,.8/s);g.setLineDash(q.dash||[]);g.stroke();g.setLineDash([])}}
 g.globalAlpha=1;g.textAlign='left';const b=on&&list()[sel];if(!b||!F.get(b.plan))return;
 g.strokeStyle='#ffc861';g.lineWidth=3/s;g.beginPath();g.moveTo(b.e[0].x,b.e[0].y);g.lineTo(b.e[1].x,b.e[1].y);g.stroke();
 for(const p of b.e){g.beginPath();g.arc(p.x,p.y,13/s,0,7);g.fillStyle='#ffc86166';g.fill();g.strokeStyle='#1c2430';g.lineWidth=2/s;g.stroke();g.beginPath();g.arc(p.x,p.y,2/s,0,7);g.fillStyle='#1c2430';g.fill()}}
/* ---- placing ---- */
export async function start(){if(on)return;await load();on=true;sel=list().length?0:-1;ov=el('div',{id:'siteov',style:'position:absolute;inset:0;z-index:6;touch-action:none'});pn=el('div',{id:'sitepn',style:'position:absolute;left:0;right:0;bottom:0;z-index:7;background:#1c2430;color:#fff;padding:10px 10px calc(10px + env(safe-area-inset-bottom));font:15px/1.35 Arial,sans-serif'});
 S.say('');S.stage().append(ov,pn);touch();panel();S.mode(true);S.draw();if(!list().length)add()}
export function stop(){if(!on)return;on=false;ov.remove();pn.remove();ov=pn=null;P.clear();S.tip(null);S.mode(false);S.draw()}
const btn=(t,f,id,css='')=>el('button',{textContent:t,id,onclick:f,style:'flex:1 1 auto;min-width:0;padding:0 10px;font-size:15px;min-height:44px;'+css});
function panel(){if(!pn)return;const L=list(),b=L[sel],f=b&&F.get(b.plan),row=(...x)=>el('div',{style:'display:flex;flex-wrap:wrap;gap:8px;margin-top:8px'},...x),say=t=>el('div',{textContent:t}),close=btn('Done',stop,'sitedone','background:#1f8a4c;color:#fff');
 if(!b){pn.replaceChildren(say(L.length?'Tap a building to move or turn it.':'No buildings here yet.'),row(btn('Add building',add,'siteadd'),close));return}
 const del=btn('Remove',()=>{if(!del.sure){del.sure=true;del.textContent='Sure? Tap again';setTimeout(()=>{del.sure=false;del.textContent='Remove'},4000);return}L.splice(sel,1);sel=-1;S.save();panel();S.draw()},'sitedel');
 if(!f){pn.replaceChildren(say('The plan of this building is no longer on this phone, or has no joined rooms.'),row(del,close));return}
 const n=north(b,f),d=span(b)-f.ridge,same=n!=null&&f.n!=null&&Math.abs(((n-f.n+540)%360)-180)<.06;
 pn.replaceChildren(el('b',{textContent:f.name}),el('div',{id:'sitesay'},'Put the two yellow ends on the ends of the roof ridge. Drag the middle to move it, outside it to move the page.'),
  el('div',{id:'sitenum',style:'margin-top:4px;color:#ffc861'},'Line '+f2(span(b))+' m, '+(f.roof?'ridge':'building')+' '+f2(f.ridge)+' m'+(Math.abs(d)>Math.max(.4,f.ridge*.05)?': check the scale or the ends':'')+'. '+(n==null?'North is not set on this page.':'Its north: '+f1(n)+(f.n==null?'.':same?', the same as in its plan.':', its plan has '+f1(f.n)+'.'))),
  row(btn('Turn 90\u00b0',()=>{b.q=((b.q||0)+1)%4;S.save();panel();S.draw()},'siteturn'),n==null?btn('Set north',askN,'siteN'):btn(same?'North is set':'Use '+f1(n)+' in its plan',()=>give(b,n),'sitenorth',same?'opacity:.5':''),del),row(btn('Add building',add,'siteadd'),close))}
async function give(b,n){if(busy)return;busy=true;try{const c=await S.get('marks',b.plan);if(!c)throw Error('its plan is gone');n=Math.round(n*10)/10;c.compass={...c.compass,n};c.ext={...c.ext,sun:{...c.ext?.sun,north:n}};c.scanDirty=true;await S.put('marks',c);await one(b.plan)}catch(e){S.say('NOT SAVED: '+(e?.message||e))}busy=false;panel()}
function askN(){const i=el('input',{inputMode:'decimal',placeholder:'Degrees, e.g. 53.5',ariaLabel:'North of this page'});S.dialog(el('p',{textContent:'North on this page, in degrees clockwise from the top of the sheet. 0 = straight up.'}),S.row(i),S.row(el('button',{textContent:'Save',className:'go',id:'siteNok',onclick:()=>{const v=parseFloat(i.value.replace(',','.'));if(!isFinite(v)){i.style.outline='3px solid #e0322b';return}S.setNorth(mod(v));S.endDlg();panel()}}),el('button',{textContent:'Cancel',onclick:S.endDlg})));i.focus()}
async function add(){const all=await S.scanPlans(),here=new Set(list().map(b=>b.plan)),free=[];for(const q of all)if(!here.has(q.id)){const f=F.get(q.id)||await one(q.id);free.push({...q,f})}
 S.dialog(el('p',{textContent:free.length?'Which building? These are your plans made from room scans.':all.length?'Every building you have scanned is already on this page.':'No plan made from room scans yet. Scan a building first, as a plan of its own.'}),...free.map(q=>S.row(el('button',{textContent:q.name+(q.f?'':' (no joined rooms)'),disabled:!q.f,className:'sitepick',onclick:()=>{S.endDlg();drop(q)}}))),S.row(el('button',{textContent:'Cancel',onclick:S.endDlg})))}
/* a new building lands in the middle of the screen, already turned by the two norths if both are known */
function drop({id,f}){const r=S.view(),z={x:r.w/2,y:r.h*.42},px=f.ridge*k()*S.v().s;if(px<110){S.zoom(z,170/px);S.sharpen()}const m=S.toPage(z),a=f.n!=null&&S.north()!=null?S.north()-f.n:0,t=(a+(f.ry?90:0))*R,h=f.ridge/2*k(),c=S.cur();(c.site??=[]).push({plan:id,e:[{x:m.x-Math.cos(t)*h,y:m.y-Math.sin(t)*h},{x:m.x+Math.cos(t)*h,y:m.y+Math.sin(t)*h}],q:0,t:f.turn,src:c.picture?'aerial':'plan'});sel=c.site.length-1;S.save();panel();S.draw()}
const inside=(b,p)=>{const f=F.get(b.plan);if(!f)return false;const T=place(b,f),m=.4;return Scan.within([p.x,p.y],[[-f.w/2-m,-f.h/2-m],[f.w/2+m,-f.h/2-m],[f.w/2+m,f.h/2+m],[-f.w/2-m,f.h/2+m]].map(T).map(q=>[q.x,q.y]))};
function touch(){let d=null;const at=e=>{const r=ov.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top}},gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 ov.onpointerdown=e=>{e.preventDefault();if(e.isPrimary)P.clear();try{ov.setPointerCapture(e.pointerId)}catch{}const p=at(e);P.set(e.pointerId,p);if(P.size>1){if(d?.was)list()[sel].e=d.was;d={k:'zoom'};S.tip(null);S.draw();return}
  const b=list()[sel],q=S.toPage(p);d={k:'pan',from:p,moved:false};if(b){const g=b.e.map(z=>gap(S.toScreen(z),p)),i=g[0]<=g[1]?0:1;if(g[i]<34)d={k:'end',i,from:p,moved:false,was:b.e.map(z=>({...z}))};else if(inside(b,q))d={k:'body',from:p,moved:false,was:b.e.map(z=>({...z}))}}};
 ov.onpointermove=e=>{const o=P.get(e.pointerId);if(!o||!d)return;const p=at(e),v=S.v();
  if(P.size===2){const q=[...P].find(([i])=>i!==e.pointerId)[1];v.x+=(p.x-o.x)/2;v.y+=(p.y-o.y)/2;S.zoom({x:(p.x+q.x)/2,y:(p.y+q.y)/2},gap(p,q)/Math.max(1,gap(o,q)))}
  else if(P.size===1&&d.k!=='zoom'){if(!d.moved&&gap(p,d.from)<6)return;d.moved=true;const dx=(p.x-d.from.x)/v.s,dy=(p.y-d.from.y)/v.s,b=list()[sel];
   if(d.k==='pan'){v.x+=p.x-o.x;v.y+=p.y-o.y}else if(d.k==='body')b.e=d.was.map(z=>({x:z.x+dx,y:z.y+dy}));else{const n={x:d.was[d.i].x+dx,y:d.was[d.i].y+dy};if(gap(n,b.e[1-d.i])>.5*k())b.e[d.i]=n;S.tip(S.toScreen(b.e[d.i]))}if(d.k!=='pan')panel()}
  P.set(e.pointerId,p);S.draw()};
 const up=e=>{if(!P.delete(e.pointerId))return;if(P.size)return;const q=d;d=null;S.tip(null);if(q?.was&&q.moved){S.save();panel()}else if(q&&!q.moved&&q.k!=='zoom'&&e.type==='pointerup'){const p=S.toPage(q.from),L=list();let i=-1;L.forEach((b,j)=>{if(inside(b,p))i=j});if(i!==sel){sel=i;panel()}}S.draw();S.sharpen()};
 ov.onpointerup=ov.onpointercancel=up;ov.onwheel=e=>{e.preventDefault();S.zoom(at(e),Math.exp(-e.deltaY/400));S.draw();S.sharpen()}}
/* a picture (a screenshot of an aerial photo, say) becomes a one-page PDF, so that it works as any other plan */
export async function picture(data,PDFLib){const u=URL.createObjectURL(new Blob([data]));try{const im=await new Promise((ok,no)=>{const i=new Image;i.onload=()=>ok(i);i.onerror=()=>no(Error('This file is not a PDF or a picture that the phone can read.'));i.src=u}),s=Math.min(1,3600/Math.max(im.naturalWidth,im.naturalHeight)),c=document.createElement('canvas');c.width=Math.round(im.naturalWidth*s);c.height=Math.round(im.naturalHeight*s);const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(im,0,0,c.width,c.height);const b=await new Promise(ok=>c.toBlob(ok,'image/jpeg',.9)),z=842/Math.max(c.width,c.height),w=c.width*z,h=c.height*z;c.width=0;const d=await PDFLib.PDFDocument.create(),j=await d.embedJpg(await b.arrayBuffer()),p=d.addPage([w,h]);p.drawImage(j,{x:0,y:0,width:w,height:h});return(await d.save()).buffer}finally{URL.revokeObjectURL(u)}}
export const isPdf=d=>{const t=String.fromCharCode(...new Uint8Array(d,0,Math.min(1024,d.byteLength)));return t.includes('%PDF')};
