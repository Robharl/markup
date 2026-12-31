/* Make room: a sheet (plan and four walls, PDF) and a 3D view of one room, worked out on the phone with no signal.
   The user marks each wall's corners and its windows and doors with quadltrls and types one or more sizes; the rest follows from the perspective of the photos.
   Wall names are as you walk in: WD = wall with the door you came through, WDO = opposite it, WL = left, WR = right.
   Room axes: u from WL (0) to WR (W), v from WD (0) to WDO (D), z up from the floor. All in metres. */
import * as Pts from './points.js';
let S=null,o=null,room=null,busy=0,view=null;
const CODES=['WD','WDO','WL','WR'],WHAT={WD:'wall with the door you came in by',WDO:'wall opposite the door',WL:'wall on your left',WR:'wall on your right'};
const SWING={'':'Which way does it open?',il:'Into this room, hinge on the left',ir:'Into this room, hinge on the right',ol:'Out of this room, hinge on the left',or:'Out of this room, hinge on the right',sl:'Slides to the left',sr:'Slides to the right'};
const num=t=>{const v=parseFloat(String(t??'').replace(',','.'));return v>0&&v<100?v:0},f2=v=>v.toFixed(2),el=(t,p={},...k)=>{const e=Object.assign(document.createElement(t),p);e.append(...k);return e};
const rooms=()=>S.cur().rooms||[];
export function init(shell){S=shell}

// ---------- working out the sizes ----------
const seen=new Map();
const sizeOf=u=>seen.get(u)||new Promise((ok,no)=>{const i=new Image();i.onload=()=>{const s={w:i.naturalWidth,h:i.naturalHeight};seen.set(u,s);ok(s)};i.onerror=()=>no(new Error('photo'));i.src=u});
const focal=p=>+(p.exif&&!p.exif.err&&p.exif.fl35)||+(/(\d+) mm equiv/.exec(p.lens||'')||[])[1]||0;
/* corners in the order top left, top right, bottom right, bottom left, however they were dragged */
const order=q=>{const s=[...q].sort((a,b)=>a[1]-b[1]),t=s.slice(0,2).sort((a,b)=>a[0]-b[0]),b=s.slice(2).sort((a,b)=>a[0]-b[0]);return[t[0],t[1],b[1],b[0]]};
/* width over height of a flat wall from its four corners in one photo, for a lens of known focal length */
function shape(q,im,f35){const f=f35/43.27*Math.hypot(im.w,im.h),P=order(q).map(a=>[(a[0]-.5)*im.w/f,(a[1]-.5)*im.h/f]),h=Pts.homog([[0,0],[1,0],[1,1],[0,1]],P);if(!h)return null;
 const a=[h[0],h[3],h[6]],b=[h[1],h[4],h[7]],n=v=>Math.hypot(...v);return{r:n(a)/n(b),skew:Math.abs(a.reduce((s,x,i)=>s+x*b[i],0)/(n(a)*n(b)))}}
export async function work(rm){
 const R={W:num(rm.w),D:num(rm.d),Z:num(rm.h),miss:[],warn:[],walls:{},by:{}},pts=Pts.list(),sh={};R.by={W:R.W?'read':'',D:R.D?'read':'',Z:R.Z?'read':''};
 for(const c of CODES){const w=rm.walls[c]||{},p=w.p&&pts.find(q=>q.id===w.p),k=R.walls[c]={c,p,th:num(w.t),ops:[]};if(!p||!p.local)continue;
  const wall=(p.quads||[]).find(z=>z.k==='Wall');if(!wall){R.miss.push(c+': mark the four corners of the wall on photo '+p.n+'.');continue}
  k.wall=wall;try{k.im=await sizeOf(p.local)}catch{R.miss.push(c+': photo '+p.n+' could not be opened.');continue}
  const f=focal(p);if(!f)R.blind=[...(R.blind||[]),p.n];if(f){const s=shape(wall.q,k.im,f);if(s&&isFinite(s.r)){sh[c]=s.r;if(s.skew>.07)R.warn.push(c+': the corners do not make a square wall. Check them on photo '+p.n+'.')}}}
 const mean=a=>a.length?a.reduce((x,y)=>x+y)/a.length:0,rW=mean(['WD','WDO'].filter(c=>sh[c]).map(c=>sh[c])),rD=mean(['WL','WR'].filter(c=>sh[c]).map(c=>sh[c]));
 if(!R.Z){R.Z=mean([R.W&&rW?R.W/rW:0,R.D&&rD?R.D/rD:0].filter(Boolean));if(R.Z)R.by.Z='photo'}
 if(!R.W&&R.Z&&rW){R.W=R.Z*rW;R.by.W='photo'}if(!R.D&&R.Z&&rD){R.D=R.Z*rD;R.by.D='photo'}
 if(!num(rm.w)&&!num(rm.d)&&!num(rm.h))R.miss.push('Type at least one size: the ceiling height or a wall width.');
 else if(R.blind&&!(R.W&&R.D&&R.Z))R.miss.push('Photo '+R.blind.join(', ')+' has no camera data, so it cannot give missing sizes. Open the point and choose Lens used, or type all three sizes.');
 else{if(!R.Z)R.miss.push('Ceiling height is missing.');if(!R.W)R.miss.push('Width of WD is missing.');if(!R.D)R.miss.push('Width of WL is missing.')}
 for(const[c,L,key]of[['WD',R.W,'W'],['WDO',R.W,'W'],['WL',R.D,'D'],['WR',R.D,'D']])if(sh[c]&&L&&R.Z){const g=R.Z*sh[c];if(Math.abs(g-L)>Math.max(.06,L*.025))R.warn.push(c+': the photo gives '+f2(g)+' wide, but '+f2(L)+' is '+(R.by[key]==='read'?'what you typed':'used')+'. Check the corners or the reading.')}
 if(R.W&&R.D&&R.Z)for(const c of CODES){const k=R.walls[c];k.L=c==='WL'||c==='WR'?R.D:R.W;if(!k.wall)continue;
  const H=Pts.homog(order(k.wall.q),[[0,R.Z],[k.L,R.Z],[k.L,0],[0,0]]);if(!H)continue;
  for(const z of k.p.quads){if(z===k.wall||z.k==='Wall')continue;const P=order(z.q).map(a=>Pts.app3(H,a[0],a[1]));if(!P.flat().every(isFinite))continue;
   let a=(P[0][0]+P[3][0])/2,b=(P[1][0]+P[2][0])/2,t=(P[0][1]+P[1][1])/2,s=(P[2][1]+P[3][1])/2;const n=z.t||z.k;
   if(z.k==='Door'&&s<.2)s=0;if(a<.03)a=0;if(b>k.L-.03)b=k.L;if(s<.04)s=0;t=Math.min(t,R.Z);
   if(b-a<.05||t-s<.05||a<-.15||b>k.L+.15){R.warn.push(c+': '+n+' lies outside the wall. Check its corners on photo '+k.p.n+'.');if(b-a<.05||t-s<.05)continue}
   a=Math.max(0,a);b=Math.min(k.L,b);s=Math.max(0,s);k.ops.push({k:z.k,n,z,a,b,s,h:t-s,o:z.o||''})}
  k.ops.sort((x,y)=>x.a-y.a)}
 R.ok=!!(R.W&&R.D&&R.Z)&&!R.miss.some(m=>/corners|opened/.test(m));return R}
const tag=(R,k)=>(R.by[k]==='read'?'':'~')+f2(R[k]);

// ---------- the sheet ----------
/* the room is drawn the same way round as on the plan, from the arrow of the photo of WDO, else of WD; else walking in is up the page */
const facing=R=>{const a=R.walls.WDO.p?.ang??(R.walls.WD.p?.ang!=null?R.walls.WD.p.ang+Math.PI:null);if(a==null)return[0,1];const q=Math.round(a/(Math.PI/2));return[[1,0],[0,-1],[-1,0],[0,1]][((q%4)+4)%4]};
export async function sheet(rm,R){
 const L=await S.pdfLib(),doc=await L.PDFDocument.create(),pg=doc.addPage([1190.55,841.89]),F=await doc.embedFont('Helvetica'),B=await doc.embedFont('Helvetica-Bold'),mm=72/25.4,col=h=>L.rgb(...[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255));
 doc.setTitle(clean(rm.name)+', plan and walls');const K='#000000',BL='#1c4fa0',GY='#666666',RD='#b3261e';
 const big=Math.max(R.W,R.D),sc=[50,75,100,150,200].find(s=>big*1000/s<=100&&(R.Z+1.35)*1000/s<=86)||250,m=1000/sc;
 const line=(a,b,w=.8,c=K,dash)=>pg.drawLine({start:{x:a[0]*mm,y:a[1]*mm},end:{x:b[0]*mm,y:b[1]*mm},thickness:w,color:col(c),...(dash?{dashArray:dash}:{})});
 const poly=(P,fill,w=.9,c=K)=>pg.drawSvgPath('M'+P.map(p=>(p[0]*mm).toFixed(3)+' '+(-p[1]*mm).toFixed(3)).join('L')+'Z',{x:0,y:0,borderColor:col(c),borderWidth:w,...(fill?{color:col(fill)}:{})});
 const text=(x,y,t,z=8,b=false,rot=0,c=K,bg=false)=>{t=clean(t);const f=b?B:F,w=f.widthOfTextAtSize(t,z),r=rot*Math.PI/180,C=Math.cos(r),s=Math.sin(r),at=(dx,dy)=>({x:x*mm+dx*C-dy*s,y:y*mm+dx*s+dy*C});if(bg)pg.drawRectangle({...at(-w/2-1.3,-z*.36-.8),width:w+2.6,height:z+.6,rotate:L.degrees(rot),color:L.rgb(1,1,1)});pg.drawText(t,{...at(-w/2,-z*.34),size:z,font:f,rotate:L.degrees(rot),color:col(c)})};
 const dim=(a,b,t,wit=[])=>{for(const[p,q]of wit)line(p,q,.35,BL,[1.5,1.5]);line(a,b,.5,BL);for(const p of[a,b])line([p[0]-.8,p[1]-.8],[p[0]+.8,p[1]+.8],.5,BL);const v=Math.abs(a[0]-b[0])<Math.abs(a[1]-b[1]);text((a[0]+b[0])/2,(a[1]+b[1])/2,t,8,false,v?90:0,BL,true)};
 const mark=x=>x.read?'':'~';
 // four walls, each seen from inside the room
 const elev=(c,cx,y0)=>{const w=R.walls[c],X0=cx-w.L*m/2,E=(x,z)=>[X0+x*m,y0+z*m],Z=R.Z,up=Z*m;poly([E(0,0),E(w.L,0),E(w.L,Z),E(0,Z)],'#f1f3f6',1.3);line([X0-4,y0],[X0+w.L*m+4,y0],1.6);
  const top=(n)=>y0+up+n,key=c==='WL'||c==='WR'?'D':'W';dim([X0,top(13)],[X0+w.L*m,top(13)],tag(R,key),[[[X0,top(.8)],[X0,top(14.2)]],[[X0+w.L*m,top(.8)],[X0+w.L*m,top(14.2)]]]);dim([X0+w.L*m+8.5,y0],[X0+w.L*m+8.5,y0+up],tag(R,'Z'),[[[X0+w.L*m+.8,y0+up],[X0+w.L*m+10,y0+up]]]);
  const ed=[0];let clash=false;for(const q of w.ops){if(q.a<ed.at(-1)-.01)clash=true;ed.push(q.a,q.b)}ed.push(w.L);if(w.ops.length&&!clash)for(let i=1;i<ed.length;i++)if(ed[i]-ed[i-1]>.03)dim([X0+ed[i-1]*m,top(6.5)],[X0+ed[i]*m,top(6.5)],'~'+f2(ed[i]-ed[i-1]),[[[X0+ed[i]*m,top(.8)],[X0+ed[i]*m,top(7.8)]]]);
  for(const q of w.ops){const a=q.a,b=q.b,s=q.s,t=q.s+q.h;
   if(q.k==='Door'){poly([E(a-.04,s),E(b+.04,s),E(b+.04,t+.04),E(a-.04,t+.04)],'#b98a5e',.6);poly([E(a,s),E(b,s),E(b,t),E(a,t)],'#e2c3a0',1);if('io'.includes(q.o[0]||'-')){const[h,k]=q.o[1]==='l'?[a,b]:[b,a];line(E(k,s),E(h,(s+t)/2),.5,GY,[2.5,2]);line(E(k,t),E(h,(s+t)/2),.5,GY,[2.5,2])}if(q.o[0]==='s'){const d=q.o==='sl'?-1:1,x=(a+b)/2;line(E(x-d*.2,s+q.h*.5),E(x+d*.2,s+q.h*.5),.9,GY);for(const e of[-.06,.06])line(E(x+d*.2,s+q.h*.5),E(x+d*.1,s+q.h*.5+e),.9,GY)}}
   else poly([E(a,s),E(b,s),E(b,t),E(a,t)],q.k==='Window'?'#dbe9f4':'#ececec',1);
   if(q.n!=='Door')text(...E((a+b)/2,(s+t)/2+.12),q.n,7,false,0,GY);
   const x=b+.2<w.L-.1?b+.2:Math.max(.1,a-.2),near=x>b?b:a;for(const[p,r]of[[0,s],[s,t],[t,Z]])if(r-p>.09)dim(E(x,p),E(x,r),'~'+f2(r-p),r<Z?[[E(near,r),E(x,r)]]:[])}
  text(cx,y0-6.5,c,13,true,0,RD);text(cx,y0-12,WHAT[c]+(w.p?', photo '+w.p.n:', no photo'),8);if(!w.ops.length)text(cx,y0+up*.5,w.p?'no windows or doors marked':'taken as a plain wall',7.5,false,0,GY)};
 elev('WD',208,196);elev('WDO',340,196);elev('WL',208,80);elev('WR',340,80);
 // plan
 const[fx,fy]=facing(R),rx=fy,ry=-fx,pw=(Math.abs(rx)*R.W+Math.abs(fx)*R.D)*m,ph=(Math.abs(ry)*R.W+Math.abs(fy)*R.D)*m,cx=84,cy=172,P=(u,v)=>[cx+((u-R.W/2)*rx+(v-R.D/2)*fx)*m,cy+((u-R.W/2)*ry+(v-R.D/2)*fy)*m];
 const T=c=>R.walls[c].th||.10,box=(a,b,c,d,fill,w)=>poly([P(a,b),P(c,b),P(c,d),P(a,d)],fill,w);
 box(-T('WL'),-T('WD'),R.W+T('WR'),R.D+T('WDO'),'#b9c4d4',1.2);box(0,0,R.W,R.D,'#ffffff',1);
 // a point s along wall c (from its left end as you face it) and t outwards
 const on={WDO:(s,t)=>[s,R.D+t],WD:(s,t)=>[R.W-s,-t],WL:(s,t)=>[-t,s],WR:(s,t)=>[R.W+t,R.D-s]};
 for(const c of CODES){const w=R.walls[c],N=(s,t)=>P(...on[c](s,t)),th=T(c);
  for(const q of w.ops){if(q.k==='Other'){poly([N(q.a,0),N(q.b,0),N(q.b,-.05),N(q.a,-.05)],'#ececec',.6);continue}poly([N(q.a,0),N(q.b,0),N(q.b,th),N(q.a,th)],'#ffffff',.8);
   if(q.k==='Window'){for(const e of[.42,.58])line(N(q.a,th*e),N(q.b,th*e),.6);continue}
   const wd=q.b-q.a;if(q.o[0]==='i'||q.o[0]==='o'){const d=q.o[0]==='i'?-1:1,t0=d>0?th:0,h=q.o[1]==='l'?q.a:q.b,e=q.o[1]==='l'?1:-1;line(N(h,t0),N(h,t0+d*wd),1.3);let p=null;for(let i=0;i<=24;i++){const g=Math.PI/2*i/24,n=N(h+e*wd*Math.sin(g),t0+d*wd*Math.cos(g));if(p)line(p,n,.5);p=n}}
   else if(q.o[0]==='s'){poly([N(q.a,-.03),N(q.b,-.03),N(q.b,-.07),N(q.a,-.07)],'#ffffff',.8);const d=q.o==='sl'?-1:1;line(N(d<0?q.a:q.b,-.05),N((d<0?q.a:q.b)+d*wd,-.05),.5,GY,[2,2])}else line(N(q.a,th/2),N(q.b,th/2),1.2)}
  const q=N(w.L*.5+(w.L>1.6&&c!=='WD'?.35:0),-.24);text(q[0],q[1],c,11,true,Math.abs(on[c](1,0)[0]-on[c](0,0)[0])*Math.abs(ry)+Math.abs(on[c](1,0)[1]-on[c](0,0)[1])*Math.abs(fy)>.5?90:0,RD)}
 const X0=cx-pw/2,X1=cx+pw/2,Y0=cy-ph/2,Y1=cy+ph/2,side=(x,y)=>Math.max(...CODES.map(c=>{const a=P(...on[c](0,0)),b=P(...on[c](0,1)),here=(b[0]-a[0])*x+(b[1]-a[1])*y>.5*m;return here?T(c)*m+Math.max(0,...R.walls[c].ops.filter(q=>q.k==='Door'&&q.o[0]==='o').map(q=>(q.b-q.a)*m)):0})),ut=side(0,1),ul=side(-1,0),ub=side(0,-1),hz=Math.abs(rx)?'W':'D',vt=hz==='W'?'D':'W';
 dim([X0,Y1+ut+9],[X1,Y1+ut+9],tag(R,hz),[[[X0,Y1+ut+1],[X0,Y1+ut+10.5]],[[X1,Y1+ut+1],[X1,Y1+ut+10.5]]]);dim([X0-ul-9,Y0],[X0-ul-9,Y1],tag(R,vt),[[[X0-ul-1,Y0],[X0-ul-10.5,Y0]],[[X0-ul-1,Y1],[X0-ul-10.5,Y1]]]);
 text(cx,cy+3,rm.name.toUpperCase(),11,true);text(cx,cy-2,(R.by.W==='read'&&R.by.D==='read'?'':'~')+(R.W*R.D).toFixed(1)+' sq m, ceiling '+tag(R,'Z'),8);text(cx,Y0-ub-9,'PLAN',13,true,0,RD);
 const hasDir=R.walls.WDO.p?.ang!=null||R.walls.WD.p?.ang!=null;text(cx,Y0-ub-14,hasDir?'same way round as the main plan':'WD at the bottom, as you walk in',8,false,0,GY);
 // title
 poly([[10,8],[410,8],[410,50],[10,50]],null,.8);const left=(x,y,t,z=9,b=false)=>pg.drawText(clean(t),{x:x*mm,y:y*mm,size:z,font:b?B:F});
 left(14,42,(rm.name+', plan and walls: '+S.project()).slice(0,95).toUpperCase(),14,true);const typed=[['WD and WDO','W'],['WL and WR','D'],['ceiling','Z']].filter(a=>R.by[a[1]]==='read').map(a=>a[0]+' '+f2(R[a[1]])),th=CODES.filter(c=>R.walls[c].th).map(c=>c+' '+f2(R.walls[c].th));
 left(14,36.5,'Scale 1:'+sc+' at A3. Print at 100% / actual size. Dimensions in metres. Made on the phone '+new Date().toLocaleString('en-GB',{day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'})+'. Walls are seen from inside the room.');
 left(14,31.3,'Read on site: '+(typed.join(', ')||'nothing')+'. ~ = scaled from the photos, so check any size that matters. The room is drawn as a rectangle.');
 left(14,26.1,'Wall thickness: '+(th.length?th.join(', ')+'; the others are':'not given,')+' drawn 0.10. Wall names are as you walk in: WD door, WDO opposite, WL left, WR right.');
 if(R.warn.length)left(14,20.9,('CHECK: '+R.warn.join(' ')).slice(0,190));left(14,15.7,'INDICATIVE ONLY. Not for construction or submission without a site survey.',9,true);
 for(let i=0;i<2;i++)poly([[350+i*m,12],[350+(i+1)*m,12],[350+(i+1)*m,14.5],[350+i*m,14.5]],i?'#ffffff':K,.6);for(let i=0;i<3;i++)text(350+i*m,17,String(i),8);text(350+2*m+4,13,'m',8);
 return new Blob([await doc.save()],{type:'application/pdf'})}
const clean=t=>String(t).replace(/[^\x20-\x7e\xa0-\xff]/g,' ');
export const fileName=rm=>(clean(rm.name).replace(/[\\/:*?"<>|.\[\]]/g,' ').replace(/\s+/g,' ').trim()||'Room')+' plan and walls.pdf';
/* the sheets of all finished rooms, for a saved copy of the project */
export async function files(){const out=[];for(const rm of rooms())try{const R=await work(rm);if(R.ok)out.push({name:fileName(rm),blob:await sheet(rm,R)})}catch{}return out}

// ---------- 3D ----------
async function model(host,rm,R,info){
 const T=await import('../three-room.min.js'),sc=new T.Scene();sc.background=new T.Color('#e8ebe4');const gl=new T.WebGLRenderer({antialias:true});gl.setPixelRatio(Math.min(devicePixelRatio||1,2));gl.shadowMap.enabled=true;gl.shadowMap.type=T.PCFShadowMap;const cv=gl.domElement;cv.id='rm3';cv.style.cssText='position:absolute;inset:0;width:100%;height:100%;touch-action:none';host.append(cv);
 const cam=new T.PerspectiveCamera(42,1,.05,100),ctl=new T.OrbitControls(cam,cv);ctl.enableDamping=true;ctl.dampingFactor=.12;const sky=new T.HemisphereLight('#ffffff','#b9b09c',2.2),sun=new T.DirectionalLight('#fff3df',2);sun.position.set(5,10,6);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.bias=-.0008;sun.shadow.normalBias=.02;const q=Math.max(R.W,R.D);Object.assign(sun.shadow.camera,{left:-q,right:q,top:q,bottom:-q,near:1,far:30});sc.add(sky,sun);
 const mat=(c,x={})=>new T.MeshLambertMaterial({color:c,...x}),M={wall:mat('#ece7dc'),floor:mat('#c9bba7'),door:mat('#b5722f'),frame:mat('#fdfdfb'),glass:mat('#9fc4d6',{transparent:true,opacity:.35,depthWrite:false}),other:mat('#c9ced4')},ink=new T.LineBasicMaterial({color:'#4a463f'}),picks=[],walls=[];
 const at=(u,v,z)=>new T.Vector3(u-R.W/2,z,R.D/2-v),put=(g,a,b,m,t,edge)=>{const p=at(...a),s=at(...b),w=[Math.abs(p.x-s.x),Math.abs(p.y-s.y),Math.abs(p.z-s.z)];if(Math.min(...w)<1e-4)return;const x=new T.Mesh(new T.BoxGeometry(...w),m);x.position.copy(p.add(s).multiplyScalar(.5));x.castShadow=!m.transparent;x.receiveShadow=true;x.userData.t=t;picks.push(x);g.add(x);if(edge){const e=new T.LineSegments(new T.EdgesGeometry(x.geometry),ink);e.position.copy(x.position);g.add(e)}return x};
 put(sc,[0,0,-.05],[R.W,R.D,0],M.floor,rm.name+': '+tag(R,'W')+' x '+tag(R,'D')+', '+(R.W*R.D).toFixed(1)+' sq m, ceiling '+tag(R,'Z'),true);
 const on={WDO:(s,t)=>[s,R.D+t],WD:(s,t)=>[R.W-s,-t],WL:(s,t)=>[-t,s],WR:(s,t)=>[R.W+t,R.D-s]},out={WDO:[0,-1],WD:[0,1],WL:[-1,0],WR:[1,0]};
 for(const c of CODES){const w=R.walls[c],g=new T.Group(),th=w.th||.10,N=(s,t,z)=>[...on[c](s,t),z],tx=c+', '+WHAT[c]+': '+f2(w.L)+' wide',B=(a,b,z1,z2,m,t,t1=0,t2=th,edge)=>put(g,N(a,t1,z1),N(b,t2,z2),m,t,edge);g.userData.n=out[c];g.userData.d=out[c][0]?R.W/2:R.D/2;walls.push(g);sc.add(g);
  const cut=w.ops.filter(o=>o.k!=='Other'),xs=[...new Set([0,w.L,...cut.flatMap(o=>[o.a,o.b])])].sort((a,b)=>a-b);if(c==='WD'||c==='WDO'){B(-(R.walls[c==='WD'?'WR':'WL'].th||.1),0,0,R.Z,M.wall,tx);B(w.L,w.L+(R.walls[c==='WD'?'WL':'WR'].th||.1),0,R.Z,M.wall,tx)}
  for(let i=1;i<xs.length;i++){const a=xs[i-1],b=xs[i],here=cut.filter(o=>o.a<(a+b)/2&&o.b>(a+b)/2).sort((p,r)=>p.s-r.s);let z=0;for(const h of here){if(h.s>z)B(a,b,z,h.s,M.wall,tx);z=Math.max(z,h.s+h.h)}if(z<R.Z)B(a,b,z,R.Z,M.wall,tx)}
  for(const h of w.ops){const t=h.n+(h.n===h.k?'':' ('+h.k.toLowerCase()+')')+' in '+c+': ~'+f2(h.b-h.a)+' wide x ~'+f2(h.h)+' high, ~'+f2(h.a)+' from the left'+(h.s?', sill ~'+f2(h.s):''),a=h.a,b=h.b,s=h.s,e=h.s+h.h,f=.045;
   if(h.k==='Other'){B(a,b,s,e,M.other,t,-.05,0,true);continue}
   if(h.k==='Window'){const p=th*.4,r=th*.7;B(a,b,s,e,M.glass,t,th*.52,th*.58);for(const[x,y,z1,z2]of[[a,a+f,s,e],[b-f,b,s,e],[a,b,s,s+f],[a,b,e-f,e]])B(x,y,z1,z2,M.frame,t,p,r);continue}
   for(const[x,y,z1,z2]of[[a,a+.035,s,e],[b-.035,b,s,e],[a,b,e-.035,e]])B(x,y,z1,z2,M.door,t,-.01,th+.01);
   if(h.o[0]==='s'){const d=(h.o==='sl'?-1:1)*(b-a)*.8;B(a+d,b+d,s,e,M.frame,t,-.07,-.03,true);continue}
   const lf=new T.Group(),wd=b-a-.07,x=new T.Mesh(new T.BoxGeometry(wd,h.h-.04,.04),M.door),inn=h.o[0]!=='o',left=h.o[1]!=='r',hp=at(...N(left?a+.035:b-.035,inn?0:th,0)),far=at(...N(left?b:a,inn?0:th,0)).sub(hp).normalize(),nrm=at(...N(a,inn?-1:1,0)).sub(at(...N(a,0,0))).normalize(),k=h.o?80*Math.PI/180:0,dir=far.multiplyScalar(Math.cos(k)).add(nrm.multiplyScalar(Math.sin(k)));
   x.position.set(wd/2,s+(h.h-.04)/2,0);x.castShadow=true;x.userData.t=t;picks.push(x);const ee=new T.LineSegments(new T.EdgesGeometry(x.geometry),ink);ee.position.copy(x.position);lf.add(x,ee);lf.position.copy(hp);lf.rotation.y=Math.atan2(-dir.z,dir.x);g.add(lf)}
  const l=[];for(const[p,r]of[[N(0,0,R.Z),N(w.L,0,R.Z)],[N(0,0,0),N(0,0,R.Z)],[N(0,0,0),N(w.L,0,0)]])l.push(at(...p),at(...r));g.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(l),ink));
  const lb=el('span',{textContent:c});lb.style.cssText='position:absolute;left:0;top:0;font:bold 15px Arial;color:#b3261e;background:#ffffffcc;padding:1px 6px;border-radius:4px;pointer-events:none';host.append(lb);g.userData.lb=lb;g.userData.at=at(...N(w.L/2,-.02,R.Z*.86))}
 const ceil=new T.Mesh(new T.PlaneGeometry(R.W,R.D),new T.MeshBasicMaterial({color:'#f1eee6',side:T.DoubleSide}));ceil.rotation.x=Math.PI/2;ceil.position.y=R.Z;ceil.visible=false;sc.add(ceil);
 let inside=false,full=false,dirty=true,live=true;const mid=new T.Vector3(0,R.Z*.42,0),rad=Math.hypot(R.W,R.D,R.Z)/2+.15;
 const go=n=>{inside=n==='in';ceil.visible=inside;cam.fov=inside?(cam.aspect<1?78:62):42;cam.updateProjectionMatrix();Object.assign(ctl,{minDistance:inside?.1:1,maxDistance:inside?.1:30,enablePan:!inside,rotateSpeed:inside?-.45:.8,minPolarAngle:inside?.4:0,maxPolarAngle:inside?2.7:1.555});sky.intensity=inside?3:2.2;sun.intensity=inside?.9:2;
  if(inside){const p=at(R.W-Math.min(.45,R.W*.25),Math.min(.45,R.D*.25),Math.min(1.6,R.Z*.75));cam.position.copy(p);ctl.target.copy(at(R.W*.25,R.D,R.Z*.45).sub(p).setLength(.1).add(p))}else{const v=cam.fov*Math.PI/360,h=Math.atan(Math.tan(v)*cam.aspect),d=rad/Math.sin(Math.min(v,h)),e=n==='top'?89.5*Math.PI/180:.68,a=n==='top'?0:.55;ctl.target.copy(mid);cam.position.set(Math.sin(a)*Math.cos(e)*d,Math.sin(e)*d,Math.cos(a)*Math.cos(e)*d).add(mid)}ctl.update();dirty=true};
 const fit=()=>{const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;gl.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();dirty=true},ro=new ResizeObserver(fit);fit();go('over');ro.observe(host);ctl.addEventListener('change',()=>dirty=true);
 const p=new T.Vector3(),frame=()=>{if(!live)return;requestAnimationFrame(frame);ctl.update();if(!dirty)return;dirty=false;const w=host.clientWidth,h=host.clientHeight;for(const g of walls){const[x,y]=g.userData.n,k=cam.position.x*x+cam.position.z*y;g.visible=inside||full||k<g.userData.d;p.copy(g.userData.at).project(cam);const s=g.visible&&p.z<1&&(inside||!full||k<g.userData.d);g.userData.lb.style.visibility=s?'visible':'hidden';g.userData.lb.style.transform=`translate(${(p.x+1)/2*w}px,${(1-p.y)/2*h}px) translate(-50%,-50%)`}gl.render(sc,cam)};frame();
 let dn=null;const ray=new T.Raycaster();cv.addEventListener('pointerdown',e=>dn=dn?{t:0}:{x:e.clientX,y:e.clientY,t:Date.now()});cv.addEventListener('pointercancel',()=>dn=null);cv.addEventListener('pointerup',e=>{const d=dn;dn=null;if(!d||Date.now()-d.t>450||Math.hypot(e.clientX-d.x,e.clientY-d.y)>8)return;const r=cv.getBoundingClientRect();ray.setFromCamera(new T.Vector2((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2),cam);const h=ray.intersectObjects(picks,false).find(q=>{for(let k=q.object;k;k=k.parent)if(!k.visible)return false;return true});info(h?h.object.userData.t:'')});
 return{go,full:v=>{full=v;dirty=true},end(){live=false;ro.disconnect();ctl.dispose();sc.traverse(x=>x.geometry?.dispose());gl.dispose();gl.forceContextLoss?.();host.replaceChildren()}}}

// ---------- screens ----------
const CSS=`#rm{position:fixed;inset:0;z-index:30;background:#fff;color:#222;display:none;flex-direction:column;font:16px/1.35 Arial,sans-serif}#rm.show{display:flex}#rm .hd{display:flex;gap:8px;align-items:center;padding:calc(8px + env(safe-area-inset-top)) 10px 8px;background:#1c2430;color:#fff}#rm .hd b{flex:1;min-width:0;font-size:18px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#rm .bd{flex:1;min-height:0;overflow:auto;padding:12px 12px calc(20px + env(safe-area-inset-bottom));-webkit-overflow-scrolling:touch}#rm input,#rm select{font:16px Arial;height:44px;padding:0 8px;border:1px solid #888;border-radius:8px;background:#fff;color:#222;width:100%;min-width:0;margin:0;-webkit-user-select:text;user-select:text}#rm label{display:block;font-size:14px;color:#444}#rm .g3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:10px 0;align-items:end}
#rm .w{border-top:1px solid #ccc;padding:12px 0}#rm .w h4{margin:0 0 6px;font-size:16px}#rm .w h4 i{font-style:normal;font-weight:400;color:#555;font-size:14px}#rm .ln{display:flex;gap:8px;align-items:center;margin-top:8px}#rm .ln>*{flex:1;min-width:0}#rm .ln .n{flex:0 0 92px}#rm .op{margin-top:8px;font-size:15px}#rm .op select{margin-top:4px}
#rm .bad{color:#a02010}#rm .ck{background:#fff2dc;border-radius:8px;padding:8px 10px;margin:8px 0;font-size:15px}#rm .ck p{margin:3px 0}#rm .go{background:#1f8a4c}#rm .red{background:#c00000}#rm .wide{width:100%;margin-top:10px}#rm .tabs{display:flex;gap:6px;padding:8px 8px calc(8px + env(safe-area-inset-bottom));background:#f2f2f2;border-top:1px solid #bbb;overflow-x:auto}#rm .tabs button{flex:1 0 auto;padding:0 12px;font-size:15px}#rm .tabs .on{background:#c00000}#rm .vw{flex:1;min-height:0;position:relative;overflow:hidden;background:#8b929c;touch-action:none}#rm .ti{position:absolute;left:10px;right:10px;bottom:10px;background:#fffffff2;border-radius:8px;padding:8px 10px;font-size:15px}#rm .ti:empty{display:none}`;
function shell(title,back,...body){view?.end();view=null;if(!o){document.head.append(el('style',{textContent:CSS}));o=el('div',{id:'rm'});document.body.append(o)}const y=o.querySelector('.bd')?.scrollTop||0;o.replaceChildren(el('div',{className:'hd'},el('button',{textContent:'Back',id:'rmback',onclick:back}),el('b',{textContent:title})),...body);o.classList.add('show');return y}
const save=()=>S.save();
export function open(){room=null;const L=rooms(),bd=el('div',{className:'bd'});
 if(!L.length)bd.append(el('p',{textContent:'Make a sheet and a 3D view of a room here on the phone, without signal.'}),el('p',{textContent:'You need a photo of each wall that has a window or a door, and at least one measured size.'}));
 for(const r of L)bd.append(el('button',{className:'wide',textContent:r.name,onclick:()=>form(r)}));
 bd.append(el('button',{className:'wide red',textContent:'+ New room',id:'rmnew',onclick:()=>{const c=S.cur(),r={id:'r'+Date.now().toString(36),name:'Room '+(L.length+1),w:'',d:'',h:'',walls:{}};guess(r);(c.rooms??=[]).push(r);save();form(r)}}));shell('Rooms',close,bd)}
const close=()=>{view?.end();view=null;o?.classList.remove('show');room=null;S.closed?.()};
/* the photos of a new room: the newest points not used in another room whose note begins with a wall's name */
function guess(r){const used=new Set(rooms().flatMap(x=>Object.values(x.walls).map(w=>w.p))),re={WDO:/^\W*(WDO|WOD|WO)\b|\b(WDO|WOD)\b/i,WL:/^\W*W(L|LD)\b|\bWL\b/i,WR:/^\W*W(R|RD)\b|\bWR\b/i,WD:/^\W*W(D|CD)\b|\bWD\b/i},take=new Set;for(const c of['WDO','WL','WR','WD']){const p=Pts.list().filter(p=>p.local&&!used.has(p.id)&&!take.has(p.id)&&re[c].test(p.text||'')).pop();if(p)take.add(p.id);r.walls[c]={p:p?.id||'',t:''}}
 const n=new Map(Pts.list().map(p=>[p.id,p.n])),top=Math.max(0,...[...take].map(k=>n.get(k)));for(const w of Object.values(r.walls))if(w.p&&top-n.get(w.p)>4)w.p='';   // an older photo with the same wall name belongs to another room
}
async function form(r){room=r;const me=++busy,bd=el('div',{className:'bd'}),keep=o?.querySelector('.bd')&&o.dataset.r===r.id?o.querySelector('.bd').scrollTop:0;
 const box=(key,ph,obj=r,cls='')=>{const i=el('input',{type:'text',inputMode:'decimal',value:obj[key]||'',placeholder:ph,className:cls});i.oninput=()=>{obj[key]=i.value.trim().replace(',','.');sync(r);save();later()};return i};
 const nm=el('input',{type:'text',value:r.name,id:'rmname'});nm.oninput=()=>{r.name=nm.value;save()};
 const ck=el('div',{className:'ck'});let tm;const later=()=>{clearTimeout(tm);tm=setTimeout(show,350)};
 const cards=CODES.map(c=>{const w=r.walls[c]??={p:'',t:''},s=el('select',{ariaLabel:'Photo of '+c});s.append(new Option('No photo: plain wall',''),...Pts.list().filter(p=>p.local).map(p=>new Option(p.n+': '+(p.text||'no note').split('\n')[0].slice(0,40),p.id)));s.value=w.p||'';if(s.selectedIndex<0)s.value=w.p='';
  const b=el('button',{textContent:'Mark corners',onclick:()=>{o.classList.remove('show');Pts.corners(w.p,()=>{sync(r);form(r)})}}),ops=el('div');b.dataset.c=c;s.onchange=()=>{w.p=s.value;b.hidden=!w.p;sync(r);save();show()};b.hidden=!w.p;
  return{c,ops,e:el('div',{className:'w'},el('h4',{},c,' ',el('i',{textContent:WHAT[c]})),s,el('div',{className:'ln'},b,Object.assign(box('t','Thickness',w,'n'),{ariaLabel:'Thickness of '+c})),ops)}});
 const mk=el('button',{className:'wide go',textContent:'Make room',id:'rmmake',onclick:()=>result(r)});
 let arm=0;const del=el('button',{className:'wide',textContent:'Delete this room',onclick:()=>{if(!arm){del.textContent='Sure? Tap again. The photos stay.';arm=setTimeout(()=>{arm=0;del.textContent='Delete this room'},3000);return}clearTimeout(arm);S.cur().rooms=rooms().filter(x=>x!==r);save();open()}});
 bd.append(el('label',{},'Room name',nm),el('div',{className:'g3'},el('label',{},'Width of WD',box('w','from photo')),el('label',{},'Width of WL',box('d','from photo')),el('label',{},'Ceiling height',box('h','from photo'))),el('p',{textContent:'In metres. Leave a size empty to get it from the photos. One measured size is enough, two or three are better.',style:'font-size:14px;color:#555;margin:0'}),...cards.map(k=>k.e),ck,mk,del);
 shell(r.name,open,bd);o.dataset.r=r.id;bd.scrollTop=keep;
 async function show(){const R=await work(r);if(me!==busy||room!==r)return;ck.replaceChildren(...[...R.miss,...R.warn].map(t=>el('p',{className:'bad',textContent:t})),...(R.W&&R.D&&R.Z?[el('p',{textContent:'Room '+tag(R,'W')+' x '+tag(R,'D')+', ceiling '+tag(R,'Z')+(['W','D','Z'].some(k=>R.by[k]==='photo')?'. ~ comes from the photos.':'.')})]:[]));mk.disabled=!R.ok;mk.style.opacity=R.ok?1:.45;
  for(const k of cards){const w=R.walls[k.c];k.ops.replaceChildren(...w.ops.map(h=>{const d=el('div',{className:'op',textContent:h.n+': ~'+f2(h.b-h.a)+' wide x ~'+f2(h.h)+' high, ~'+f2(h.a)+' from the left'+(h.s?', sill ~'+f2(h.s):'')});if(h.k==='Door'){const s=el('select',{ariaLabel:'How this door opens'});s.append(...Object.entries(SWING).map(([v,t])=>new Option(t,v)));s.value=h.o;s.onchange=()=>{h.z.o=s.value;Pts.keepNow()};d.append(s)}return d}));if(w.wall&&!w.ops.length)k.ops.append(el('div',{className:'op',textContent:'Wall marked. For a window or door: Mark corners, then Quadltrl.'}))}}
 show()}
/* the sizes typed for the room also go to the wall shapes, so the photo editor shows the same numbers */
function sync(r){let n=0;for(const c of CODES){const p=Pts.list().find(p=>p.id===r.walls[c]?.p),z=p?.quads?.find(z=>z.k==='Wall');if(!z)continue;const w=num(c==='WL'||c==='WR'?r.d:r.w)?String(c==='WL'||c==='WR'?r.d:r.w):'',h=num(r.h)?String(r.h):'';if(w&&z.w!==w){z.w=w;n++}if(h&&z.h!==h){z.h=h;n++}}if(n)Pts.keepNow()}
async function result(r){const me=++busy,vw=el('div',{className:'vw'}),ti=el('div',{className:'ti',textContent:'Making the room...'}),tabs=el('div',{className:'tabs'});shell(r.name,()=>form(r),vw,tabs);vw.append(ti);
 let R,pdf,img;try{R=await work(r);pdf=await sheet(r,R);img=URL.createObjectURL(await S.image(pdf))}catch(e){ti.textContent='Could not make the room: '+(e?.message||e);return}if(me!==busy)return URL.revokeObjectURL(img);
 const f=new File([pdf],fileName(r),{type:'application/pdf'});let full=false;
 const draw=async t=>{view?.end();view=null;vw.replaceChildren();if(t==='pdf'){view=pan(vw,img);tabs.replaceChildren(b('Sheet','on',()=>draw('pdf')),b('3D','',()=>draw('3d')),b('Send PDF','',async()=>{try{await S.share(f)}catch(e){if(e.name!=='AbortError')alertIn('Could not send: '+e.message)}}))}
  else{const i=el('div',{className:'ti'}),h=el('div',{style:'position:absolute;inset:0'});vw.append(h,i);let q;const T=(on)=>tabs.replaceChildren(b('Sheet','',()=>draw('pdf')),b('Turn','over'===on?'on':'',()=>{q.go('over');T('over')}),b('From above',on==='top'?'on':'',()=>{q.go('top');T('top')}),b('Inside',on==='in'?'on':'',()=>{q.go('in');T('in')}),b(full?'Hide near walls':'All walls','',()=>{full=!full;q.full(full);T(on)}));
   try{q=await model(h,r,R,t=>i.textContent=t)}catch(e){i.textContent='3D could not start: '+(e?.message||e);T('');return}if(me!==busy)return q.end();q.full(full);view=q;T('over')}};
 const b=(t,c,fn)=>el('button',{textContent:t,className:c,onclick:fn}),alertIn=t=>vw.append(el('div',{className:'ti',textContent:t}));vw.dataset.img=img;await draw('pdf')}
/* the sheet on screen: pinch, drag, double tap or wheel */
function pan(h,u){const im=el('img',{draggable:false});im.id='rmsheet';im.style.cssText='position:absolute;max-width:none;pointer-events:none;-webkit-touch-callout:none';h.append(im);let s=0,f=0,x=0,y=0,last=null,tap=null;const P=new Map(),box=()=>h.getBoundingClientRect(),at=e=>{const r=box();return{x:e.clientX-r.left,y:e.clientY-r.top}},pair=()=>{const[a,b]=[...P.values()];return{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)||1}};
 const put=()=>{const r=box(),w=im.naturalWidth*s,q=im.naturalHeight*s,k=(v,a,b)=>b<=a?(a-b)/2:Math.min(0,Math.max(a-b,v));x=k(x,r.width,w);y=k(y,r.height,q);Object.assign(im.style,{width:w+'px',height:q+'px',left:x+'px',top:y+'px'})},fit=()=>{const r=box();if(!im.naturalWidth||!r.width)return;s=f=Math.min(r.width/im.naturalWidth,r.height/im.naturalHeight);put()},zoom=(X,Y,k)=>{const n=Math.min(Math.max(s*k,f),f*14);k=n/s;x=X-(X-x)*k;y=Y-(Y-y)*k;s=n;put()};
 im.onload=fit;im.src=u;h.onpointerdown=e=>{if(e.button||e.target.closest('button'))return;try{h.setPointerCapture(e.pointerId)}catch{}if(P.size>1)P.clear();P.set(e.pointerId,at(e));tap=P.size===1?{...at(e),t:Date.now()}:null};
 h.onpointermove=e=>{if(!P.has(e.pointerId))return;const q=at(e),two=P.size===2,a=two&&pair(),b0=P.get(e.pointerId);P.set(e.pointerId,q);if(two){const b=pair();x+=b.x-a.x;y+=b.y-a.y;zoom(b.x,b.y,b.d/a.d)}else{x+=q.x-b0.x;y+=q.y-b0.y;put()}if(tap&&Math.hypot(q.x-tap.x,q.y-tap.y)>10)tap=null};
 h.onpointerup=h.onpointercancel=e=>{P.delete(e.pointerId);const t=tap,l=last;tap=last=null;if(!t||e.type!=='pointerup'||Date.now()-t.t>350)return;if(l&&Date.now()-l.t<400&&Math.hypot(l.x-t.x,l.y-t.y)<40)s>f*1.05?fit():zoom(t.x,t.y,4);else last={...t,t:Date.now()}};const wh=e=>{e.preventDefault();const q=at(e);zoom(q.x,q.y,Math.exp(-e.deltaY*.0015))};h.addEventListener('wheel',wh,{passive:false});const ro=new ResizeObserver(fit);ro.observe(h);
 return{end(){ro.disconnect();h.removeEventListener('wheel',wh);h.onpointerdown=h.onpointermove=h.onpointerup=h.onpointercancel=null;im.remove()}}}
