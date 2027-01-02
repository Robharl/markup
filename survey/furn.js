/* generic furniture: a short list of everyday pieces at usual sizes, drawn as simple shapes. Pure geometry, no screen.
   A piece is kept with its room as r.furn = [{id, k, w, d, h, n?, on: wall number, u: middle of the piece along that wall} or {.., x, y, a}], in the axes of the room, metres; on a wall it follows the wall when its size is corrected.
   In a piece, x runs across its width and y to its back; the back goes against the wall. */
import * as Scan from './scans.js';
// key: name, width, depth, height, height of the underside, group, colour key, stands free (does not turn to a wall)
export const KINDS={
 bed1:['Single bed',.92,1.88,.55,0,'Bedroom','Bed'],bed34:['Three-quarter bed',1.07,1.88,.55,0,'Bedroom','Bed'],bed2:['Double bed',1.37,1.88,.55,0,'Bedroom','Bed'],bedq:['Queen bed',1.52,1.88,.55,0,'Bedroom','Bed'],bedk:['King bed',1.83,1.88,.55,0,'Bedroom','Bed'],
 bunk:['Bunk bed',1.98,.97,1.65,0,'Bedroom','Bed'],
 side:['Bedside table',.45,.40,.55,0,'Bedroom','Storage'],ward:['Wardrobe',1.20,.60,2.10,0,'Bedroom','Storage'],chest:['Chest of drawers',.90,.45,.90,0,'Bedroom','Storage'],
 sofa2:['Sofa, 2 seats',1.60,.90,.80,0,'Living','Sofa'],sofa3:['Sofa, 3 seats',2.10,.90,.80,0,'Living','Sofa'],arm:['Armchair',.85,.85,.80,0,'Living','Sofa'],coffee:['Coffee table',1.10,.60,.42,0,'Living','Table',1],tvu:['TV unit',1.50,.42,.50,0,'Living','Storage'],tv:['Television on the wall',1.23,.08,.71,1.00,'Living','Television'],book:['Bookcase',.90,.30,1.90,0,'Living','Storage'],
 tab4:['Table, 4 places',1.20,.80,.75,0,'Dining and work','Table',1],tab6:['Table, 6 places',1.80,.90,.75,0,'Dining and work','Table',1],tabr:['Round table',1.10,1.10,.75,0,'Dining and work','Table',1],chair:['Chair',.45,.50,.88,0,'Dining and work','Chair',1],desk:['Desk',1.40,.70,.74,0,'Dining and work','Table'],
 unit:['Kitchen cupboard',.60,.60,.90,0,'Kitchen and laundry','Storage'],wall:['Wall cupboard',.60,.33,.72,1.45,'Kitchen and laundry','Storage'],sink:['Sink unit',1.20,.60,.90,0,'Kitchen and laundry','Sink'],stove:['Stove',.60,.60,.90,0,'Kitchen and laundry','Stove'],fridge:['Fridge',.60,.65,1.75,0,'Kitchen and laundry','Refrigerator'],wash:['Washing machine',.60,.60,.85,0,'Kitchen and laundry','WasherDryer'],geyser:['Geyser',1.00,.50,.50,1.90,'Kitchen and laundry','WasherDryer'],
 wc:['Toilet',.37,.68,.78,0,'Bathroom','Toilet'],basin:['Basin',.55,.42,.85,0,'Bathroom','Toilet'],bath:['Bath',1.70,.70,.55,0,'Bathroom','Bathtub'],shower:['Shower tray',.90,.90,.08,0,'Bathroom','Bathtub'],
 box:['Other, plain box',1.00,.50,.80,0,'Other','Storage'],post:['Other, round',.40,.40,.80,0,'Other','Storage',1]};
export const free=k=>!!KINDS[k]?.[7];
export const size=q=>{const K=KINDS[q.k]||KINDS.box,v=(t,f)=>{const n=parseFloat(String(t??'').replace(',','.'));return isFinite(n)&&n>0&&n<20?n:f};return{w:v(q.w,K[1]),d:v(q.d,K[2]),h:v(q.h,K[3]),z:K[4]}};
export const name=q=>(q.n||'').trim()||(KINDS[q.k]||KINDS.box)[0];
const ring=(cx,cy,rx,ry,n=16)=>Array.from({length:n},(_,i)=>{const t=(i+.5)*2*Math.PI/n;return[cx+Math.cos(t)*rx,cy+Math.sin(t)*ry]}),rect=(x0,x1,y0,y1)=>[[x0,y0],[x1,y0],[x1,y1],[x0,y1]];
/* the blocks of a piece, [outline, from, to], and the extra lines on the plan, about its middle */
function build(q){const{w,d,h,z}=size(q),X=w/2,Y=d/2,B=[],L=[],b=(x0,x1,y0,y1,z0,z1)=>B.push([rect(x0,x1,y0,y1),z0,z1]),line=(...p)=>L.push(p),loop=P=>P.forEach((p,i)=>L.push([p,P[(i+1)%P.length]])),legs=(t,top)=>{for(const sx of[-1,1])for(const sy of[-1,1])b(sx<0?-X:X-t,sx<0?-X+t:X,sy<0?-Y:Y-t,sy<0?-Y+t:Y,0,top)},k=q.k;let out=rect(-X,X,-Y,Y);
 if(/^bed/.test(k)){b(-X,X,-Y,Y-.05,.1,h);b(-X,X,Y-.05,Y,0,h+.45);const two=w>1.2,pw=Math.min(.7,(w-.1)/(two?2:1)-.06);for(const c of two?[-w/4,w/4]:[0]){b(c-pw/2,c+pw/2,Y-.5,Y-.1,h,h+.1);loop(rect(c-pw/2,c+pw/2,Y-.5,Y-.1))}line([-X,Y-.62],[X,Y-.62])}
 else if(k==='bunk'){const t=.06,m=.18,lo=Math.min(.45,h*.3),up=Math.max(lo+.5,h-.3),L0=X-t-.45;for(const sx of[-1,1])for(const sy of[-1,1])b(sx<0?-X:X-t,sx<0?-X+t:X,sy<0?-Y:Y-t,sy<0?-Y+t:Y,0,h);
  // two beds one above the other, a pillow on each at the left end, rails round the upper one with a gap for the ladder at the right
  for(const z1 of[lo,up]){b(-X+t,X-t,-Y+.02,Y-.02,z1-m,z1);b(-X+t+.04,-X+t+.42,-Y+.14,Y-.14,z1,z1+.09)}
  for(const z1 of[up+.1,h-.05]){b(-X+t,L0,-Y,-Y+.03,z1,z1+.05);b(-X+t,X-t,Y-.03,Y,z1,z1+.05);b(-X,-X+.03,-Y+t,Y-t,z1,z1+.05);b(X-.03,X,-Y+t,Y-t,z1,z1+.05)}
  for(const x of[L0,X-t-.04])b(x,x+.04,-Y-.04,-Y,0,h);for(let z1=.25;z1<up;z1+=.28)b(L0+.04,X-t-.04,-Y-.035,-Y-.005,z1,z1+.035);
  loop(rect(-X+t+.04,-X+t+.42,-Y+.14,Y-.14));line([-X+.58,-Y],[-X+.58,Y]);for(let x=L0+.05;x<X-t;x+=.1)line([x,-Y],[x,-Y+.1]);line([L0,-Y+.1],[X-t,-Y+.1])}
 else if(/^sofa|^arm/.test(k)){const a=Math.min(.2,w*.18),n=k==='sofa3'?3:k==='sofa2'?2:1;b(-X,X,-Y,Y-.2,.1,h*.52);b(-X,X,Y-.2,Y,.1,h);b(-X,-X+a,-Y,Y-.2,.1,h*.72);b(X-a,X,-Y,Y-.2,.1,h*.72);line([-X,Y-.2],[X,Y-.2]);line([-X+a,-Y],[-X+a,Y-.2]);line([X-a,-Y],[X-a,Y-.2]);for(let i=1;i<n;i++){const x=-X+a+(w-2*a)*i/n;line([x,-Y],[x,Y-.2])}}
 else if(k==='chair'){b(-X,X,-Y,Y,h*.48,h*.53);b(-X,X,Y-.05,Y,h*.53,h);legs(.04,h*.48);line([-X,Y-.07],[X,Y-.07])}
 else if(/^tab[46]|^coffee|^desk/.test(k)){b(-X,X,-Y,Y,h-.04,h);if(k==='desk'){b(-X,-X+.03,-Y,Y,0,h-.04);b(X-.03,X,-Y,Y,0,h-.04)}else legs(.06,h-.04)}
 else if(k==='tabr'||k==='post'){out=ring(0,0,X,Y,24);if(k==='post')B.push([out,0,h]);else{B.push([out,h-.04,h]);B.push([ring(0,0,X*.12,Y*.12),.03,h-.04]);B.push([ring(0,0,X*.5,Y*.5),0,.03])}}
 else if(k==='wc'){b(-X,X,Y-.2,Y,.35,h);out=[...rect(-X,X,Y-.2,Y)];const bowl=ring(0,-Y+(d-.2)/2+.02,X*.95,(d-.16)/2);B.push([bowl,0,.42]);loop(bowl)}
 else if(k==='basin'){b(-X,X,-Y,Y,h-.14,h);b(-.08,.08,Y-.22,Y-.04,0,h-.14);loop(ring(0,-.02,X*.75,Y*.65))}
 else if(k==='bath'){b(-X,X,-Y,Y,0,h);loop(ring(0,0,X-.07,Y-.07,24))}
 else if(k==='shower'){b(-X,X,-Y,Y,0,h);line([-X,-Y],[X,Y]);line([-X,Y],[X,-Y])}
 else if(k==='geyser'){b(-X,X,-Y,Y,z,z+h)}
 else{b(-X,X,-Y,Y,z,z+h);if(k==='ward'){line([0,-Y],[0,Y]);line([-X,0],[X,0])}if(k==='sink'){loop(rect(-X+.1,-X+.1+Math.min(.45,w*.4),-Y+.1,Y-.1));for(let i=0;i<4;i++){const x=X-.1-i*Math.min(.1,w*.08);line([x,-Y+.1],[x,Y-.1])}}
  if(k==='stove')for(const x of[-X/2,X/2])for(const y of[-Y/2,Y/2])loop(ring(x,y,X*.32,X*.32,12));if(k==='wash')loop(ring(0,0,X*.65,X*.65));if(k==='fridge')line([-X,-Y+.06],[X,-Y+.06])}
 return{B,L,out,w,d,h,z}}
/* the walls of a room with the way out of the room */
export const walls=s=>s.E.map(e=>{const m=[e.O[0]+e.d[0]*e.L/2,e.O[1]+e.d[1]*e.L/2],i=Scan.within([m[0]+e.n[0]*.05,m[1]+e.n[1]*.05],s.P);return{O:e.O,d:e.d,L:e.L,n:i?[-e.n[0],-e.n[1]]:e.n}});
/* middle and angle of a piece in its room */
export function pose(q,s){const e=q.on!=null&&walls(s)[q.on];if(!e)return{x:Number(q.x)||0,y:Number(q.y)||0,a:Number(q.a)||0};const d=size(q).d;return{x:e.O[0]+e.d[0]*q.u-e.n[0]*(d/2+.005),y:e.O[1]+e.d[1]*q.u-e.n[1]*(d/2+.005),a:Math.atan2(-e.n[0],e.n[1])}}
/* put down at a place: against the nearest wall within reach, a corner first, or free */
export function settle(q,x,y,a,s,reach=.25){const z=size(q);let b=null;if(!free(q.k))walls(s).forEach((e,i)=>{if(e.L<z.w-.02)return;const v=[x-e.O[0],y-e.O[1]],u=v[0]*e.d[0]+v[1]*e.d[1],g=Math.abs(-(v[0]*e.n[0]+v[1]*e.n[1])-z.d/2);if(u<-.1||u>e.L+.1||g>reach||b&&b.g<=g)return;let t=Math.max(z.w/2,Math.min(e.L-z.w/2,u));if(t-z.w/2<.1)t=z.w/2;if(e.L-z.w/2-t<.1)t=e.L-z.w/2;b={g,i,t}});
 if(b){q.on=b.i;q.u=Math.round(b.t*1000)/1000;delete q.x;delete q.y;delete q.a}else{delete q.on;delete q.u;q.x=Math.round(x*1000)/1000;q.y=Math.round(y*1000)/1000;q.a=a}return q}
/* as the scan's furniture comes: corners and triangles in the axes of the room, S = the lines on the plan */
export function pieces(r,s=Scan.shape(r)){return(r.furn||[]).map(q=>{const m=build(q),p=pose(q,s),C=Math.cos(p.a),Z=Math.sin(p.a),t=v=>[p.x+v[0]*C-v[1]*Z,p.y+v[0]*Z+v[1]*C],V=[],T=[];
 for(const[P,z0,z1]of m.B){const o=V.length,n=P.length;for(const v of P)V.push([...t(v),z0]);for(const v of P)V.push([...t(v),z1]);for(let i=1;i<n-1;i++)T.push(o,o+i+1,o+i,o+n,o+n+i,o+n+i+1);for(let i=0;i<n;i++){const j=(i+1)%n;T.push(o+i,o+j,o+n+j,o+i,o+n+j,o+n+i)}}
 const loop=m.out.map((v,i)=>[v,m.out[(i+1)%m.out.length]]);return{own:true,id:q.id,k:(KINDS[q.k]||KINDS.box)[6],name:name(q),V,T,S:[...loop,...m.L].map(l=>l.map(t)),O:m.out.map(t),w:m.w,d:m.d,h:m.h,z:m.z}})}
