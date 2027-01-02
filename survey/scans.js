/* Rooms from a LiDAR scan (RoomTrace JSON): reading the file, typed corrections, joining rooms at a shared door, and the floor plan drawn from them.
   A room's outline runs clockwise seen from above (y up), so each wall goes from its left end to its right end as you face it from inside. Metres. */
export const VER=8;   // raise when the way the plan is drawn changes, so that plans made earlier are drawn again
export const nn=t=>{const s=String(t??'').trim().replace(',','.');if(s==='')return null;const v=parseFloat(s);return isFinite(v)&&v>=0&&v<200?v:null};
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]],add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k],dot=(a,b)=>a[0]*b[0]+a[1]*b[1],len=a=>Math.hypot(...a),rot=(a,f)=>[a[0]*Math.cos(f)-a[1]*Math.sin(f),a[0]*Math.sin(f)+a[1]*Math.cos(f)];
export const area=P=>Math.abs(P.reduce((s,p,i)=>{const q=P[(i+1)%P.length];return s+p[0]*q[1]-q[0]*p[1]},0)/2);
export const edges=P=>P.map((p,i)=>{const v=sub(P[(i+1)%P.length],p),L=len(v),d=[v[0]/L,v[1]/L];return{O:p,d,n:[-d[1],d[0]],L}});

// ---------- reading the file ----------
export function read(text){let j;try{j=JSON.parse(text)}catch{throw Error('This is not a JSON file from RoomTrace.')}
 if(!Array.isArray(j?.rooms)||!j.rooms.length)throw Error('No room was found in this file. In RoomTrace, export the room as JSON.');if(j.units?.length&&j.units.length!=='m')throw Error('This file is not in metres. Change the units in RoomTrace and export again.');
 return j.rooms.map(r=>{let P=(r.floorPolygon?.points||r.floorRings?.[0]?.points||[]).map(p=>[p.x,-p.y]);P=P.filter((p,i)=>len(sub(p,P[(i+1)%P.length]))>.02);if(P.length<3)throw Error('The scan of "'+(r.name||'this room')+'" has no closed outline. Scan the room again.');
  if(P.reduce((s,p,i)=>{const q=P[(i+1)%P.length];return s+p[0]*q[1]-q[0]*p[1]},0)>0)P.reverse();
  // straighten: the longest wall along the page, and walls that are nearly square to it made exactly square
  const lg=edges(P).sort((a,b)=>b.L-a.L)[0],f=-Math.atan2(lg.d[1],lg.d[0]),o=lg.O,T=p=>rot(sub(p,o),f);P=P.map(T);
  const flat=e=>Math.abs(e.d[1])<.09?'x':Math.abs(e.d[0])<.09?'y':'';let E=edges(P);if(E.every(flat))for(let i=0;i<P.length;i++){const j=(i+1)%P.length,k=flat(E[i])==='x'?1:0,m=(P[i][k]+P[j][k])/2;P[i]=[...P[i]];P[j]=[...P[j]];P[i][k]=P[j][k]=m}
  P=P.filter((p,i)=>{const a=P[(i+P.length-1)%P.length],b=P[(i+1)%P.length],u=sub(p,a),v=sub(b,p);return Math.abs(u[0]*v[1]-u[1]*v[0])>.004*len(u)*len(v)});E=edges(P);
  const ops=[];for(const[k,L]of[['Door',r.doors],['Window',r.windows],['Door',r.openings]])for(const q of L||[]){const c=T([q.centerPoint.x,-q.centerPoint.y]);let b=null;E.forEach((e,i)=>{const s=dot(sub(c,e.O),e.d),t=Math.abs(dot(sub(c,e.O),e.n))+Math.max(0,-s,s-e.L)*3;if(!b||t<b.t)b={i,s,t}});if(!b||b.t>.6)continue;const w=Math.min(q.width,E[b.i].L);ops.push({id:q.id,k,w:b.i,c:Math.min(E[b.i].L-w/2,Math.max(w/2,b.s)),wd:w,h:q.height,s:q.sillHeight>.03?q.sillHeight:0,pass:L===r.openings})}
  return{name:r.name||j.title||'Room',scan:{P,H:r.height||r.metrics?.maximumHeight||0,ops,at:r.createdAt||j.createdAt||''},fix:{h:'',L:{},ops:{}}}})}

// ---------- typed readings go over the scanned sizes ----------
export function shape(rm){const F=rm.fix,P=rm.scan.P.map(p=>[...p]),E0=edges(P),n=P.length;
 for(const[i,t]of Object.entries(F.L)){const L=nn(t);if(!L||!E0[i])continue;const e=edges(P)[i],k=L-e.L,end=dot(P[(+i+1)%n],e.d)-.01;for(const p of P)if(dot(p,e.d)>=end){p[0]+=e.d[0]*k;p[1]+=e.d[1]*k}}
 // mv: a wall moved outwards by so much, for a recess or step whose place was corrected
 for(const[i,v]of Object.entries(F.mv||{})){const e=edges(P)[i],j=(+i+1)%n;if(e)for(const p of[P[i],P[j]]){p[0]+=e.n[0]*v;p[1]+=e.n[1]*v}}
 const live=rm.scan.ops.filter(q=>!F.ops[q.id]?.off),E=edges(P),ops=live.map((q,i)=>{const f=F.ops[q.id]||{},L0=E0[q.w].L,L=E[q.w].L,w=Math.min(nn(f.w)||q.wd,L),a0=q.c-q.wd/2,b0=L0-q.c-q.wd/2,g=(w-q.wd)/2,gap=z=>z<.2?z:z-g;
  let a=nn(f.a);if(a==null)a=a0<=b0?gap(a0):L-gap(b0)-w;a=Math.max(0,Math.min(L-w,a));return{id:q.id,k:q.k,no:(q.k==='Door'?'D':'W')+(live.slice(0,i+1).filter(z=>z.k===q.k).length),i:q.w,a,b:a+w,s:nn(f.s)??q.s,h:nn(f.h)||q.h,o:f.o||'',pass:q.pass,read:{w:!!nn(f.w),h:!!nn(f.h),s:nn(f.s)!=null,a:nn(f.a)!=null}}});
 return{P,E,ops,H:nn(F.h)||rm.scan.H,readH:!!nn(F.h)}}
/* built parts that a scan does not show: a step, a beam, a raised floor, a shower door, wall over a recess. Each is a box whose sides are
   given from corners of the room, x and y as [corner, distance], so that it keeps its place when a size is corrected; z from the floor, 'H' = ceiling.
   k: wall, step, floor, glass or fixture. A fixture stands against wall number on, may be oval (shape) and narrower at its foot (foot: 0.6) */
export function parts(rm){if(!rm.parts?.length)return[];const s=shape(rm),v=(q,a)=>s.P[q[0]][a]+q[1];return rm.parts.map(p=>{const x=p.x.map(q=>v(q,0)).sort((a,b)=>a-b),y=p.y.map(q=>v(q,1)).sort((a,b)=>a-b);const c=[(x[0]+x[1])/2,(y[0]+y[1])/2];return{n:p.n,k:p.k,t:p.t||'',on:p.on,foot:p.foot||1,dim:p.dim||'',z0:p.z[0],z1:p.z[1]==='H'?s.H:p.z[1],top:p.z[1]==='H',P:p.shape==='oval'?[...Array(28)].map((_,i)=>[c[0]+(x[1]-x[0])/2*Math.cos(i*Math.PI/14),c[1]+(y[1]-y[0])/2*Math.sin(i*Math.PI/14)]):[[x[0],y[0]],[x[1],y[0]],[x[1],y[1]],[x[0],y[1]]]}})}
/* extra views of a room, looking along n at the line from o to e */
/* which furniture is drawn, c.furnShow: all, scan = what the LiDAR found, own = built and imported (the pieces of the Furniture list, and fixtures loaded through Import scan), none. Older plans have noFurn and noScanF */
export const shown=c=>c.furnShow||(c.noFurn?'none':c.noScanF?'own':'all');
export const wants=c=>{const k=shown(c);return{scan:k==='all'||k==='scan',own:k==='all'||k==='own'}};
/* steps, glass and walls of a room always, its fixtures only when they are wanted */
export const fixed=(c,r)=>parts(r).filter(q=>q.k!=='fixture'||wants(c).own);
export function views(rm){const s=shape(rm),pt=q=>[s.P[q[0][0]][0]+q[0][1],s.P[q[1][0]][1]+q[1][1]];return(rm.views||[]).map(w=>{const O=pt(w.o),e=pt(w.e),L=len(sub(e,O)),d=[(e[0]-O[0])/L,(e[1]-O[1])/L];return{c:w.n,what:w.what||'',L,O,d,n:[d[1],-d[0]],only:w.parts,read:!!w.read,ops:[],plain:'',thRead:false,th:0}})}
/* corners of a part that is drawn from above: overhead is dashed */
export const overhead=p=>p.z0>1.5;
export const entry=rm=>{const D=rm.scan.ops.filter(q=>q.k==='Door'&&!rm.fix?.ops?.[q.id]?.off);return D.find(q=>q.id===(rm.join?.door||rm.entry))||D[0]};
/* names as you walk in through the entry door; a room that is not four-sided numbers its walls clockwise from WD */
export function names(rm){const n=rm.scan.P.length,e=entry(rm)?.w||0,N=[];for(let k=0;k<n;k++)N[(e+k)%n]=n===4?['WD','WL','WDO','WR'][k]:k?'W'+(k+1):'WD';return N}

// ---------- where each room lies ----------
/* a room joins another at a shared door {to, toDoor, door}, or back to back against a wall {to, toWall, wall, al, off}:
   al 'a' or 'b' = in line with the start or end of the other wall, else off = how far along it this room begins. t = thickness of the wall between */
export const byWall=j=>!!j?.to&&j.wall!=null&&j.toWall!=null;
export const tj=j=>nn(j?.t)??(byWall(j)?.25:.1);
export const root=L=>L.find(r=>r.scan&&!r.join?.to)||L.find(r=>r.scan);
export function layout(c){const L=(c.rooms||[]).filter(r=>r.scan),at={},r0=root(L);if(!r0)return{at,left:[]};const sh=new Map(L.map(r=>[r.id,shape(r)]));at[r0.id]={f:(c.scanTurn||0)*Math.PI/2,x:0,y:0};
 for(let go=true;go;){go=false;for(const r of L){if(at[r.id]||!r.join?.to||!at[r.join.to])continue;const T=sh.get(r.join.to),A=at[r.join.to],me=sh.get(r.id),J=r.join,wl=byWall(J);let q=T?.ops.find(z=>z.id===J.toDoor),m=me.ops.find(z=>z.id===J.door);
  if(wl){const e=T.E[J.toWall],g=me.E[J.wall];if(!e||!g)continue;const s0=J.al==='a'?0:J.al==='b'?e.L-g.L:Number(J.off)||0;q={i:J.toWall,a:s0,b:s0+g.L,read:{}};m={i:J.wall,a:0,b:g.L,read:{}}}if(!q||!m)continue;
  const e=T.E[q.i],w=p=>add(rot(p,A.f),[A.x,A.y]),nT=rot(e.n,A.f),C=add(w(add(e.O,e.d,(q.a+q.b)/2)),nT,tj(J)),g=me.E[m.i];let f=Math.atan2(-nT[1],-nT[0])-Math.atan2(g.n[1],g.n[0]);const s=rot(add(g.O,g.d,(m.a+m.b)/2),f),B=at[r.id]={f,x:C[0]-s[0],y:C[1]-s[1],moved:0},along=rot(e.d,A.f);
  // two scans rarely agree on where a door is (about 5 cm), so end walls that nearly line up are lined up, unless the door was measured in both rooms or the user says no
  if(!wl&&!r.join.free&&!(q.read.a&&m.read.a)){const side=(sh1,P,k)=>sh1.E.filter(z=>z.L>.5&&dot(rot(z.n,P.f),along)*k>.99).map(z=>dot(add(rot(z.O,P.f),[P.x,P.y]),along)),near=[];
   for(const k of[1,-1]){let b=null;for(const u of side(T,A,k))for(const v of side(me,B,k))if(Math.abs(u-v)<.13&&(b==null||Math.abs(u-v)<Math.abs(b)))b=u-v;if(b!=null)near.push(b)}
   if(near.length){const g=near.reduce((a,b)=>a+b)/near.length;B.x+=along[0]*g;B.y+=along[1]*g;B.moved=g}}
  // moved by hand: kept in the axes of the room it joins, so it still holds when the plan is turned
  {const N=r.join.n||[0,0],v=rot(N,A.f);B.x+=v[0];B.y+=v[1];B.t=Math.max(.02,tj(J)+dot(v,nT));B.at=[w(e.O),w(add(e.O,e.d,e.L))]}
  // one opening for both rooms, from the side where its width was measured
  const put=(from,P,F,to,R2,G)=>{const v=[from.a,from.b].map(z=>dot(sub(rot(sub(add(rot(add(F.O,F.d,z),P.f),[P.x,P.y]),[R2.x,R2.y]),-R2.f),G.O),G.d)).sort((a,b)=>a-b);to.a=Math.max(0,v[0]);to.b=Math.min(G.L,v[1])};if(wl);else if(m.read.w&&!q.read.w)put(m,B,g,q,A,e);else put(q,A,e,m,B,g);go=true}}
 for(const id in at)Object.assign(at[id],{P:sh.get(id).P,sh:sh.get(id)});
 const inside=[];const ids=Object.keys(at),box=id=>{const W=at[id].P.map(p=>world(at[id],p));return[Math.min(...W.map(p=>p[0])),Math.min(...W.map(p=>p[1])),Math.max(...W.map(p=>p[0])),Math.max(...W.map(p=>p[1]))]};
 for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){const a=box(ids[i]),b=box(ids[j]),x=Math.min(a[2],b[2])-Math.max(a[0],b[0]),y=Math.min(a[3],b[3])-Math.max(a[1],b[1]);if(x>.08&&y>.08&&at[ids[i]].P.length===4&&at[ids[j]].P.length===4)inside.push([ids[i],ids[j],Math.min(x,y)])}
 return{at,left:L.filter(r=>!at[r.id]),over:inside}}
export const world=(a,p)=>add(rot(p,a.f),[a.x,a.y]),local=(a,p)=>rot(sub(p,[a.x,a.y]),-a.f);
export const within=(p,P)=>{let c=false;for(let i=0,j=P.length-1;i<P.length;j=i++)if((P[i][1]>p[1])!==(P[j][1]>p[1])&&p[0]<(P[j][0]-P[i][0])*(p[1]-P[i][1])/(P[j][1]-P[i][1])+P[i][0])c=!c;return c};
const away=(p,P)=>Math.min(...edges(P).map(e=>{const s=Math.max(0,Math.min(e.L,dot(sub(p,e.O),e.d)));return len(sub(p,add(e.O,e.d,s)))}));
/* the outline moved outwards by t, or by t[i] for wall i */
export const grow=(P,t)=>{const E=edges(P),n=P.length,T=i=>Array.isArray(t)?t[i]:t;return P.map((p,i)=>{const j=(i+n-1)%n,a=E[j].n,b=E[i].n,ta=T(j),tb=T(i),d=a[0]*b[1]-a[1]*b[0];return Math.abs(d)<.2?add(p,b,Math.max(ta,tb)):add(p,[(ta*b[1]-tb*a[1])/d,(tb*a[0]-ta*b[0])/d])})};
/* outside thickness of each wall of a room: typed for that wall, else the one for all outside walls */
export const thick=(c,rm)=>rm.scan.P.map((_,i)=>nn(rm.fix.T?.[i])||nn(c.scanOut)||.25);
/* what lies behind each wall, step by step along it: {a, b, t, inner}. inner = another joined room, with the wall between them t thick */
export function behind(c,at){const L=(c.rooms||[]).filter(r=>at[r.id]),W=new Map(L.map(r=>[r.id,edges(at[r.id].P.map(p=>world(at[r.id],p)))]));return new Map(L.map(r=>{const T=thick(c,r);return[r.id,W.get(r.id).map((e,i)=>{
 const others=L.filter(x=>x!==r).flatMap(x=>W.get(x.id).filter(z=>dot(z.n,e.n)<-.98).map(z=>{const p=v=>[dot(sub(v,e.O),e.d),dot(sub(v,e.O),e.n)],q=p(z.O),w=p(add(z.O,z.d,z.L));return{a:Math.min(q[0],w[0]),b:Math.max(q[0],w[0]),g:(q[1]+w[1])/2}})).filter(z=>z.g>-.15&&z.g<.6&&z.b>.02&&z.a<e.L-.02);
 const xs=[...new Set([0,e.L,...others.flatMap(z=>[z.a,z.b])].map(x=>Math.max(0,Math.min(e.L,x))))].sort((x,y)=>x-y).filter((x,j,t)=>!j||x-t[j-1]>.02||x===e.L),parts=[];
 for(let j=1;j<xs.length;j++){const m=(xs[j-1]+xs[j])/2,z=others.filter(z=>z.a<=m&&z.b>=m).sort((p,q)=>p.g-q.g)[0],t=z?Math.max(.02,z.g):T[i],l=parts.at(-1);if(l&&l.inner===!!z&&Math.abs(l.t-t)<.004)l.b=xs[j];else parts.push({a:l?l.b:0,b:xs[j],t,inner:!!z})}return parts})]}))}
/* the join whose door is in wall i of this room, seen from either side */
export const joinAt=(c,rm,i)=>{const w=id=>rm.scan.ops.find(o=>o.id===id)?.w;return rm.join?.to&&(byWall(rm.join)?rm.join.wall===i:rm.join.door&&w(rm.join.door)===i)?rm:(c.rooms||[]).find(x=>x.join?.to===rm.id&&(byWall(x.join)?x.join.toWall===i:x.join.door&&w(x.join.toDoor)===i))||null};

// ---------- the floor plan: upright A4 at 1:50 if it fits, because that fills a phone screen best; else A3, else a smaller scale ----------
const SHEETS=[[50,'A4',210,297],[50,'A3',297,420],[50,'A3',420,297],[100,'A3',297,420],[100,'A3',420,297],[200,'A3',420,297],[500,'A3',420,297],[1000,'A3',420,297]];
export async function plan(c,title,PDFLib,furn=[]){const L=PDFLib,{at,left,over}=layout(c),rs=(c.rooms||[]).filter(r=>at[r.id]),out=nn(c.scanOut)||.25,doc=await L.PDFDocument.create(),mm=72/25.4,F=await doc.embedFont('Helvetica'),B=await doc.embedFont('Helvetica-Bold'),col=h=>L.rgb(...[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255)),clean=t=>String(t).replace(/[^\x20-\x7e\xa0-\xff]/g,' ');
 const all=rs.flatMap(r=>grow(at[r.id].P,thick(c,r)).map(p=>world(at[r.id],p))),x0=Math.min(0,...all.map(p=>p[0])),x1=Math.max(...all.map(p=>p[0]),1),y0=Math.min(...all.map(p=>p[1]),0),y1=Math.max(...all.map(p=>p[1]),1);
 const[sc,paper,PW,PH]=SHEETS.find(([s,,w,h])=>(x1-x0)*1000/s<=w-22&&(y1-y0)*1000/s<=h-72)||SHEETS.at(-1),pg=doc.addPage([PW*mm,PH*mm]),k=1000/sc,ox=PW/2-(x0+x1)/2*k,oy=(PH+52)/2-(y0+y1)/2*k,Q=p=>[(ox+p[0]*k)*mm,(oy+p[1]*k)*mm];
 const poly=(P,fill,w,s='#000000')=>pg.drawSvgPath('M'+P.map(p=>{const q=Q(p);return q[0].toFixed(2)+' '+(-q[1]).toFixed(2)}).join('L')+'Z',{x:0,y:0,...(fill?{color:col(fill)}:{}),...(w?{borderColor:col(s),borderWidth:w}:{})});
 const line=(a,b,w=.6,s='#000000',dash)=>{const p=Q(a),q=Q(b);pg.drawLine({start:{x:p[0],y:p[1]},end:{x:q[0],y:q[1]},thickness:w,color:col(s),...(dash?{dashArray:dash}:{})})};
 const text=(p,t,z=8,b=false,r=0,s='#000000',bg=false)=>{t=clean(t);const f=b?B:F,w=f.widthOfTextAtSize(t,z),q=Q(p),C=Math.cos(r*Math.PI/180),S=Math.sin(r*Math.PI/180),A=(x,y)=>({x:q[0]+x*C-y*S,y:q[1]+x*S+y*C});if(bg)pg.drawRectangle({...A(-w/2-1.3,-z*.36-.8),width:w+2.6,height:z+.6,rotate:L.degrees(r),color:L.rgb(1,1,1)});pg.drawText(t,{...A(-w/2,-z*.34),size:z,font:f,rotate:L.degrees(r),color:col(s)})};
 for(const r of rs)poly(grow(at[r.id].P,thick(c,r)).map(p=>world(at[r.id],p)),null,2.4);for(const r of rs)poly(grow(at[r.id].P,thick(c,r)).map(p=>world(at[r.id],p)),'#b9c4d4');
 const used=new Map();for(const r of rs)if(r.join?.to&&at[r.join.to]){const t=at[r.id].t??tj(r.join);used.set(r.join.door,t);used.set(r.join.toDoor,t)}
 const each=f=>{for(const r of rs){const a=at[r.id],s=a.sh;for(const q of s.ops)f(q,(x,t)=>{const e=s.E[q.i];return world(a,add(add(e.O,e.d,x),e.n,t))},used.get(q.id)??thick(c,r)[q.i],r)}};
 each((q,N,t)=>poly([N(q.a,0),N(q.b,0),N(q.b,t),N(q.a,t)],'#ffffff',.8));
 for(const r of rs)poly(at[r.id].P.map(p=>world(at[r.id],p)),'#ffffff',1.1);
 for(const q of furn)for(const[a,b]of tops(q))line(a,b,.55,q.own?'#5b6570':'#8a8f96');
 for(const r of rs)for(const q of fixed(c,r)){const W=q.P.map(p=>world(at[r.id],p));if(q.k==='fixture'){poly(W,'#ffffff',.55,'#333333');continue}W.forEach((p,i)=>line(p,W[(i+1)%4],q.k==='glass'?.9:.55,q.k==='glass'?'#3d7ea6':'#333333',overhead(q)?[2,1.6]:undefined))}
 each((q,N,t,r)=>{if(q.k==='Window'){for(const e of[.42,.58])line(N(q.a,t*e),N(q.b,t*e));return}line(N(q.a,0),N(q.b,0),1.4,'#ffffff');const w=q.b-q.a,o=q.o;
  if(o[0]==='i'||o[0]==='o'){const d=o[0]==='i'?-1:1,t0=d>0?t:0,h=o[1]==='l'?q.a:q.b,e=o[1]==='l'?1:-1;line(N(h,t0),N(h,t0+d*w),1.3);let p=null;for(let i=0;i<=20;i++){const g=Math.PI/2*i/20,m=N(h+e*w*Math.sin(g),t0+d*w*Math.cos(g));if(p)line(p,m,.5);p=m}}
  else if(o[0]==='s'){const d=o==='sl'?-1:1;poly([N(q.a,-.03),N(q.b,-.03),N(q.b,-.07),N(q.a,-.07)],'#ffffff',.7);line(N(d<0?q.a:q.b,-.05),N((d<0?q.a:q.b)+d*w,-.05),.5,'#666666',[2,2])}});
 // where each size sits on the page, in PDF points from the top left, so that a double tap can find it: seg = [x1,y1,x2,y2]
 const hits=[],seg=(p,q)=>[...Q(p),...Q(q)].map((z,i)=>+(i%2?PH*mm-z:z).toFixed(1)),twin=new Map(rs.filter(r=>r.join?.to&&at[r.join.to]).map(r=>[r.join.door,[r.id,r.join.toDoor]]));
 for(const r of rs)for(const q of at[r.id].sh.ops){if(twin.has(q.id)&&at[r.id].sh.ops.includes(q)&&r.join?.door===q.id)continue;const a=at[r.id],e=a.sh.E[q.i],N=(x,t)=>world(a,add(add(e.O,e.d,x),e.n,t)),pt=1/(k*mm),j=rs.find(z=>z.join?.to===r.id&&z.join.toDoor===q.id),mate=j&&at[j.id].sh.ops.find(z=>z.id===j.join.door),d=rot(e.d,a.f);let g=Math.atan2(d[1],d[0])*180/Math.PI;g=((g+90.5)%180+180)%180-90.5;
  text(N((q.a+q.b)/2,fixed(c,r).some(z=>z.k==='fixture'&&z.on===q.i)?(used.get(q.id)??thick(c,r)[q.i])+9.5*pt:-9.5*pt),(q.read.w||mate?.read.w?'':'~')+(q.b-q.a).toFixed(2),6.5,false,Math.abs(g)<.6?0:g,'#1c4fa0',true);// the whole opening can be tapped, from both sides of the wall, and so can the floor its door swings over
  const T=used.get(q.id)??thick(c,r)[q.i],o2=mate?.o||'',o=q.o||(o2&&o2[0]!=='s'?(o2[0]==='i'?'o':'i'):''),box=(s,t)=>[N(q.a,s),N(q.b,s),N(q.b,t),N(q.a,t)].map(p=>seg(p,p).slice(0,2));
  hits.push({k:'op',r:r.id,id:q.id,seg:seg(N(q.a,-6*pt),N(q.b,-6*pt)),box:box(-14*pt,T+14*pt),...(o[0]==='i'?{sw:box(-(q.b-q.a),0)}:o[0]==='o'?{sw:box(T,T+q.b-q.a)}:{}),...(j?{r2:j.id,id2:j.join.door}:{})})}
 // the thickness of each wall, written along it in its longest stretch without a door or window
 const back=behind(c,at);for(const r of rs){const a=at[r.id],s=a.sh;s.E.forEach((e,i)=>{const J=joinAt(c,r,i),mine=J===r,ops=s.ops.filter(q=>q.i===i).sort((p,q)=>p.a-q.a),free=[];for(const p of back.get(r.id)[i]){if(p.inner&&!mine)continue;let x=p.a;for(const q of[...ops.filter(q=>q.b>p.a&&q.a<p.b),{a:p.b,b:p.b}]){if(q.a-x>.12)free.push({a:x,b:q.a,t:p.inner?a.t:p.t,inner:p.inner});x=Math.max(x,q.b)}}
  const pt=1/(k*mm),N=(x,t)=>world(a,add(add(e.O,e.d,x),e.n,t)),d=rot(e.d,a.f);let g=Math.atan2(d[1],d[0])*180/Math.PI;g=((g+90.5)%180+180)%180-90.5;
  for(const inner of[true,false]){const F2=free.filter(z=>z.inner===inner).sort((p,q)=>q.b-q.a-p.b+p.a);F2.forEach((z,n)=>{hits.push({k:'thick',r:r.id,i,inner,seg:seg(N(z.a+.05,z.t/2),N(z.b-.05,z.t/2))});if(n)return;const typed=inner?nn(J.join.t)!=null:nn(r.fix.T?.[i])||nn(c.scanOut),t=(typed?'':'~')+z.t.toFixed(2)+' thick',size=Math.min(6.5,z.t/pt*.8);if(size>=3&&F.widthOfTextAtSize(t,size)+4<(z.b-z.a)/pt)text(N((z.a+z.b)/2,z.t/2),t,size,false,Math.abs(g)<.6?0:g,'#1c4fa0')})}})}
 for(const r of rs){const a=at[r.id],s=a.sh,W=a.P.map(p=>world(a,p)),bx=[Math.min(...W.map(p=>p[0])),Math.min(...W.map(p=>p[1])),Math.max(...W.map(p=>p[0])),Math.max(...W.map(p=>p[1]))],cx=(bx[0]+bx[2])/2,cy=(bx[1]+bx[3])/2,w=bx[2]-bx[0],h=bx[3]-bx[1],K=50/sc,pt=1/(k*mm);
  const lab=(x)=>{let red=false;s.E.forEach((e,i)=>{const d=rot(e.d,a.f);if(Math.abs(Math.abs(d[x])-1)<.02&&nn(r.fix.L[i]))red=true});return red?'':'~'},fit=(t,z,b,room)=>Math.min(z,z*room/(((b?B:F).widthOfTextAtSize(clean(t),z)+4)*pt));
  const up=h>w*1.6&&w<1.6,R=up?90:0,room=up?h:w,nm=r.name.toUpperCase(),in2=lab(0)&&lab(1)?'~':'',l2=(lab(0)||lab(1)?'~':'')+area(a.P).toFixed(1)+' sq m, ceiling '+(s.readH?'':'~')+s.H.toFixed(2),LB=r.lab||{},spot=q=>q&&world(a,[s.P[q[0][0]][0]+q[0][1],s.P[q[1][0]][1]+q[1][1]]),sz=LB.s||1,lc=spot(LB.c)||[cx,cy],off=(z)=>up?[lc[0]-z*sz*pt,lc[1]]:[lc[0],lc[1]+z*sz*pt];void in2;   // lab: places given for the room's name and its two dimension lines, clear of fixtures
  hits.push({k:'room',r:r.id,seg:up?seg([cx,cy-h*.2],[cx,cy+h*.2]):seg([cx-w*.2,cy],[cx+w*.2,cy])});{const bg=!!furn.length||!!r.parts?.length;text(off(6),nm,fit(nm,12*sz,true,room*.72),true,R,'#000000',bg);text(off(-7),l2,fit(l2,8*sz,false,room*.72),false,R,'#000000',bg)}
  const y=spot(LB.h)?.[1]??bx[3]-Math.min(.55,h*.2),x=spot(LB.v)?.[0]??bx[0]+Math.min(.4,w*.2),tick=(p)=>line(add(p,[-2.4*pt,-2.4*pt]),add(p,[2.4*pt,2.4*pt]),.5,'#1c4fa0');
  for(const[p,q,t,v]of[[[bx[0],y],[bx[2],y],lab(0)+w.toFixed(2),0],[[x,bx[1]],[x,bx[3]],lab(1)+h.toFixed(2),90]]){hits.push({k:'wall',r:r.id,x:v?1:0,seg:seg(p,q),at:seg([(p[0]+q[0])/2,(p[1]+q[1])/2+(v?-h*.22:0)],p).slice(0,2)});line(p,q,.5,'#1c4fa0');tick(p);tick(q);text([(p[0]+q[0])/2+(v?0:.0),(p[1]+q[1])/2+(v?-h*.22:0)],t,8,false,v,'#1c4fa0',true)}}
 if(rs.length){const g=6.5/k,X=all.map(p=>p[0]),Y=all.map(p=>p[1]),l=Math.min(...X),h=Math.max(...X),d=Math.min(...Y),u=Math.max(...Y);for(const[i,p,r]of[[0,[(l+h)/2,d-g],0],[1,[h+g,(d+u)/2],90],[2,[(l+h)/2,u+g],0],[3,[l-g,(d+u)/2],90]]){const t=side(c,i);if(t)text(p,t,10,true,r,'#0b3a8f',true)}}
 const put=(x,y,t,z=8,b=false,s='#000000')=>pg.drawText(clean(t),{x:x*mm,y:y*mm,size:z,font:b?B:F,color:col(s)}),room=(PW-28-(c.compass?.n!=null?20:0))*mm;if(c.compass?.n!=null){const a=c.compass.n*Math.PI/180,C=[(PW-22)*mm,32*mm],P=(d,r)=>[C[0]+Math.sin(a+d)*r,C[1]+Math.cos(a+d)*r],q=[P(0,17),P(2.6,11),P(Math.PI,4),P(-2.6,11)],t=P(0,23);pg.drawSvgPath('M'+q.map(p=>p[0].toFixed(2)+' '+(-p[1]).toFixed(2)).join('L')+'Z',{x:0,y:0,color:col('#b3261e')});pg.drawText('N',{x:t[0]-3.6,y:t[1]-3.5,size:10,font:B,color:col('#b3261e')})}pg.drawRectangle({x:10*mm,y:8*mm,width:(PW-20)*mm,height:44*mm,borderColor:col('#000000'),borderWidth:.8});
 const cut=(t,z,b)=>{t=clean(t);const f=b?B:F;while(t.length>4&&f.widthOfTextAtSize(t,z)>room)t=t.slice(0,-1);return t},w=[...(left?.length?['Not joined yet, so not shown: '+left.map(r=>r.name).join(', ')+'.']:[]),...(over||[]).map(o=>{const n=i=>rs.find(r=>r.id===o[i]).name;return n(0)+' and '+n(1)+' overlap by '+o[2].toFixed(2)+': check the shared door.'})];if(!rs.length)w.unshift('No rooms yet. Tap Make room, then Import scan.');
 put(14,45,cut(('Floor plan from room scans: '+title).toUpperCase(),12,true),12,true);put(14,39.5,'Scale 1:'+sc+' at '+paper+'. Print at 100% / actual size. Dimensions in metres.');put(14,35,'Made '+new Date().toLocaleString('en-GB',{day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'})+'. Outside walls '+(nn(c.scanOut)?'':'not measured, ')+'drawn '+out.toFixed(2)+' unless the wall says otherwise.');
 put(14,30.5,'~ = from the LiDAR scan: walls about 0.05 either way, windows more. No ~ = read on site. '+(furn.some(q=>!q.own)?'Light grey outlines = furniture from the scan, approximate.':furn.length?'Furniture: generic shapes, placed by hand.':'Double tap a size in the app to correct it.'));if(w.length)put(14,26,cut(w.join(' '),8,true),8,true,'#b3261e');put(14,12,cut('INDICATIVE ONLY. Not for construction or submission without a site survey.',8,true),8,true);
 for(let i=0;i<2;i++)pg.drawRectangle({x:(14+i*20)*mm,y:17*mm,width:20*mm,height:2*mm,color:i?L.rgb(1,1,1):L.rgb(0,0,0),borderColor:L.rgb(0,0,0),borderWidth:.6});for(let i=0;i<3;i++)put(13+i*20,20.3,String(+(i*20/k).toFixed(1)),7);put(57,17,'m',7);
 const map={v:VER,hits,sc,ox,oy,ph:PH,rooms:Object.fromEntries(rs.map(r=>[r.id,{f:at[r.id].f,x:at[r.id].x,y:at[r.id].y,P:at[r.id].P}])),root:root(c.rooms||[])?.id||''};return{data:await doc.save(),map}}
/* the four sides of a plan, 0 = bottom, 1 right, 2 top, 3 left: the name of what lies there, and the way it faces */
export const EIGHT=['N','NE','E','SE','S','SW','W','NW'];
export function facing(c,k){const n=c.compass?.n;return n==null?'':EIGHT[Math.round((([180,90,0,270][k]-n+720)%360)/45)%8]}
export function side(c,k){const f=facing(c,k);let t=(c.ext?.n?.[k]||'').trim();if(f)t=t.replace(/\s*\((N|NE|E|SE|S|SW|W|NW)\)$/i,'');return t&&f?t+' ('+f+')':t||f}
/* photo dots stay with their room when the plan is drawn again: a dot is tied to the room it lies in or beside, else to the first room */
export function carry(points,was,now){if(!was||!now)return;const K=200/25.4;for(const p of points){const m=[p.x/K,was.ph-p.y/K],w=[(m[0]-was.ox)*was.sc/1000,(m[1]-was.oy)*was.sc/1000];let id='',d=.45;
  for(const[k,a]of Object.entries(was.rooms)){const l=local(a,w);if(within(l,a.P)){id=k;break}const g=away(l,a.P);if(g<d){d=g;id=k}}
  if(!now.rooms[id])id=now.rooms[was.root]?was.root:Object.keys(now.rooms).find(k=>was.rooms[k])||'';const a=was.rooms[id],b=now.rooms[id],q=a&&b?world(b,local(a,w)):w;
  p.x=(now.ox+q[0]*1000/now.sc)*K;p.y=(now.ph-(now.oy+q[1]*1000/now.sc))*K;if(a&&b&&p.ang!=null)p.ang-=b.f-a.f;if(p.r)p.r*=was.sc/now.sc}}

// ---------- furniture, from the USDZ of the same scan ----------
/* the text files inside a USDZ, which is a plain zip */
async function unpack(buf){const d=new DataView(buf),u=new Uint8Array(buf),T=new TextDecoder(),out=[];let e=buf.byteLength-22;while(e>=0&&d.getUint32(e,true)!==0x06054b50)e--;if(e<0)throw Error('The USDZ could not be read.');
 let p=d.getUint32(e+16,true);for(let i=d.getUint16(e+10,true);i>0&&d.getUint32(p,true)===0x02014b50;i--){const how=d.getUint16(p+10,true),n=d.getUint32(p+20,true),l=d.getUint16(p+28,true),h=d.getUint32(p+42,true),name=T.decode(u.subarray(p+46,p+46+l));p+=46+l+d.getUint16(p+30,true)+d.getUint16(p+32,true);
  if(!/\/(Model|Parametric)\/.*\.usda$/.test(name))continue;const s=h+30+d.getUint16(h+26,true)+d.getUint16(h+28,true);let b=u.subarray(s,s+n);if(how===8)b=new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());else if(how)continue;out.push([name,T.decode(b)])}return out}
const nums=t=>(t.match(/-?\d+(?:\.\d+)?(?:e[-+]?\d+)?/gi)||[]).map(Number);
/* a piece seen from above: the outline of its top faces, as lines */
export function tops(q){if(q.S)return q.S;const K=p=>Math.round(p[0]*500)+','+Math.round(p[1]*500),E=new Map;for(let i=0;i<q.T.length;i+=3){const[a,b,c]=[q.V[q.T[i]],q.V[q.T[i+1]],q.V[q.T[i+2]]],s=Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]));if(s<1e-5||Math.max(a[2],b[2],c[2])-Math.min(a[2],b[2],c[2])>.01||a[2]<.03)continue;
  for(const[u,v]of[[a,b],[b,c],[c,a]]){const k=[K(u),K(v)].sort().join(' '),z=k+' '+Math.round(a[2]*50);const o=E.get(z);if(o)o.n++;else E.set(z,{n:1,k,l:[u.slice(0,2),v.slice(0,2)]})}}
 const done=new Set;return[...E.values()].filter(o=>o.n===1&&!done.has(o.k)&&done.add(o.k)).map(o=>o.l)}
/* the pieces in the room's axes: corners [u, v, height above the floor], triangles, size. Null if the file is not of this scan */
export async function furniture(rm,buf){const parts=(await unpack(buf)).map(([name,t])=>{const m=nums(/xformOp:transform = \((.*)\)/.exec(t)?.[1]||'');return{name,cat:/string Category = "([^"]*)"/.exec(t)?.[1]||'',id:/string UUID = "([^"]*)"/.exec(t)?.[1]||'',m:m.length===16?m:null,t,param:name.includes('/Parametric/')}}).filter(q=>q.m);
 const E=edges(rm.scan.P),flat=q=>[q.m[12],-q.m[14]],walls=parts.filter(q=>q.param&&/\/Wall\d*\.usda$/.test(q.name)),pairs=rm.scan.ops.map(o=>[o,parts.find(q=>q.param&&q.id===o.id)]).filter(z=>z[1]);if(!pairs.length||!walls.length)return null;
 // the scan's axes to the room's: turned so that a door lies along its wall, moved so that the doors and windows meet; the half turn that puts the walls on the outline wins
 const to=pairs.map(([o])=>add(E[o.w].O,E[o.w].d,o.c)),from=pairs.map(z=>flat(z[1])),mean=L=>L.reduce((a,b)=>add(a,b),[0,0]).map(z=>z/L.length),e0=E[pairs[0][0].w].d,m0=pairs[0][1].m,f0=Math.atan2(e0[1],e0[0])-Math.atan2(-m0[2],m0[0]);let best=null;
 for(const f of[f0,f0+Math.PI]){const a=mean(to),b=rot(mean(from),f),k=sub(a,b),X=p=>add(rot(p,f),k),g=walls.reduce((s,w)=>s+away(X(flat(w)),rm.scan.P),0)/walls.length;if(!best||g<best.g)best={X,g}}
 if(best.g>.2)return null;const floor=Math.min(...walls.map(w=>w.m[13]-(nums(/xformOp:scale = \(([^)]*)\)/.exec(w.t)?.[1]||'')[1]||rm.scan.H)/2)),E1=edges(shape(rm).P);
 return parts.filter(q=>!q.param&&!/\/(Walls|Floors)\//.test(q.name)&&!/^(Wall|Floor|Door|Window|Opening)$/i.test(q.cat)).map(q=>{const n=nums(/point3f\[\] points = \[(.*)\]/.exec(q.t)?.[1]||''),I=nums(/faceVertexIndices = \[(.*)\]/.exec(q.t)?.[1]||''),ct=nums(/faceVertexCounts = \[(.*)\]/.exec(q.t)?.[1]||'');if(n.length<9||!I.length)return null;
  const T=[];let at=0;for(const c of ct){for(let i=2;i<c;i++)T.push(I[at],I[at+i-1],I[at+i]);at+=c}const V=[],lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9],m=q.m;
  for(let i=0;i+2<n.length;i+=3){const[x,y,z]=n.slice(i,i+3);[x,y,z].forEach((c,j)=>{lo[j]=Math.min(lo[j],c);hi[j]=Math.max(hi[j],c)});const w=best.X([x*m[0]+y*m[4]+z*m[8]+m[12],-(x*m[2]+y*m[6]+z*m[10]+m[14])]);V.push([w[0],w[1],x*m[1]+y*m[5]+z*m[9]+m[13]-floor])}
  // a piece that stands against a wall stays against it when the wall's size is corrected
  let mv=[0,0];for(const ax of[0,1]){const s=[];E.forEach((e,i)=>{if(Math.abs(e.n[ax])<.9||Math.max(...V.map(p=>dot(sub(p,e.O),e.n)))<-.25)return;s.push(dot(sub(E1[i].O,e.O),e.n)*e.n[ax])});if(s.length)mv[ax]=s.reduce((a,b)=>a+b)/s.length}
  return{k:q.cat||'Furniture',V:V.map(p=>[p[0]+mv[0],p[1]+mv[1],Math.max(0,p[2])]),T,w:hi[0]-lo[0],h:hi[1]-lo[1],d:hi[2]-lo[2]}}).filter(Boolean)}
