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
  const ops=[];for(const f of F)for(const q of f.w.a.sh.ops){if(q.i!==f.i)continue;const m=(q.a+q.b)/2,part=bk.get(f.w.r.id)[f.i].find(p=>m>=p.a&&m<=p.b);if(!part||part.inner)continue;const e=f.w.a.sh.E[f.i],X=v=>dot(Scan.world(f.w.a,[e.O[0]+e.d[0]*v,e.O[1]+e.d[1]*v]),u),s=[X(q.a),X(q.b)].sort((x,y)=>x-y),t=near((s[0]+s[1])/2);if(!t||t.z-f.z>.06)continue;ops.push({k:q.k,a:s[0]-u0,b:s[1]-u0,s:q.s,h:q.h,rd:q.read,room:f.w.r.name,entry:f.w.r===root&&q.id===(en?.id??en)})}
  // two rooms can both hold the same opening
  ops.sort((p,q)=>p.a-q.a);return{k,L:u1-u0,faces:faces.map(f=>({a:f.a-u0,b:f.b-u0,z:f.z})),ops:ops.filter((q,i)=>!ops.slice(0,i).some(p=>p.k===q.k&&Math.abs(p.a-q.a)<.1&&Math.abs(p.b-q.b)<.1))}})}}
const clean=t=>String(t).replace(/[\u2013\u2014]/g,'-').replace(/[\u2018\u2019]/g,"'").replace(/[^\x20-\x7e\xa0-\xff]/g,'');
export async function sheet(c,title,PDFLib){const V=views(c);if(!V)throw Error('No joined rooms yet.');const X=c.ext||{},top=nn(X.top)||V.Z,typedTop=!!nn(X.top),ov=nn(X.ov)||0,rise=X.roof&&X.roof!=='flat'?nn(X.rise)||0:0,gv=CORNER.map(k=>nn(X.g?.[k])),known=gv.filter(v=>v!=null),g=gv.map(v=>v??(known.length?known.reduce((a,b)=>a+b)/known.length:0)),deep=Math.max(0,...g);
 const L=PDFLib,doc=await L.PDFDocument.create(),F=await doc.embedFont('Helvetica'),B=await doc.embedFont('Helvetica-Bold'),mm=72/25.4,pg=doc.addPage([420*mm,297*mm]),col=h=>L.rgb(...[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255)),K='#000000',BL='#1c4fa0',GY='#666666',RD='#b3261e';doc.setTitle(clean(title)+', outside elevations');
 const wide=Math.max(...V.list.map(v=>v.L))+2*ov,high=top+rise+deep+(X.roof==='flat'?.15:0),sc=[50,75,100,125,150,200,250,500].find(s=>wide*1000/s<=168&&high*1000/s<=82)||1000,m=1000/sc;
 const line=(a,b,w=.8,k=K,dash)=>pg.drawLine({start:{x:a[0]*mm,y:a[1]*mm},end:{x:b[0]*mm,y:b[1]*mm},thickness:w,color:col(k),...(dash?{dashArray:dash}:{})});
 const poly=(P,fill,w=.9,k=K)=>pg.drawSvgPath('M'+P.map(p=>(p[0]*mm).toFixed(3)+' '+(-p[1]*mm).toFixed(3)).join('L')+'Z',{x:0,y:0,...(w?{borderColor:col(k),borderWidth:w}:{}),...(fill?{color:col(fill)}:{})});
 const size=(t,z,b)=>(b?B:F).widthOfTextAtSize(clean(t),z)/mm,text=(x,y,t,z=8,b=false,r=0,k=K,bg=false)=>{t=clean(t);const w=size(t,z,b)*mm,R=r*Math.PI/180,C=Math.cos(R),s=Math.sin(R),at=(dx,dy)=>({x:x*mm+dx*C-dy*s,y:y*mm+dx*s+dy*C});if(bg)pg.drawRectangle({...at(-w/2-1.3,-z*.36-.8),width:w+2.6,height:z+.6,rotate:L.degrees(r),color:L.rgb(1,1,1)});pg.drawText(t,{...at(-w/2,-z*.34),size:z,font:b?B:F,rotate:L.degrees(r),color:col(k)})};
 const dim=(a,b,t)=>{line(a,b,.5,BL);for(const p of[a,b])line([p[0]-.8,p[1]-.8],[p[0]+.8,p[1]+.8],.5,BL);const v=Math.abs(a[0]-b[0])<Math.abs(a[1]-b[1]),len=Math.hypot(a[0]-b[0],a[1]-b[1]),tight=len<size(t,8)+2;text((a[0]+b[0])/2+(tight&&v?-3.4:0),(a[1]+b[1])/2+(tight&&!v?2.8:0),t,tight?7:8,false,v&&!tight?90:0,BL,!tight)};
 for(const v of V.list){const cx=v.k%2?312:108,row=v.k<2?175:58,y0=row+24+deep*m,x0=cx-v.L*m/2,E=(x,z)=>[x0+x*m,y0+z*m],gl=g[v.k],gr=g[(v.k+1)%4],ground=x=>-(gl+(gr-gl)*Math.max(0,Math.min(1,x/v.L))),R=X.roof||'';
  // the ridge runs along the plan's width ('x') or its height ('y')
  const along=(X.ridge==='y')===(v.k%2===1),hi=Number(X.high||0),WF='#f3efe6',RF='#c9b7a6';
  const nearest=Math.max(...v.faces.map(f=>f.z));
  if(R==='gable'&&!along&&rise)poly([E(0,top),E(v.L/2,top+rise),E(v.L,top)],WF,0);
  for(const f of[...v.faces].sort((p,q)=>p.z-q.z)){let a=top,b=top;if(R==='mono'&&rise){if(v.k===hi)a=b=top+rise;else if((v.k+1)%4===hi){a+=rise*f.a/v.L;b+=rise*f.b/v.L}else if((v.k+3)%4===hi){a+=rise*(1-f.a/v.L);b+=rise*(1-f.b/v.L)}}
   poly([E(f.a,ground(f.a)),E(f.b,ground(f.b)),E(f.b,b),E(f.a,a)],f.z<nearest-.06?'#e6e1d6':WF,1)}
  // roof
  const s=rise/(v.L/2||1),eave=(w)=>top-ov*w,T=.12;
  if(R==='flat')poly([E(-ov,top),E(v.L+ov,top),E(v.L+ov,top+.15),E(-ov,top+.15)],RF,1);
  if((R==='gable'||R==='hip')&&rise){const other=V.list[(v.k+1)%4].L,w=rise/(other/2);if(along){const i=R==='hip'?Math.min(other/2,v.L/2):-ov;poly([E(-ov,eave(w)),E(v.L+ov,eave(w)),E(v.L-i,top+rise+(R==='hip'?0:0)),E(i,top+rise)],RF,1)}
   else if(R==='hip')poly([E(-ov,eave(s)),E(v.L+ov,eave(s)),E(v.L/2,top+rise)],RF,1);else poly([E(-ov,eave(s)),E(v.L/2,top+rise),E(v.L+ov,eave(s)),E(v.L+ov,eave(s)+T),E(v.L/2,top+rise+T),E(-ov,eave(s)+T)],RF,1)}
  if(R==='mono'&&rise){const o=V.list[(v.k+1)%4].L,w=rise/o,t=rise/v.L;if(v.k===hi)poly([E(-ov,top+rise),E(v.L+ov,top+rise),E(v.L+ov,top+rise+T),E(-ov,top+rise+T)],RF,1);else if((v.k+2)%4===hi)poly([E(-ov,eave(w)),E(v.L+ov,eave(w)),E(v.L+ov,top+rise),E(-ov,top+rise)],RF,1);else{const r=(v.k+1)%4===hi,A=r?top-ov*t:top+rise+ov*t,Z=r?top+rise+ov*t:top-ov*t;poly([E(-ov,A),E(v.L+ov,Z),E(v.L+ov,Z+T),E(-ov,A+T)],RF,1)}}
  // doors and windows
  for(const q of v.ops){const door=q.k==='Door',w=(q.b-q.a)*m,h=q.h*m;poly([E(q.a,q.s),E(q.b,q.s),E(q.b,q.s+q.h),E(q.a,q.s+q.h)],door?'#dfbf98':'#d4e6f1',1);const M=E((q.a+q.b)/2,q.s+q.h/2),sz=(q.rd.w?'':'~')+f2(q.b-q.a)+' x '+(q.rd.h?'':'~')+f2(q.h),two=door?'':'sill '+(q.rd.s?'':'~')+f2(q.s),z=6.5;
   if(w>size(sz,z)+1&&h>6){text(M[0],M[1]+(two?1.4:0),sz,z,false,0,K);if(two)text(M[0],M[1]-1.6,two,z,false,0,K)}else if(h>size(sz,z)+1){text(M[0]-(two&&w>5.5?1.4:0),M[1],sz+(two&&w<=5.5&&h>size(sz+', '+two,z)+1?', '+two:''),z,false,90,K);if(two&&w>5.5)text(M[0]+1.6,M[1],two,z,false,90,K)}else{const y=E(0,q.s)[1];text(M[0],y-1.8,sz,5.5);if(two)text(M[0],y-4,two,5.5)}}
  // ground, floor level, and the top of the wall where no roof is given
  line(E(-.5,-gl),E(v.L+.5,-gr),1.8);if(known.length&&(gl>.03||gr>.03))line(E(-.3,0),E(v.L+.3,0),.5,GY,[4,2]);
  const yb=y0-Math.max(gl,gr,0)*m,ed=[0,v.L,...v.ops.flatMap(q=>[q.a,q.b]),...v.faces.flatMap(f=>[f.a,f.b])].sort((a,b)=>a-b).filter((x,i,t)=>!i||x-t[i-1]>.03);
  if(ed.length>2)for(let i=1;i<ed.length;i++){const q=v.ops.find(q=>Math.abs(q.a-ed[i-1])<.03&&Math.abs(q.b-ed[i])<.03);line([x0+ed[i]*m,yb-2],[x0+ed[i]*m,yb-6.5],.35,BL,[1.5,1.5]);dim([x0+ed[i-1]*m,yb-6],[x0+ed[i]*m,yb-6],(q?.rd.w?'':'~')+f2(ed[i]-ed[i-1]))}
  dim([x0,yb-12],[x0+v.L*m,yb-12],'~'+f2(v.L));const xr=x0+(v.L+ov)*m+6;for(const z of[0,top])line(E(v.L,z),[xr+1.5,y0+z*m],.35,BL,[1.5,1.5]);dim([xr,y0],[xr,y0+top*m],(typedTop||V.readH?'':'~')+f2(top));if(rise){dim([xr,y0+top*m],[xr,y0+(top+rise)*m],f2(rise));line([x0+v.L*m/2,y0+(top+rise)*m],[xr+1.5,y0+(top+rise)*m],.35,BL,[1.5,1.5])}
  if(gr>.03)dim([xr,y0-gr*m],[xr,y0],(gv[(v.k+1)%4]==null?'~':'')+f2(gr));if(gl>.03)dim([x0-6,y0-gl*m],[x0-6,y0],(gv[v.k]==null?'~':'')+f2(gl));
  const nm=(X.n?.[v.k]||'').trim()||NAMES[v.k];text(cx,yb-18,nm.toUpperCase(),11,true,0,RD);text(cx,yb-22,WHERE[v.k]+(v.ops.some(q=>q.entry)?', with the entry door':''),7.5,false,0,GY)}
 pg.drawRectangle({x:10*mm,y:8*mm,width:400*mm,height:42*mm,borderColor:col(K),borderWidth:.8});const left=(x,y,t,z=8,b=false,k=K)=>pg.drawText(clean(t),{x:x*mm,y:y*mm,size:z,font:b?B:F,color:col(k)});
 left(14,43,('Outside elevations: '+title).toUpperCase(),12,true);left(14,37.5,'Scale 1:'+sc+' at A3. Print at 100% / actual size. Dimensions in metres. Made on the phone '+new Date().toLocaleString('en-GB',{day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'})+'.');
 left(14,32.5,'Made from the inside of the rooms and the wall thicknesses. Doors and windows are at their inside size: a reveal can make them larger outside. ~ = scanned or worked out, not read on site. Darker walls stand further back.');
 const miss=[...(known.length===4?[]:known.length?['ground level at '+(4-known.length)+' corner'+(known.length<3?'s':'')]:['ground level (drawn at floor level)']),...(typedTop?[]:['height of the roof line (drawn at the ceiling)']),...(!X.roof?['roof']:X.roof!=='flat'&&!rise?['height of the roof']:[])];
 if(miss.length)left(14,27.5,'Not given: '+miss.join(', ')+'.',8,true,RD);if(X.roof&&rise)left(14,miss.length?23:27.5,'The roof is drawn over the outline of the whole building.');const lf=Scan.layout(c).left;if(lf?.length)left(14,18.5,'Not joined, so not shown: '+lf.map(r=>r.name).join(', ')+'.',8,true,RD);
 left(14,12.5,'INDICATIVE ONLY. Not for construction or submission without a site survey.',8,true);for(let i=0;i<2;i++)pg.drawRectangle({x:(350+i*20)*mm,y:16*mm,width:20*mm,height:2*mm,color:i?L.rgb(1,1,1):L.rgb(0,0,0),borderColor:L.rgb(0,0,0),borderWidth:.6});for(let i=0;i<3;i++)text(350+i*20,20.5,String(+(i*20/m).toFixed(1)),7);text(394,17,'m',7);
 return new Blob([await doc.save()],{type:'application/pdf'})}
