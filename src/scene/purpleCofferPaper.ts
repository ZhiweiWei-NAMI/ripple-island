import * as T from 'three';
import type {GameState} from '../game/contract.ts';
import {groundHeight,type WorldPoint} from '../islands/world.ts';
import {Paper,beam,type Vec} from './paperGeometry.ts';

const PUZZLE='puzzle:purple-bell',CHEST='chest:purple-bell';
export const PURPLE_COFFERS={root:'purple.secret-origami-coffer',hull:'purple.coffer.recessed-body',lid:'purple.coffer.rear-fold-hinge',paper:'purple.coffer.double-faced-lid',tie:'purple.coffer.bound-silk',clasp:'purple.coffer.gold-clasp'} as const;
const PIVOT=[0,.302,-.274] as const;
export const PURPLE_COFFER_OPEN=-1.61, PURPLE_COFFER_TICKS=26;
const clamp=(n:number)=>Math.max(0,Math.min(1,n)),ease=(n:number)=>{const t=clamp(n);return t*t*(3-2*t);};

/** Old opened diaries are already settled. Only the original authorized, named
 * receipt in this very scene can move the hinge; rope sound alone never opens it. */
export function purpleCofferFrame(s:GameState,calm=false){
 const j=s.journey,opened=!!j?.flags.includes(CHEST),loose=opened||!!j?.flags.includes(PUZZLE);
 let opening=opened?Infinity:-1,untying=Infinity;
 if(j?.island==='purple-bell'&&j.region==='land'&&!j.transition&&loose){
  for(let k=s.events.length-1;k>=0;k--){
   const e=s.events[k],age=s.tick-e.tick;if(age>PURPLE_COFFER_TICKS)break;
   if(e.epoch!==s.epoch||age<0)continue;
   if(opened&&e.kind==='pickup'&&e.source==='world'&&e.target==='hero'&&e.sourceId===CHEST&&e.targetId==='hero')opening=age;
   if(!opened&&e.kind==='chest-rope'&&e.source==='world'&&e.target==='world'&&e.sourceId===PUZZLE&&e.targetId===CHEST)untying=age;
  }
 }
 const raised=opened?ease(opening/(calm?14:PURPLE_COFFER_TICKS)):0;
 const release=loose?ease(untying/17):0;
 return {opened,loose,opening,untying,angle:raised>0?PURPLE_COFFER_OPEN*raised:0,clasp:.91*release,cordVisible:!loose||!calm&&release<1,
  cordX:.23*release,cordY:-.15*release*release,cordZ:.14*release,cordRoll:.93*release};
}
const corners=[[-.87,-1],[.87,-1],[1,-.78],[1,.78],[.87,1],[-.87,1],[-1,.78],[-1,-.78]] as const;
const N=corners.length;
const loop=(hw:number,hd:number,y:number,cx=0,cz=0)=>corners.map(([x,z]):Vec=>[cx+hw*x,y,cz+hd*z]);
function rings(p:Paper,a:Vec[],b:Vec[],color:string[],reverse=false){
 for(let i=0;i<N;i++){const k=(i+1)%N;if(reverse)p.quad(a[k],a[i],b[i],b[k],color[i%color.length]);else p.quad(a[i],a[k],b[k],b[i],color[i%color.length]);}
}
function fill(p:Paper,points:Vec[],color:string,up=true){p.surface(up?[...points].reverse():points,color);}
function chamberBody(){
 const b=new Paper(),heel=loop(.400,.255,.016),low=loop(.423,.272,.066),shoulder=loop(.423,.272,.267),rim=loop(.395,.253,.296),mouth=loop(.328,.190,.296),edge=loop(.319,.182,.279),floor=loop(.322,.184,.095,0,.012);
 rings(b,heel,low,['#655061','#624c63','#776178']);
 rings(b,low,shoulder,['#8d6c8a','#79617f','#97778f','#866782']);
 rings(b,shoulder,rim,['#b58ea6','#bfa1ae','#b7859f']);
 rings(b,rim,mouth,['#d4b895','#c8a989','#e4c7a2']);
 rings(b,mouth,edge,['#84586e','#765369']);
 rings(b,edge,floor,['#684d68','#72536e','#655068'],true);fill(b,floor,'#593e58');
 // Fold seams on the four outer corners, satin paper lamination rather than metallic edges.
 for(const x of [-.323,.323])for(const z of [-.269,.274]){
   b.tri([x-.024,.276,z],[x+.026,.276,z],[x+.010,.065,z],z>0?'#c5a68c':'#a07d88');
 }
 const x=.036,z=.274;
 b.quad([-.024,.135,z],[.024,.135,z],[.028,.188,z+.003],[-.028,.188,z+.003],'#624858');
 b.tri([-x,.194,z],[x,.194,z],[0,.216,z+.002],'#e3c6a3');
 // One quiet crease presses into the actual empty interior floor, not an award icon.
 b.tri([-.20,.096,.073],[.217,.096,-.026],[.128,.096,-.018],'#765b74');
 return b.geom();
}
function layeredLid(){
 const b=new Paper(),underside=loop(.401,.268,.003,0,.274),lip=loop(.425,.281,.018,0,.274),upper=loop(.403,.257,.063,0,.274);
 rings(b,underside,lip,['#af8d9d','#9a7187']);rings(b,lip,upper,['#bf98ad','#ae81a1','#cda7b8']);
 fill(b,upper,'#987697');fill(b,underside,'#a78096',false);
 const lining=loop(.343,.218,.001,0,.274);fill(b,lining,'#bc9aac',false);
 fill(b,loop(.308,.187,-.002,0,.274),'#89637e',false);
 // Three broad violet folds on the lid itself, not separate note markers.
 for(let k=0;k<3;k++){
   const x=(k-1)*.18,z=.265,w=.080-(k*.007);
   b.tri([x-w,.064,z-.062],[x,.064,z+.105],[x+w,.064,z-.062],k%2?'#d9b6bf':'#af8dab');
   b.tri([x-w,.065,z-.062],[x,.065,z-.092],[x+w,.065,z-.062],'#ead2bd');
 }
 return b.geom();
}
function boundSilk(){
 const b=new Paper(),lo=(p:Vec,q:Vec,w=.014)=>beam(b,p,q,w,w*.95,'#e8d2a1','#9c785d',5);
 const all:Vec[][]=[[[.057,.180,.284],[.057,.31,.284],[.050,.372,.262],[.040,.373,-.084],[.032,.368,-.235]],
  [[-.054,.184,.284],[-.044,.312,.282],[-.052,.374,.242],[-.025,.373,.031],[-.049,.370,-.243]]];
 for(const k of [-1,1])all.push([[0,.379,.139],[k*.083,.386,.084],[k*.137,.382,.119],[k*.145,.375,.165],[k*.085,.376,.184],[0,.377,.139],[k*.155,.367,.218]]);
 for(const p of all)for(let i=1;i<p.length;i++)lo(p[i-1],p[i],.012+(i%2)*.003);
 return b.geom();
}
function bronzeLip(){
 const b=new Paper(),p:Vec[]=[[-.043,.070,.008],[.043,.070,.008],[.040,.008,.018],[0,-.012,.016],[-.040,.008,.018]];
 b.surface(p,'#ddbc8c');b.tri([-.029,.054,.009],[.026,.051,.010],[.014,.027,.020],'#b48863');return b.geom();
}
export function purpleCofferPaper(site:WorldPoint,material:T.Material){
 const root=new T.Group(),hinge=new T.Group(),body=new T.Mesh(chamberBody(),material),lid=new T.Mesh(layeredLid(),material),tie=new T.Mesh(boundSilk(),material),clasp=new T.Mesh(bronzeLip(),material);
 root.name=PURPLE_COFFERS.root;root.position.set(site.x,groundHeight('purple-bell',site),site.z);root.rotation.y=-.18;
 body.name=PURPLE_COFFERS.hull;body.receiveShadow=true;hinge.name=PURPLE_COFFERS.lid;hinge.position.set(...PIVOT);lid.name=PURPLE_COFFERS.paper;hinge.add(lid);
 tie.name=PURPLE_COFFERS.tie;clasp.name=PURPLE_COFFERS.clasp;clasp.position.set(0,.185,.272);root.add(body,hinge,tie,clasp);
 const present=(s:GameState,calm=false)=>{
  const v=purpleCofferFrame(s,calm);hinge.rotation.x=v.angle;clasp.rotation.x=v.clasp;tie.visible=v.cordVisible;
  if(tie.visible){tie.position.set(v.cordX,v.cordY,v.cordZ);tie.rotation.z=v.cordRoll;}
 };
 return {root,body,hinge,lid,tie,clasp,present,dispose(){for(const o of [body,lid,tie,clasp])o.geometry.dispose();}};
}
