import * as T from 'three';
import {ARCHIPELAGO,RED_VINE_GATE,groundHeight,siteOf} from '../islands/world.ts';
import {
  MAPLE_FUSE_ARRIVAL as ARRIVE,
  MAPLE_BURN_TICKS as TOTAL,
  MAPLE_VINE_BURN_TICKS as VINE_BURN,
  MAPLE_WICK,
  mapleVineBurnProgress,
  mapleWickAt,
} from '../game/maple-fuse.ts';
import {Paper,ribbon,type Vec} from './paperGeometry.ts';

const ID='red-maple', sat=(v:number)=>Math.max(0,Math.min(1,v));
const smooth=(v:number)=>{const u=sat(v);return u*u*(3-2*u);};

/** Smooth C1 opacity curve over normalized vine burn progress p in [0, 1]:
 * strictly decreasing across (0, 1), solid during early scorch, zero derivative at p=0 and p=1. */
export function mapleVineOpacity(p:number):number{
 const u=sat(p);
 return u<=0?1:u>=1?0:1-(.12*smooth(u)+.88*smooth((u-.18)/.82));
}

/** One continuous cord on the existing walk, rather than a straight line over water.
 * Both ends are in the real registered bowl and bound vine, not proxy trigger volumes. */
function cordPath(){
 const isle=ARCHIPELAGO[ID],pot=siteOf(ID,'puzzle')!,gate=RED_VINE_GATE;
 const route=(id:string)=>isle.routes.find(r=>r.id===id)!.points;
 const anchors=[{...mapleWickAt(pot),h:MAPLE_WICK.y},{x:pot.x+.42,z:pot.z+.11,h:.071},
  ...route('bridge--maze').slice(1).map(q=>({...q,h:.075})),...route('maze--pavilion').slice(1).map(q=>({...q,h:.075})),
  {x:gate.outside.x,z:gate.outside.z,h:.075},
  {x:gate.center.x-gate.forward.x*.28,z:gate.center.z-gate.forward.z*.28,h:.12},
  {x:gate.center.x-gate.forward.x*.055,z:gate.center.z-gate.forward.z*.055,h:.76}];
 const pts:Vec[]=[];
 for(let k=1;k<anchors.length;k++){
   const a=anchors[k-1],b=anchors[k],n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.20));
   for(let i=k===1?0:1;i<=n;i++){const f=i/n,x=a.x+(b.x-a.x)*f,z=a.z+(b.z-a.z)*f;
     pts.push([x,groundHeight(ID,{x,z})+a.h+(b.h-a.h)*f,z]);}
 }
 return pts;
}
const pts=cordPath(),cum=[0];
for(let i=1;i<pts.length;i++){
 const a=pts[i-1],b=pts[i];cum.push(cum[i-1]+Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]));
}
const length=cum.at(-1)!;
const segment=(d:number)=>{let lo=0,hi=cum.length-1;while(lo+1<hi){const mid=(lo+hi)>>1;if(cum[mid]<=d)lo=mid;else hi=mid;}return lo;};
/** Read the exact same metres, segment interpolation, and fixed age as the drawn tongue. */
export function mapleFusePoint<T extends {x:number;y:number;z:number}>(age:number,out:T):T{
 const dist=length*sat(age/ARRIVE),i=segment(dist),a=pts[i],b=pts[i+1],f=(dist-cum[i])/(cum[i+1]-cum[i]);
 out.x=a[0]+(b[0]-a[0])*f;out.y=a[1]+(b[1]-a[1])*f;out.z=a[2]+(b[2]-a[2])*f;
 return out;
}
function paperFlame(){
 const p=new Paper();
 const tongue=(x:number,z:number,w:number,h:number,lean:number,palette:string[])=>{
   const base:Vec=[x,0,z],tip:Vec=[x+lean,h,z+.025],r:Vec[]=[];
   for(let k=0;k<5;k++){const a=k*2*Math.PI/5+.27;r.push([x+w*Math.cos(a),h*.27,z+w*Math.sin(a)]);}
   for(let k=0;k<5;k++){const j=(k+1)%5;p.tri(base,r[j],r[k],palette[k%palette.length]);p.tri(r[k],r[j],tip,palette[k%palette.length]);}
 };
 tongue(-.026,-.025,.14,.52,.076,['#e9592a','#ff8631','#f7792c']);
 tongue(.074,.036,.085,.36,.055,['#ffad48','#ffbc52']);
 tongue(-.006,.072,.063,.255,-.023,['#fff0a1','#ffdc70']);
 return p.geom();
}
export function mapleBurnPaper(material:T.Material,emission:T.Material){
 const root=new T.Group(),base=new Paper(),heat=new Paper();
 root.name='maple.single-brazier.paper-fuse';
 for(let i=1;i<pts.length;i++){
   const a=pts[i-1],b=pts[i],up=(v:Vec,y:number):Vec=>[v[0],v[1]+y,v[2]];
   ribbon(base,[a,b],.078,i%4?'#a66d4c':'#c6946d');
   ribbon(heat,[up(a,.009),up(b,.009)],.113,'#ed762e');
   ribbon(heat,[up(a,.012),up(b,.012)],.044,'#ffce63');
 }
 const cord=new T.Mesh(base.geom(),material),trail=new T.Mesh(heat.geom(),emission);
 cord.name='maple.paper-fuse';trail.name='maple.live-fuse.ember-trail';
 const geo=paperFlame(),flame=new T.Mesh(geo,emission),tip=new T.Mesh(geo,emission);
 flame.name='maple.brazier.standing-flame';tip.name='maple.fuse.travelling-tongue';flame.position.set(...pts[0]);
 root.add(cord,trail,flame,tip);
 function pose(age:number,tick:number,calm:boolean){
   flame.visible=age>=0;
   if(flame.visible){
     const breath=calm?0:Math.sin(tick*.14);
     flame.scale.set(1-.038*breath,1+.082*breath,1);flame.rotation.z=.052*breath;
   }
   const run=age>=0&&age<=ARRIVE;
   trail.visible=tip.visible=run;
   if(!run)return;
   const dist=length*(age/ARRIVE),i=segment(dist);
   mapleFusePoint(age,tip.position);
   tip.scale.set(.88,.68,.88);tip.rotation.z=calm?0:.09*Math.sin(age*.64);
   // All segment ribbons contain exactly 12 vertices. Show only paper already reached.
   const last=segment(Math.max(0,dist-2.15));
   trail.geometry.setDrawRange(last*12,(i-last)*12);
 }
 return {root,pose,cord,tip,flame,trail,length,dispose(){cord.geometry.dispose();trail.geometry.dispose();geo.dispose();}};
}

/** Clear a complete body-wide corridor on the original latch tick. This is
 * clearance for the visual material, not a second navigation collider. */
export const MAPLE_VINE_CLEAR_HALF_WIDTH=.46; // .32m player radius + .14m visual clearance
const AXIS_CLEAR_AGE=TOTAL-1; // Give the original latch a fully clear preceding sample.

/** The same authored triangles form the clearing: the knot chars through,
 * while the remaining anchored strips curl clear to their own shoulder.
 * Both remnants then continue to burn on the one real 60 Hz age. */
export function bindVineAsh(g:T.BufferGeometry,from:number){
 const pos=g.getAttribute('position') as T.BufferAttribute,col=g.getAttribute('color') as T.BufferAttribute;
 const xyz=pos.array as Float32Array,rgb=col.array as Float32Array,begin=from*3;
 const home=xyz.slice(begin),ink=rgb.slice(begin);
 const coal=new T.Color('#4d2c25').toArray(),ashGrey=new T.Color('#6e605b').toArray(),edge=new T.Color('#fa8d39').toArray();
 const chips=Array.from({length:home.length/9},(_,k)=>{
   const i=k*9,x=(home[i]+home[i+3]+home[i+6])/3,y=(home[i+1]+home[i+4]+home[i+7])/3,z=(home[i+2]+home[i+5]+home[i+8])/3;
   const side=x<0?-1:1,rand=(k*37%67)/67,dist=Math.hypot(x,y-.76),core=Math.max(0,dist-.09);
   return {x,y,z,side,edgeX:Math.min(side*home[i],side*home[i+3],side*home[i+6]),
     knot:Math.abs(x)<.31,lag:Math.min(.45,core*.42+Math.min(1,dist/.12)*rand*.035),
     drift:(x+.30*Math.sin(k*2.91))*.32,up:.24+.25*rand};
 });
 let last=-1,lastCalm=false;
 return (age:number,calm:boolean)=>{
   const t=sat((age-ARRIVE)/VINE_BURN),part=smooth((age-ARRIVE)/(AXIS_CLEAR_AGE-ARRIVE));
   if(t===last&&calm===lastCalm)return;
   last=t;lastCalm=calm;
   if(t===0){
     xyz.set(home,begin);rgb.set(ink,begin);
   }else{
     const drift=calm?.4:1;
     for(let k=0;k<chips.length;k++){
       const c=chips[k],f=sat((t-c.lag)/(1-c.lag));
       const fragment=c.knot?smooth(sat(part/(1+.28*c.lag))):0;
       // Central knot becomes tiny flakes sooner, converging to zero no
       // matter the individual's original lag. The same side strips stay.
       const q=f*f*(3-2*f),scale=(1-q)*(c.knot?1-Math.max(fragment,part*part*part):1);
       const curl=c.drift*q*drift,closest=c.side*(c.x+curl)+(c.edgeX-c.side*c.x)*scale;
       // Tiny degenerate knot triangles are not moved onto an intact strip.
       const shoulder=c.knot?0:c.side*Math.max(0,MAPLE_VINE_CLEAR_HALF_WIDTH+.008-closest)*part;
       const burn=c.knot?Math.max(f,part*.95):f;
       const glow=Math.sin(Math.PI*sat(burn/.42))*(1-sat((burn-.32)/.16));
       const char=sat((burn-.12)/.45),ashTone=sat((burn-.58)/.42)*.55;
       for(let h=0;h<3;h++){
         const i=k*9+h*3,at=i+begin;
         xyz[at]=c.x+(home[i]-c.x)*scale+curl+shoulder;
         xyz[at+1]=c.y+(home[i+1]-c.y)*scale+(c.up*q-.08*q*q)*drift;
         xyz[at+2]=c.z+(home[i+2]-c.z)*scale+.18*q*drift;
         for(let d=0;d<3;d++){
           const charred=ink[i+d]+(coal[d]-ink[i+d])*char;
           const dusted=charred+(ashGrey[d]-charred)*ashTone;
           rgb[at+d]=dusted+(edge[d]-dusted)*glow;
         }
       }
     }
   }
   pos.needsUpdate=col.needsUpdate=true;
   g.computeBoundingSphere();
 };
}

function triangleAreaSum(xyz:ArrayLike<number>,begin=0,end=xyz.length):number{
 let sum=0;
 for(let i=begin;i+8<end;i+=9){
   const abx=xyz[i+3]-xyz[i],aby=xyz[i+4]-xyz[i+1],abz=xyz[i+5]-xyz[i+2];
   const acx=xyz[i+6]-xyz[i],acy=xyz[i+7]-xyz[i+1],acz=xyz[i+8]-xyz[i+2];
   const nx=aby*acz-abz*acy,ny=abz*acx-abx*acz,nz=abx*acy-aby*acx;
   sum+=.5*Math.hypot(nx,ny,nz);
 }
 return sum;
}

export interface MapleVineBurnSnapshot{
 readonly age:number;
 readonly progress:number;
 readonly vineVisible:boolean;
 readonly vineOpacity:number;
 readonly remainingArea:number;
 readonly activeAshParticles:number;
 readonly meanAshY:number;
 readonly brazierFlameVisible:boolean;
 readonly fuseTipVisible:boolean;
}

/** Complete 3D threshold assembly for the Suspended Red-Leaf Pavilion paper vine gate:
 * - Static weathered shoulder forks + smoothly curling charred root stubs (`supportMesh`)
 * - Dry-red paper vine curtain (`vineMesh`) with own transparent-capable material (`opacity -> 0`)
 *   and per-triangle charring/curling (`scale -> 0`) over `MAPLE_VINE_BURN_TICKS` (1.0s)
 * - Rising paper-ash & glowing ember micro-particles (`ashMesh`) peaking mid-burn and fading to 0
 * - Connected 22m paper fuse & permanent standing brazier flame (`fuse`) */
export function createMapleVineThreshold(material:T.Material,emission:T.Material){
 const gate=RED_VINE_GATE,w=gate.halfWidth,h0=groundHeight(ID,gate.center);
 const at=(x:number,y:number,z:number):Vec=>{
   const wx=gate.center.x+gate.side.x*x+gate.forward.x*z,wz=gate.center.z+gate.side.z*x+gate.forward.z*z;
   return [x,y+groundHeight(ID,{x:wx,z:wz})-h0,z];
 };
 const addLeaf=(b:Paper,s:number,y:number,z:number,dx:number,dy:number,v:number,colA:string,colB:string)=>{
   const n=at(s,y,z),t=at(s+dx,y+dy,z+.025),mx=s+dx*.43,my=y+dy*.45;
   const l=at(mx-v*dy,my+v*dx,z+.017),r=at(mx+v*dy,my-v*dx,z+.053),vein=at(mx,my,z-.015);
   b.tri(n,l,vein,colA);b.tri(l,t,vein,colA);b.tri(n,vein,r,colB);b.tri(vein,t,r,colB);
 };
 const addStrip=(b:Paper,path:Vec[],thickness:number,[pale,dark]:[string,string])=>{
   for(let i=0;i+1<path.length;i++){
     const a=path[i],c=path[i+1],dx=c[0]-a[0],dy=c[1]-a[1],l=Math.hypot(dx,dy)||1;
     const vx=dy*thickness/l,vy=-dx*thickness/l,edge=(q:Vec,k:number)=>at(q[0]+k*vx,q[1]+k*vy,q[2]),ridge=(q:Vec)=>at(q[0],q[1],q[2]-.032);
     b.quad(edge(a,+1),edge(c,+1),ridge(c),ridge(a),i%3?pale:'#c0a079');
     b.quad(edge(a,-1),ridge(a),ridge(c),edge(c,-1),dark);
   }
 };

 // 1. Support & curled shoulder stubs mesh (never blocks the doorway)
 const supportPaper=new Paper();
 for(const sg of [-1,1]){
   const x=sg*w,path:Vec[]=[];
   for(let k=0;k<=10;k++){
     const a=k/10*5.8,r=.205*(1-k/15);
     path.push([x+sg*(.05+Math.sin(a)*r),.10+.054*k-Math.cos(a)*r*.49,.034*k]);
   }
   addStrip(supportPaper,path,.073,['#b47d60','#684c44']);
   addLeaf(supportPaper,x+sg*.036,.34,.20,sg*.17,.22,.42,'#d79a70','#925343');
 }
 const openEnd=supportPaper.p.length/3;
 for(const sg of [-1,1]){
   const x=sg*w;
   addStrip(supportPaper,[[x+sg*.11,.007,-.31],[x+sg*.02,.13,-.13],[x,.42,.013],[x-sg*.035,.68,.04],[x+sg*.08,.88,.062]],.083,['#8b654b','#584640']);
   addStrip(supportPaper,[[x,.43,.021],[x+sg*.17,.55,.062],[x+sg*.21,.67,.10]],.049,['#a98362','#645247']);
   addLeaf(supportPaper,x,.31,.048,sg*.18,.12,.48,'#b18b66','#855c48');
 }
 const supportGeom=supportPaper.geom();
 const supportTotal=supportPaper.p.length/3;
 const supportPos=supportGeom.getAttribute('position') as T.BufferAttribute;
 const supportXYZ=supportPos.array as Float32Array;
 const stubHome=supportXYZ.slice(0,openEnd*3);

 // 2. Burning dry-red maple paper vine curtain across the doorway
 const vinePaper=new Paper();
 for(const sg of [-1,1]){
   const x=sg*w;
   addStrip(vinePaper,[[x,.40,.018],[sg*.69,.57,-.02],[sg*.43,.63,-.045],[sg*.21,.87,-.102],[-sg*.10,.97,-.071],[-sg*.40,.84,-.026],[-sg*.60,.90,.03]],.078,['#c99d76','#7e5244']);
   addStrip(vinePaper,[[x,.73,.038],[sg*.68,.86,.021],[sg*.42,.81,.047],[sg*.19,.67,.061],[-sg*.10,.70,.098],[-sg*.37,.58,.116],[-sg*.62,.59,.068]],.065,['#c28a65','#795344']);
   addLeaf(vinePaper,sg*.67,.57,-.04,sg*.18,.34,.47,'#e1bc83','#ab7858');
   addLeaf(vinePaper,sg*.45,.65,-.08,-sg*.23,-.29,.53,'#d9ae7e','#a97756');
   addLeaf(vinePaper,sg*.28,.82,-.104,sg*.13,.34,.51,'#e3b685','#a96d54');
   addLeaf(vinePaper,sg*.13,.91,-.085,-sg*.29,.23,.53,'#dcc28d','#a57452');
   addLeaf(vinePaper,-sg*.29,.78,.044,sg*.20,-.28,.47,'#cd9874','#915f4a');
   addLeaf(vinePaper,sg*.74,.80,.063,-sg*.15,.21,.40,'#d4af79','#8e6950');
 }
 const vineGeom=vinePaper.geom();
 const vineXYZ=(vineGeom.getAttribute('position') as T.BufferAttribute).array as Float32Array;
 const initialVineArea=Math.max(1e-6,triangleAreaSum(vineXYZ));
 const applyVineAsh=bindVineAsh(vineGeom,0);
 const vineMat=material.clone();

 // 3. Rising paper-ash & ember micro-particles (18 origami flakes)
 const ASH_COUNT=18;
 const ashPaper=new Paper();
 const ashSeeds=Array.from({length:ASH_COUNT},(_,m)=>{
   const r1=((m*29+7)%53)/53,r2=((m*41+13)%61)/61,r3=((m*19+3)%47)/47;
   const x=(r1*2-1)*.66,y=.52+r2*.42,z=(r3-.5)*.14;
   const start=.02+.44*(m/(ASH_COUNT-1)),end=.56+.44*(m/(ASH_COUNT-1));
   const size=.032+.022*r2;
   ashPaper.tri([x,y,z],[x+size,y+size*.55,z+.014],[x-size*.65,y+size*.95,z-.012],'#ff9638');
   return {
     x,y,z,start,end,size,
     rise:.38+.28*r3,
     sway:(.07+.08*r1)*(m%2?1:-1),
     phase:r2*Math.PI*2,
     base:([ [0,0,0],[size,size*.55,.014],[-size*.65,size*.95,-.012] ] as const),
   };
 });
 const ashGeom=ashPaper.geom();
 const ashPos=ashGeom.getAttribute('position') as T.BufferAttribute;
 const ashCol=ashGeom.getAttribute('color') as T.BufferAttribute;
 const ashXYZ=ashPos.array as Float32Array;
 const ashRGB=ashCol.array as Float32Array;
 const emberRGB=new T.Color('#ff9638').toArray(),charFlakeRGB=new T.Color('#695a55').toArray();
 const ashMat=new T.MeshBasicMaterial({
   vertexColors:true,
   side:T.DoubleSide,
   transparent:true,
   opacity:0,
   depthWrite:false,
 });

 const supportMesh=new T.Mesh(supportGeom,material);
 supportMesh.name='maple-vines-folded-or-bound';
 supportMesh.receiveShadow=true;

 const vineMesh=new T.Mesh(vineGeom,vineMat);
 vineMesh.name='maple.vine.burning-curtain';
 vineMesh.receiveShadow=true;

 const ashMesh=new T.Mesh(ashGeom,ashMat);
 ashMesh.name='maple.vine.rising-ash';
 ashMesh.visible=false;

 const gateGroup=new T.Group();
 gateGroup.name='maple.vine.threshold-gate';
 gateGroup.position.set(gate.center.x,h0,gate.center.z);
 gateGroup.rotation.set(0,Math.atan2(gate.forward.x,gate.forward.z),0);
 gateGroup.add(supportMesh,vineMesh,ashMesh);

 const fuse=mapleBurnPaper(material,emission);
 const root=new T.Group();
 root.name='maple.vine.threshold-root';
 root.add(gateGroup,fuse.root);

 let currentAge=-2,activeAsh=0,meanAshY=0,lastStub=-1;

 function poseStubs(p:number){
   if(p<=0){
     if(supportGeom.drawRange.start!==openEnd||supportGeom.drawRange.count!==supportTotal-openEnd){
       supportGeom.setDrawRange(openEnd,supportTotal-openEnd);
     }
     return;
   }
   if(supportGeom.drawRange.start!==0||supportGeom.drawRange.count!==supportTotal){
     supportGeom.setDrawRange(0,supportTotal);
   }
   const stubScale=smooth((p-.22)/.78);
   if(stubScale===lastStub)return;
   lastStub=stubScale;
   const half=openEnd*3/2;
   for(let i=0;i<openEnd*3;i+=3){
     const sg=i<half?-1:1,ax=sg*w,ay=.26,az=.04;
     supportXYZ[i]=ax+(stubHome[i]-ax)*stubScale;
     supportXYZ[i+1]=ay+(stubHome[i+1]-ay)*stubScale;
     supportXYZ[i+2]=az+(stubHome[i+2]-az)*stubScale;
   }
   supportPos.needsUpdate=true;
 }

 function poseAshParticles(p:number,calm:boolean){
   if(p<=0||p>=1){
     activeAsh=0;meanAshY=0;
     ashMat.opacity=0;
     ashMesh.visible=false;
     return;
   }
   const motion=calm?.35:1;
   let count=0,sumY=0;
   for(let m=0;m<ASH_COUNT;m++){
     const s=ashSeeds[m],u=sat((p-s.start)/(s.end-s.start));
     const env=16*u*u*(1-u)*(1-u);
     const cx=s.x+s.sway*Math.sin(u*Math.PI*2+s.phase)*u*motion;
     const cy=s.y+s.rise*u*(calm?.6:1);
     const cz=s.z+.11*u*motion;
     if(env>.05){count++;sumY+=cy;}
     const cool=smooth((u-.22)/.62);
     const cr=emberRGB[0]+(charFlakeRGB[0]-emberRGB[0])*cool;
     const cg=emberRGB[1]+(charFlakeRGB[1]-emberRGB[1])*cool;
     const cb=emberRGB[2]+(charFlakeRGB[2]-emberRGB[2])*cool;
     for(let v=0;v<3;v++){
       const idx=(m*3+v)*3,off=s.base[v];
       ashXYZ[idx]=cx+off[0]*env;
       ashXYZ[idx+1]=cy+off[1]*env;
       ashXYZ[idx+2]=cz+off[2]*env;
       ashRGB[idx]=cr;ashRGB[idx+1]=cg;ashRGB[idx+2]=cb;
     }
   }
   activeAsh=count;
   meanAshY=count>0?sumY/count:0;
   ashPos.needsUpdate=ashCol.needsUpdate=true;
   const alpha=smooth(p/.16)*(1-smooth((p-.64)/.36));
   ashMat.opacity=alpha;
   ashMesh.visible=alpha>.001&&count>0;
 }

 function pose(age:number,tick:number,calm:boolean){
   currentAge=age;
   const p=mapleVineBurnProgress(age);
   fuse.pose(age,tick,calm);
   applyVineAsh(age,calm);
   poseStubs(p);
   poseAshParticles(p,calm);

   const opacity=mapleVineOpacity(p);
   const burning=p>0&&p<1;
   if(vineMat.transparent!==burning){
     vineMat.transparent=burning;
     vineMat.needsUpdate=true;
   }
   vineMat.depthWrite=p<.55;
   vineMat.opacity=opacity;
   // Only hide permanently once both scale (area -> 0) and opacity (-> 0) have smoothly converged to 0.
   vineMesh.visible=p<1;
 }

 function getSnapshot():MapleVineBurnSnapshot{
   const p=mapleVineBurnProgress(currentAge);
   const area=vineMesh.visible?sat(triangleAreaSum(vineXYZ)/initialVineArea):0;
   return {
     age:currentAge,
     progress:p,
     vineVisible:vineMesh.visible,
     vineOpacity:vineMesh.visible?vineMat.opacity:0,
     remainingArea:area,
     activeAshParticles:activeAsh,
     meanAshY,
     brazierFlameVisible:fuse.flame.visible,
     fuseTipVisible:fuse.tip.visible,
   };
 }

 return {
   root,
   gateGroup,
   supportMesh,
   vineMesh,
   vineMat,
   ashMesh,
   ashMat,
   fuse,
   pose,
   getSnapshot,
   dispose(){
     supportGeom.dispose();
     vineGeom.dispose();
     vineMat.dispose();
     ashGeom.dispose();
     ashMat.dispose();
     fuse.dispose();
   },
 };
}
