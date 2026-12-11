import * as T from 'three';
import {ARCHIPELAGO,RED_VINE_GATE,groundHeight,siteOf} from '../islands/world.ts';
import {MAPLE_BURN_TICKS as TOTAL,MAPLE_FUSE_ARRIVAL as ARRIVE,MAPLE_WICK,mapleWickAt} from '../game/maple-fuse.ts';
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
