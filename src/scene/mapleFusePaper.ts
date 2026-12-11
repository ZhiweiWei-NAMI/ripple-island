import * as T from 'three';
import type {GameState} from '../game/contract.ts';
import {ARCHIPELAGO,RED_VINE_GATE,groundHeight,siteOf} from '../islands/world.ts';
import {MAPLE_BURN_TICKS as TOTAL,MAPLE_FUSE_ARRIVAL as ARRIVE,MAPLE_WICK,mapleBrazierPhase,mapleFireAge,mapleWickAt,type MapleBrazierPhase} from '../game/maple-fuse.ts';
import {Paper,ribbon,type Vec} from './paperGeometry.ts';

const ID='red-maple', sat=(v:number)=>Math.max(0,Math.min(1,v));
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

export interface MapleBrazierVisualReadout {
  readonly age:number;
  readonly phase:MapleBrazierPhase;
  readonly flameVisible:boolean;
  readonly coldCoilVisible:boolean;
  readonly emissiveIntensity:number;
  readonly pointLightIntensity:number;
  readonly sparkCount:number;
  readonly fuseTipVisible:boolean;
  readonly fuseTrailVertices:number;
  readonly flameScaleY:number;
  readonly flameRollZ:number;
  readonly vineClosedVisible:boolean;
  readonly vineCharredStubsVisible:boolean;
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
 // Strictly cold-extinguished on initial construction before any frame callback runs.
 flame.visible=false;tip.visible=false;trail.visible=false;trail.geometry.setDrawRange(0,0);
 root.add(cord,trail,flame,tip);
 let currentAge=-1,emissiveStrength=0,sparkSegments=0;
 function pose(age:number,tick:number,calm:boolean){
   currentAge=age;
   const lit=age>=0;
   flame.visible=lit;
   if(lit){
     const breath=calm?0:Math.sin(tick*.14);
     flame.scale.set(1-.038*breath,1+.082*breath,1);flame.rotation.z=.052*breath;
     emissiveStrength=1+.082*breath;
   }else{
     flame.scale.set(1,1,1);flame.rotation.z=0;
     emissiveStrength=0;
   }
   const run=age>=0&&age<=ARRIVE;
   trail.visible=tip.visible=run;
   if(!run){
     trail.geometry.setDrawRange(0,0);
     sparkSegments=0;
     return;
   }
   const dist=length*(age/ARRIVE),i=segment(dist);
   mapleFusePoint(age,tip.position);
   tip.scale.set(.88,.68,.88);tip.rotation.z=calm?0:.09*Math.sin(age*.64);
   // All segment ribbons contain exactly 12 vertices. Show only paper already reached.
   const last=segment(Math.max(0,dist-2.15));
   sparkSegments=Math.max(0,i-last);
   trail.geometry.setDrawRange(last*12,sparkSegments*12);
 }
 const status=()=>({
   age:currentAge,
   flameVisible:flame.visible,
   coldCoilVisible:!flame.visible,
   emissiveIntensity:flame.visible?emissiveStrength:0,
   pointLightIntensity:0,
   sparkCount:tip.visible?1+sparkSegments:0,
   fuseTipVisible:tip.visible,
   fuseTrailVertices:trail.visible?trail.geometry.drawRange.count:0,
   flameScaleY:flame.scale.y,
   flameRollZ:flame.rotation.z,
 });
 return {root,pose,status,cord,tip,flame,trail,length,dispose(){cord.geometry.dispose();trail.geometry.dispose();geo.dispose();}};
}

/** The original closed strands break into their own paper triangles, starting at
 * the hot central knot. Side supports and their permanent charred stubs never move. */
export function bindVineAsh(g:T.BufferGeometry,from:number){
 const pos=g.getAttribute('position') as T.BufferAttribute,col=g.getAttribute('color') as T.BufferAttribute;
 const xyz=pos.array as Float32Array,rgb=col.array as Float32Array,begin=from*3;
 const home=xyz.slice(begin),ink=rgb.slice(begin),coal=new T.Color('#734237').toArray(),edge=new T.Color('#fa8d39').toArray();
 const chips=Array.from({length:home.length/9},(_,k)=>{
   const i=k*9,x=(home[i]+home[i+3]+home[i+6])/3,y=(home[i+1]+home[i+4]+home[i+7])/3,z=(home[i+2]+home[i+5]+home[i+8])/3;
   const rand=(k*37%67)/67;
   return {x,y,z,lag:Math.min(.49,Math.hypot(x,y-.76)*.39+rand*.045),drift:(x+.30*Math.sin(k*2.91))*.32,up:.23+.24*rand};
 });
 let last=-1;
 return (age:number,calm:boolean)=>{
   const t=sat((age-ARRIVE)/(TOTAL-ARRIVE));if(t===last)return;last=t;
   if(t===0){xyz.set(home,begin);rgb.set(ink,begin);}
   else if(t<1){
     for(let k=0;k<chips.length;k++){
       const c=chips[k],f=sat((t-c.lag)/(.97-c.lag)),q=f*f*(3-2*f),scale=1-q;
       const drift=calm?.4:1;
       const glow=Math.sin(Math.PI*sat(f/.38))*(1-sat((f-.30)/.14)),char=sat((f-.14)/.47);
       for(let h=0;h<3;h++){
         const i=k*9+h*3,at=i+begin;
         xyz[at]=c.x+(home[i]-c.x)*scale+c.drift*q*drift;
         xyz[at+1]=c.y+(home[i+1]-c.y)*scale+(c.up*q-.12*q*q)*drift;
         xyz[at+2]=c.z+(home[i+2]-c.z)*scale+.18*q*drift;
         for(let d=0;d<3;d++){
           const burnt=ink[i+d]+(coal[d]-ink[i+d])*char;
           rgb[at+d]=burnt+(edge[d]-burnt)*glow;
         }
       }
     }
   } else return; // The real permanent flag switches to the pre-existing open mesh.
   pos.needsUpdate=col.needsUpdate=true;
 };
}

export function buildMapleVineGeometry(){
 const gate=RED_VINE_GATE,b=new Paper(),w=gate.halfWidth,h0=groundHeight(ID,gate.center);
 // Local +Z faces the side room. The two ragged roots keep their local ground on the sloped pavilion lip.
 const at=(x:number,y:number,z:number):Vec=>{
  const wx=gate.center.x+gate.side.x*x+gate.forward.x*z,wz=gate.center.z+gate.side.z*x+gate.forward.z*z;
  return [x,y+groundHeight(ID,{x:wx,z:wz})-h0,z];
 };
 const leaf=(s:number,y:number,z:number,dx:number,dy:number,v:number,colA:string,colB:string)=>{
   const n=at(s,y,z),t=at(s+dx,y+dy,z+.025),mx=s+dx*.43,my=y+dy*.45;
   const l=at(mx-v*dy,my+v*dx,z+.017),r=at(mx+v*dy,my-v*dx,z+.053),vein=at(mx,my,z-.015);
   b.tri(n,l,vein,colA);b.tri(l,t,vein,colA);b.tri(n,vein,r,colB);b.tri(vein,t,r,colB);
 };
 const strip=(path:Vec[],thickness:number,[pale,dark]:[string,string])=>{
  for(let i=0;i+1<path.length;i++){const a=path[i],c=path[i+1],dx=c[0]-a[0],dy=c[1]-a[1],l=Math.hypot(dx,dy)||1;
   const vx=dy*thickness/l,vy=-dx*thickness/l,edge=(q:Vec,k:number)=>at(q[0]+k*vx,q[1]+k*vy,q[2]),ridge=(q:Vec)=>at(q[0],q[1],q[2]-.032);
   b.quad(edge(a,+1),edge(c,+1),ridge(c),ridge(a),i%3?pale:'#c0a079');b.quad(edge(a,-1),ridge(a),ridge(c),edge(c,-1),dark);
  }
 };
 // Open: the blackened leaves curl against their own rooted fork, not out into the walk.
 for(const sg of [-1,1]){let x=sg*w,path:Vec[]=[];for(let k=0;k<=10;k++){let a=k/10*5.8,r=.205*(1-k/15);path.push([x+sg*(.05+Math.sin(a)*r),.10+.054*k-Math.cos(a)*r*.49,.034*k]);}strip(path,.073,['#b47d60','#684c44']);leaf(x+sg*.036,.34,.20,sg*.17,.22,.42,'#d79a70','#925343');}
 const openEnd=b.p.length/3;
 // Upright weathered fork at each shoulder: visible reference height for the paper growing between them.
 for(const sg of [-1,1]){let x=sg*w;strip([[x+sg*.11,.007,-.31],[x+sg*.02,.13,-.13],[x,.42,.013],[x-sg*.035,.68,.04],[x+sg*.08,.88,.062]],.083,['#8b654b','#584640']);strip([[x,.43,.021],[x+sg*.17,.55,.062],[x+sg*.21,.67,.10]],.049,['#a98362','#645247']);leaf(x,.31,.048,sg*.18,.12,.48,'#b18b66','#855c48');}
 const closedStart=b.p.length/3;
 for(const sg of [-1,1]){let x=sg*w;
  // The upper and lower stems join across the trail rather than dissolving into isolated ground weeds.
  strip([[x,.40,.018],[sg*.69,.57,-.02],[sg*.43,.63,-.045],[sg*.21,.87,-.102],[-sg*.10,.97,-.071],[-sg*.40,.84,-.026],[-sg*.60,.90,.03]],.078,['#c99d76','#7e5244']);
  strip([[x,.73,.038],[sg*.68,.86,.021],[sg*.42,.81,.047],[sg*.19,.67,.061],[-sg*.10,.70,.098],[-sg*.37,.58,.116],[-sg*.62,.59,.068]],.065,['#c28a65','#795344']);
  leaf(sg*.67,.57,-.04,sg*.18,.34,.47,'#e1bc83','#ab7858');leaf(sg*.45,.65,-.08,-sg*.23,-.29,.53,'#d9ae7e','#a97756');
  leaf(sg*.28,.82,-.104,sg*.13,.34,.51,'#e3b685','#a96d54');leaf(sg*.13,.91,-.085,-sg*.29,.23,.53,'#dcc28d','#a57452');
  leaf(-sg*.29,.78,.044,sg*.20,-.28,.47,'#cd9874','#915f4a');leaf(sg*.74,.80,.063,-sg*.15,.21,.40,'#d4af79','#8e6950');
 }
 const geom=b.geom(),end=b.p.length/3;
 geom.setDrawRange(openEnd,end-openEnd);
 return{geom,openEnd,closedStart,end};
}

export function createMapleVineThreshold(material:T.Material,emission:T.Material){
 const gate=RED_VINE_GATE,y=groundHeight(ID,gate.center);
 const g=buildMapleVineGeometry();
 const vines=new T.Mesh(g.geom,material);
 vines.name='maple-vines-folded-or-bound';
 vines.position.set(gate.center.x,y,gate.center.z);
 vines.rotation.set(0,Math.atan2(gate.forward.x,gate.forward.z),0);
 vines.receiveShadow=true;
 const flame=mapleBurnPaper(material,emission);
 const ash=bindVineAsh(g.geom,g.closedStart);
 const root=new T.Group();
 root.name='maple.pavilion.brazier-and-vine-threshold';
 root.add(vines,flame.root);
 let currentPhase:MapleBrazierPhase='cold';
 function sync(s:Pick<GameState,'journey'|'tick'>,calm=false){
   const age=mapleFireAge(s.journey),open=age===TOTAL;
   currentPhase=mapleBrazierPhase(s.journey);
   const a=open?0:g.openEnd,n=open?g.closedStart:g.end-g.openEnd;
   if(g.geom.drawRange.start!==a||g.geom.drawRange.count!==n)g.geom.setDrawRange(a,n);
   flame.pose(age,s.tick,calm);
   ash(age,calm);
 }
 function readout():MapleBrazierVisualReadout{
   const f=flame.status(),dr=g.geom.drawRange;
   return {
     ...f,
     phase:currentPhase,
     vineClosedVisible:dr.start===g.openEnd&&dr.count===g.end-g.openEnd,
     vineCharredStubsVisible:dr.start===0&&dr.count===g.closedStart,
   };
 }
 return {root,vines,g,flame,ash,sync,readout,dispose(){g.geom.dispose();flame.dispose();}};
}
