/* outside elevations of the joined rooms: what you see standing square to each side. Openings and walls come from the rooms; ground and roof are typed (c.ext) */
import * as Scan from './scans.js';
const nn=Scan.nn,f2=v=>v.toFixed(2),dot=(a,b)=>a[0]*b[0]+a[1]*b[1],rot=(p,f)=>[p[0]*Math.cos(f)-p[1]*Math.sin(f),p[0]*Math.sin(f)+p[1]*Math.cos(f)];
/* side 0 is the bottom of the plan, then right, top and left. n points at the viewer, u to the viewer's right */
const SIDE=[{n:[0,-1],u:[1,0]},{n:[1,0],u:[0,1]},{n:[0,1],u:[-1,0]},{n:[-1,0],u:[0,-1]}];
export const NAMES=['Front','Right side','Back','Left side'],WHERE=['bottom of the plan','right of the plan','top of the plan','left of the plan'],CORNER=['bl','br','tr','tl'];
export const ROOF={'':'Not given','flat':'Flat','gable':'Gable','hip':'Hip','mono':'Single slope'};
export function views(c){const{at}=Scan.layout(c),L=(c.rooms||[]).filter(r=>at[r.id]);if(!L.length)return null;const bk=Scan.behind(c,at),root=Scan.root(c.rooms),en=root&&Scan.entry(root);
 const W=L.map(r=>{const a=at[r.id],T=Scan.thick(c,r),G=Scan.grow(a.P,T).map(p=>Scan.world(a,p));return{r,a,T,G}}),all=W.flatMap(w=>w.G),Z=Math.max(...W.map(w=>w.a.sh.H)),readH=W.some(w=>w.a.sh.readH&&w.a.sh.H===Z);
 return{Z,readH,list:SIDE.map(({n,u},k)=>{const F=[];for(const w of W)w.a.sh.E.forEach((e,i)=>{const d=dot(rot(e.n,w.a.f),n);if(d<.5)return;const p=w.G[i],q=w.G[(i+1)%w.G.length],s=[dot(p,u),dot(q,u)].sort((x,y)=>x-y);F.push({w,i,a:s[0],b:s[1],z:(dot(p,n)+dot(q,n))/2})});
  const u0=Math.min(...all.map(p=>dot(p,u))),u1=Math.max(...all.map(p=>dot(p,u))),near=x=>F.filter(f=>f.a<=x&&f.b>=x).sort((p,q)=>q.z-p.z)[0],xs=[...new Set([u0,u1,...F.flatMap(f=>[f.a,f.b])])].sort((x,y)=>x-y),faces=[];
  for(let j=1;j<xs.length;j++){if(xs[j]-xs[j-1]<.004)continue;const f=near((xs[j-1]+xs[j])/2),l=faces.at(-1);if(!f)continue;if(l&&Math.abs(l.z-f.z)<.06&&Math.abs(l.b-xs[j-1])<.01)l.b=xs[j];else faces.push({a:xs[j-1],b:xs[j],z:f.z})}
  const ops=[];for(const f of F)for(const q of f.w.a.sh.ops){if(q.i!==f.i)continue;const m=(q.a+q.b)/2,part=bk.get(f.w.r.id)[f.i].find(p=>m>=p.a&&m<=p.b);if(!part||part.inner)continue;const e=f.w.a.sh.E[f.i],X=v=>dot(Scan.world(f.w.a,[e.O[0]+e.d[0]*v,e.O[1]+e.d[1]*v]),u),s=[X(q.a),X(q.b)].sort((x,y)=>x-y),t=near((s[0]+s[1])/2);if(!t||t.z-f.z>.06)continue;ops.push({id:q.id,k:q.k,a:s[0]-u0,b:s[1]-u0,s:q.s,h:q.h,rd:q.read,room:f.w.r.name,entry:f.w.r===root&&q.id===(en?.id??en)})}
  // two rooms can both hold the same opening
  ops.sort((p,q)=>p.a-q.a);return{k,L:u1-u0,faces:faces.map(f=>({a:f.a-u0,b:f.b-u0,z:f.z})),ops:ops.filter((q,i)=>!ops.slice(0,i).some(p=>p.k===q.k&&Math.abs(p.a-q.a)<.1&&Math.abs(p.b-q.b)<.1)).reduce(join,[]).map((q,i)=>({...q,code:'FRBL'[k]+(i+1)}))}})}}
/* windows of two rooms with only the thin wall between them are one opening in the outside wall */
function join(A,q){const p=A.at(-1);if(!p||p.k!=='Window'||q.k!=='Window'||p.room===q.room||q.a-p.b>.16||Math.abs(p.s-q.s)>.06||Math.abs(p.s+p.h-q.s-q.h)>.06)return[...A,q];const t=Math.max(p.s+p.h,q.s+q.h),s=Math.min(p.s,q.s);A[A.length-1]={...p,b:q.b,s,h:t-s,also:[...(p.also||[]),q.id],rd:{w:p.rd.w&&q.rd.w,h:p.rd.h&&q.rd.h,s:p.rd.s&&q.rd.s}};return A}
/* heights from readings taken outside, all down to the ground (c.ext.s[side]): o = top of each opening, wl wr = wall top at the left and right corner,
   gu = underside of the gutter, ap = top of the roof, w = whole width. The top of an opening above the floor is known from the room, so each reading
   gives the ground there; the wall, gutter and roof heights above the floor follow from it. gl[side] = a ground line [[x, below the floor], ...] taken from a photo */
export function solve(c,V){const X=c.ext||{},rv=nn(X.rv)||0,warn=[],gc=CORNER.map(k=>nn(X.g?.[k])),mono=X.roof==='mono',avg=A=>A.reduce((a,b)=>a+b)/A.length,spread=A=>A.length>1?Math.max(...A)-Math.min(...A):0;
 const run=(P,x)=>{if(x<=P[0][0])return P[0][1];for(let i=1;i<P.length;i++)if(x<=P[i][0])return P[i-1][1]+(P[i][1]-P[i-1][1])*(x-P[i-1][0])/(P[i][0]-P[i-1][0]||1);return P.at(-1)[1]},order=P=>P.sort((a,b)=>a[0]-b[0]);
 const side=V.list.map(v=>{const S=X.s?.[v.k]||{},L=v.L,ph=X.gl?.[v.k]?.length?X.gl[v.k].map(p=>[+p[0],+p[1]]):null,line=ph||[];for(const q of v.ops){q.top=q.s+q.h+rv;q.read=nn(S.o?.[q.id])??(q.also||[]).map(i=>nn(S.o?.[i])).find(v=>v!=null)??null;if(q.read!=null&&!ph)line.push([(q.a+q.b)/2,q.read-q.top])}
  if(!ph)for(const[g,x]of[[gc[v.k],0],[gc[(v.k+1)%4],L]])if(g!=null)line.push([x,g]);return{v,S,L,line:order(line),w:[nn(S.wl),nn(S.wr)]}});
 // wall top above the floor. The wall top is level, so two wall readings also show how the ground falls between them (not under a single slope roof)
 const at=(z,x)=>z.line.find(p=>Math.abs(p[0]-x)<.6),good=[],rough=[];for(const z of side){if(!z.line.length)continue;const[a,b]=z.w;
  for(const[w,x]of[[a,0],[b,z.L]])if(w!=null){const p=at(z,x);(p&&Math.abs(p[0]-x)<.05?good:rough).push(w-run(z.line,x))}
  if(!mono&&a!=null&&b!=null)for(const p of z.line)if(p[0]>.05&&p[0]<z.L-.05)good.push(a+(b-a)*p[0]/z.L-p[1])}
 const tops=good.length?good:rough,typed=nn(X.top),top=typed||(tops.length?mono?Math.min(...tops):avg(tops):V.Z),read=!!typed||tops.length>0;
 if(!mono&&read)for(const z of side){for(const[w,x]of[[z.w[0],0],[z.w[1],z.L]])if(w!=null&&!z.line.some(p=>Math.abs(p[0]-x)<.05))z.line.push([x,w-top]);order(z.line)}
 // a corner belongs to two sides: what one side found there helps the other
 const own=side.map(z=>z.line.length>0),more=side.map((z,k)=>{const l=side[(k+3)%4],r=side[(k+1)%4],A=[],a=at(l,l.L)||l.line.at(-1),b=at(r,0)||r.line[0];if(!at(z,0)&&a)A.push([0,a[1]]);if(!at(z,z.L)&&b)A.push([z.L,b[1]]);return A});side.forEach((z,k)=>{z.line.push(...more[k]);order(z.line)});
 const known=side.flatMap(z=>z.line.map(p=>p[1])),mean=known.length?avg(known):0,apex=[];
 for(const z of side){z.known=z.line.length>0;if(!z.known)z.line=[[0,mean]];z.at=x=>run(z.line,x);const a=nn(z.S.ap),g=nn(z.S.gu);if(z.known&&a!=null)apex.push(a-z.at(z.L/2));z.gut=g!=null&&z.known?g-z.at(z.L/2):null;const w=nn(z.S.w);if(w!=null)z.check=w-z.L}
 const rise=nn(X.rise)||(apex.length?Math.max(0,avg(apex)-top):mono&&tops.length>1?Math.max(...tops)-top:0);
 if(!mono&&spread(tops)>.05)warn.push('Wall height differs by '+f2(spread(tops))+' m between readings.');if(spread(apex)>.05)warn.push('Roof height differs by '+f2(spread(apex))+' m between sides.');
 return{side,top,topRead:read,rise,riseRead:!!nn(X.rise)||apex.length>0||(mono&&tops.length>1),known:known.length>0,warn,all:own.every(Boolean)}}
/* the plan was turned a quarter clockwise: what belongs to a side or corner goes with it */
export function turn(X){if(!X)return;const g=X.g||{},q=o=>o&&Object.fromEntries([0,1,2,3].filter(k=>o[(k+1)%4]!=null).map(k=>[k,o[(k+1)%4]]));X.g={tl:g.bl||'',bl:g.br||'',br:g.tr||'',tr:g.tl||''};if(X.s)X.s=q(X.s);if(X.gl)X.gl=q(X.gl);if(X.n)X.n=[0,1,2,3].map(k=>X.n[(k+1)%4]||'');if(X.ridge||X.roof)X.ridge=X.ridge==='y'?'x':'y';X.high=String((Number(X.high||0)+3)%4)}

const clean=t=>String(t).replace(/[\u2013\u2014]/g,'-').replace(/[\u2018\u2019]/g,"'").replace(/[^\x20-\x7e\xa0-\xff]/g,'');
export async function sheet(c,title,PDFLib){const V=views(c);if(!V)throw Error('No joined rooms yet.');const X=c.ext||{},Q=solve(c,V),top=Q.top,typedTop=Q.topRead,ov=nn(X.ov)||0,vg=nn(X.vg)??ov,bd=X.roof==='gable'?nn(X.bd)||0:0,rise=X.roof&&X.roof!=='flat'?Q.rise:0,deep=Math.max(0,...Q.side.flatMap(z=>z.line.map(p=>p[1])));
 const L=PDFLib,doc=await L.PDFDocument.create(),F=await doc.embedFont('Helvetica'),B=await doc.embedFont('Helvetica-Bold'),mm=72/25.4,pg=doc.addPage([420*mm,297*mm]),col=h=>L.rgb(...[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255)),K='#000000',BL='#1c4fa0',GY='#666666',RD='#b3261e';doc.setTitle(clean(title)+', outside elevations');
 const wide=Math.max(...V.list.map(v=>v.L))+2*Math.max(ov,vg),high=top+rise+deep+(X.roof==='flat'?.15:0),sc=[50,75,100,125,150,200,250,500].find(s=>wide*1000/s<=168&&high*1000/s<=82)||1000,m=1000/sc;
 const line=(a,b,w=.8,k=K,dash)=>pg.drawLine({start:{x:a[0]*mm,y:a[1]*mm},end:{x:b[0]*mm,y:b[1]*mm},thickness:w,color:col(k),...(dash?{dashArray:dash}:{})});
 const poly=(P,fill,w=.9,k=K)=>pg.drawSvgPath('M'+P.map(p=>(p[0]*mm).toFixed(3)+' '+(-p[1]*mm).toFixed(3)).join('L')+'Z',{x:0,y:0,...(w?{borderColor:col(k),borderWidth:w}:{}),...(fill?{color:col(fill)}:{})});
 const size=(t,z,b)=>(b?B:F).widthOfTextAtSize(clean(t),z)/mm,text=(x,y,t,z=8,b=false,r=0,k=K,bg=false)=>{t=clean(t);const w=size(t,z,b)*mm,R=r*Math.PI/180,C=Math.cos(R),s=Math.sin(R),at=(dx,dy)=>({x:x*mm+dx*C-dy*s,y:y*mm+dx*s+dy*C});if(bg)pg.drawRectangle({...at(-w/2-1.3,-z*.36-.8),width:w+2.6,height:z+.6,rotate:L.degrees(r),color:L.rgb(1,1,1)});pg.drawText(t,{...at(-w/2,-z*.34),size:z,font:b?B:F,rotate:L.degrees(r),color:col(k)})};
 const dim=(a,b,t)=>{line(a,b,.5,BL);for(const p of[a,b])line([p[0]-.8,p[1]-.8],[p[0]+.8,p[1]+.8],.5,BL);const v=Math.abs(a[0]-b[0])<Math.abs(a[1]-b[1]),len=Math.hypot(a[0]-b[0],a[1]-b[1]),tight=len<size(t,8)+2;text((a[0]+b[0])/2+(tight&&v?-3.4:0),(a[1]+b[1])/2+(tight&&!v?2.8:0),t,tight?7:8,false,v&&!tight?90:0,BL,!tight)};
 for(const v of V.list){const cx=v.k%2?312:108,row=v.k<2?175:58,y0=row+24+deep*m,x0=cx-v.L*m/2,E=(x,z)=>[x0+x*m,y0+z*m],z=Q.side[v.k],gl=z.at(0),gr=z.at(v.L),low=Math.max(0,...z.line.map(p=>p[1])),ground=x=>-z.at(x),mids=(a,b)=>z.line.map(p=>p[0]).filter(x=>x>a+.01&&x<b-.01),R=X.roof||'';
  // the ridge runs along the plan's width ('x') or its height ('y')
  const along=(X.ridge==='y')===(v.k%2===1),hi=Number(X.high||0),WF='#f3efe6',RF='#c9b7a6';
  const nearest=Math.max(...v.faces.map(f=>f.z));
  if(R==='gable'&&!along&&rise)poly([E(0,top),E(v.L/2,top+rise),E(v.L,top)],WF,0);
  for(const f of[...v.faces].sort((p,q)=>p.z-q.z)){let a=top,b=top;if(R==='mono'&&rise){if(v.k===hi)a=b=top+rise;else if((v.k+1)%4===hi){a+=rise*f.a/v.L;b+=rise*f.b/v.L}else if((v.k+3)%4===hi){a+=rise*(1-f.a/v.L);b+=rise*(1-f.b/v.L)}}
   poly([E(f.a,ground(f.a)),...mids(f.a,f.b).map(x=>E(x,ground(x))),E(f.b,ground(f.b)),E(f.b,b),E(f.a,a)],f.z<nearest-.06?'#e6e1d6':WF,1)}
  if(R==='gable'&&!along&&rise)line(E(.02,top),E(v.L-.02,top),2,WF);
  // roof
  const s=rise/(v.L/2||1),eave=(w)=>top-ov*w,T=.12,TK=.03;
  if(R==='flat')poly([E(-ov,top),E(v.L+ov,top),E(v.L+ov,top+.15),E(-ov,top+.15)],RF,1);
  if((R==='gable'||R==='hip')&&rise){const other=V.list[(v.k+1)%4].L,w=rise/(other/2);if(along){const i=R==='hip'?Math.min(other/2,v.L/2):-vg,e=R==='hip'?ov:vg,t=bd?TK:0;poly([E(-e,eave(w)),E(v.L+e,eave(w)),E(v.L-i,top+rise+t),E(i,top+rise+t)],RF,1);if(bd)for(const x of[-e,v.L+e-.03])poly([E(x,eave(w)+t-bd),E(x+.03,eave(w)+t-bd),E(x+.03,top+rise+t),E(x,top+rise+t)],'#ffffff',.6)}
   else if(R==='hip')poly([E(-ov,eave(s)),E(v.L+ov,eave(s)),E(v.L/2,top+rise)],RF,1);else{const hi=bd?TK:T,lo=bd?TK-bd:0;poly([E(-ov,eave(s)+lo),E(v.L/2,top+rise+lo),E(v.L+ov,eave(s)+lo),E(v.L+ov,eave(s)+hi),E(v.L/2,top+rise+hi),E(-ov,eave(s)+hi)],bd?'#ffffff':RF,1)}}
  if(R==='mono'&&rise){const o=V.list[(v.k+1)%4].L,w=rise/o,t=rise/v.L;if(v.k===hi)poly([E(-ov,top+rise),E(v.L+ov,top+rise),E(v.L+ov,top+rise+T),E(-ov,top+rise+T)],RF,1);else if((v.k+2)%4===hi)poly([E(-ov,eave(w)),E(v.L+ov,eave(w)),E(v.L+ov,top+rise),E(-ov,top+rise)],RF,1);else{const r=(v.k+1)%4===hi,A=r?top-ov*t:top+rise+ov*t,Z=r?top+rise+ov*t:top-ov*t;poly([E(-ov,A),E(v.L+ov,Z),E(v.L+ov,Z+T),E(-ov,A+T)],RF,1)}}
  if(z.gut!=null)poly([E(-ov,z.gut),E(v.L+ov,z.gut),E(v.L+ov,z.gut+.12),E(-ov,z.gut+.12)],'#9aa3ab',.7);
  if(R==='gable'&&along&&rise&&nn(X.eave?.b)!=null){const b=nn(X.eave.b),g=nn(X.eave.g)??b,t=eave(rise/(V.list[(v.k+1)%4].L/2))+TK;poly([E(-vg,b),E(v.L+vg,b),E(v.L+vg,t),E(-vg,t)],'#ffffff',.7);poly([E(-vg,g),E(v.L+vg,g),E(v.L+vg,Math.max(t,g+.08)),E(-vg,Math.max(t,g+.08))],'#d9dde1',.7)}
  for(const e of X.add?.[v.k]||[]){poly([E(e.x,e.z),E(e.x+e.w,e.z),E(e.x+e.w,e.z+e.h),E(e.x,e.z+e.h)],{vent:'#d8cfc0',patio:'#cdbfae',step:'#8b929a'}[e.k]||'#d8cfc0',.5);if(e.t)text(E(e.x+e.w*(e.at??.5),0)[0],E(0,e.z+e.h/2)[1],e.t,6,false,0,K)}
  // doors and windows
  for(const q of v.ops){const door=q.k==='Door',w=(q.b-q.a)*m,h=q.h*m;poly([E(q.a,q.s),E(q.b,q.s),E(q.b,q.s+q.h),E(q.a,q.s+q.h)],door?'#dfbf98':'#d4e6f1',1);const M=E((q.a+q.b)/2,q.s+q.h/2),sz=(q.rd.w?'':'~')+f2(q.b-q.a)+' x '+(q.rd.h?'':'~')+f2(q.h),tp='top '+((door||q.rd.s)&&q.rd.h?'':'~')+f2(q.top),two=door?tp:'sill '+(q.rd.s?'':'~')+f2(q.s)+', '+tp,z=6.5;text(M[0],E(0,q.s+q.h)[1]+2,q.code,6.5,true,0,GY);
   if(w>size(sz,z)+1&&h>6){text(M[0],M[1]+(two?1.4:0),sz,z,false,0,K);if(two)text(M[0],M[1]-1.6,two,Math.min(z,z*(w-1)/size(two,z)),false,0,K)}else if(h>size(sz,z)+1){text(M[0]-(two&&w>5.5?1.4:0),M[1],sz+(two&&w<=5.5&&h>size(sz+', '+two,z)+1?', '+two:''),z,false,90,K);if(two&&w>5.5)text(M[0]+1.6,M[1],two,z,false,90,K)}else{const y=E(0,q.s)[1];text(M[0],y-1.8,sz,5.5);if(two)text(M[0],y-4,two,5.5)}}
  // ground, floor level, and the top of the wall where no roof is given
  {const xs=[0,...mids(0,v.L),v.L],P=[E(-.5,-gl),...xs.map(x=>E(x,ground(x))),E(v.L+.5,-gr)];for(let i=1;i<P.length;i++)line(P[i-1],P[i],1.8)}if(low>.03){line(E(0,0),E(v.L,0),1.1,K,[1.2,2.4]);const T='slab 0.00',w=size(T,6.5)/m+.1,G=v.ops.filter(q=>q.s<.1).map(q=>[q.a,q.b]),x=[w/2+.08,v.L-w/2-.08].find(x=>!G.some(g=>g[0]<x+w/2&&g[1]>x-w/2))??w/2+.08;text(E(x,0)[0],E(x,0)[1]+1.7,T,6.5,false,0,K)}
  const yb=y0-low*m,ed=[0,v.L,...v.ops.flatMap(q=>[q.a,q.b]),...v.faces.flatMap(f=>[f.a,f.b])].sort((a,b)=>a-b).filter((x,i,t)=>!i||x-t[i-1]>.03);
  if(ed.length>2)for(let i=1;i<ed.length;i++){const q=v.ops.find(q=>Math.abs(q.a-ed[i-1])<.03&&Math.abs(q.b-ed[i])<.03);line([x0+ed[i]*m,yb-2],[x0+ed[i]*m,yb-6.5],.35,BL,[1.5,1.5]);dim([x0+ed[i-1]*m,yb-6],[x0+ed[i]*m,yb-6],(q?.rd.w?'':'~')+f2(ed[i]-ed[i-1]))}
  dim([x0,yb-12],[x0+v.L*m,yb-12],'~'+f2(v.L)+(z.check!=null?' (read '+f2(v.L+z.check)+')':''));const xr=x0+(v.L+ov)*m+6;for(const z of[0,top])line(E(v.L,z),[xr+1.5,y0+z*m],.35,BL,[1.5,1.5]);dim([xr,y0],[xr,y0+top*m],(typedTop&&!X.est?.includes('top')?'':'~')+f2(top));if(rise){dim([xr,y0+top*m],[xr,y0+(top+rise)*m],(X.est?.includes('rise')?'~':'')+f2(rise));line([x0+v.L*m/2,y0+(top+rise)*m],[xr+1.5,y0+(top+rise)*m],.35,BL,[1.5,1.5])}
  if(gr>.03)dim([xr,y0-gr*m],[xr,y0],'~'+f2(gr));if(gl>.03)dim([x0-6,y0-gl*m],[x0-6,y0],'~'+f2(gl));
  const nm=(X.n?.[v.k]||'').trim()||NAMES[v.k];text(cx,yb-18,nm.toUpperCase(),11,true,0,RD);text(cx,yb-22,WHERE[v.k]+(v.ops.some(q=>q.entry)?', with the entry door':''),7.5,false,0,GY)}
 pg.drawRectangle({x:10*mm,y:8*mm,width:400*mm,height:42*mm,borderColor:col(K),borderWidth:.8});const left=(x,y,t,z=8,b=false,k=K)=>pg.drawText(clean(t),{x:x*mm,y:y*mm,size:z,font:b?B:F,color:col(k)});
 left(14,43,('Outside elevations: '+title).toUpperCase(),12,true);left(14,37.5,'Scale 1:'+sc+' at A3. Print at 100% / actual size. Dimensions in metres. Made on the phone '+new Date().toLocaleString('en-GB',{day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'})+'.');
 left(14,32.5,'Made from the inside of the rooms and the wall thicknesses. Doors and windows are at their inside size: a reveal can make them larger outside. ~ = scanned or worked out, not read on site. Darker walls stand further back. top = above the inside floor.');
 const miss=[...(Q.all?[]:Q.known?['ground on some sides (taken from the other sides)']:['ground level (drawn at floor level)']),...(typedTop?[]:['height of the roof line (drawn at the ceiling)']),...(!X.roof?['roof']:X.roof!=='flat'&&!rise?['height of the roof']:[])];
 const bad=Q.side.filter(z=>z.check!=null&&Math.abs(z.check)>.05).map(z=>((X.n?.[z.v.k]||'').trim()||NAMES[z.v.k])+' read '+f2(z.L+z.check)+', drawn '+f2(z.L)),say=[...bad.map(t=>'Width differs: '+t+'.'),...Q.warn];if(say.length)left(14,23,say.join(' ').slice(0,190),8,true,RD);
 if(miss.length)left(14,27.5,'Not given: '+miss.join(', ')+'.',8,true,RD);if(X.roof&&rise&&!miss.length)left(14,27.5,'The roof is drawn over the outline of the whole building.');const lf=Scan.layout(c).left;if(X.note&&!lf?.length)left(14,18.5,String(X.note).slice(0,255),7.5);if(lf?.length)left(14,18.5,'Not joined, so not shown: '+lf.map(r=>r.name).join(', ')+'.',8,true,RD);
 left(14,12.5,'INDICATIVE ONLY. Not for construction or submission without a site survey.',8,true);for(let i=0;i<2;i++)pg.drawRectangle({x:(350+i*20)*mm,y:16*mm,width:20*mm,height:2*mm,color:i?L.rgb(1,1,1):L.rgb(0,0,0),borderColor:L.rgb(0,0,0),borderWidth:.6});for(let i=0;i<3;i++)text(350+i*20,20.5,String(+(i*20/m).toFixed(1)),7);text(394,17,'m',7);
 return new Blob([await doc.save()],{type:'application/pdf'})}
