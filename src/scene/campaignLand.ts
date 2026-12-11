import {paintMoonTerrace} from './moonTerracePaper';
import {purpleStoneTreads,purpleLookoutRail} from '../islands/world-data/purple-stone-lookout';
import {quayLayout,pierTimberPalette,pierSilhouetteLayout} from '../islands/harbour-planks.ts';
import {visitCoastFacets} from '../islands/coast-facets.ts';
import {makeFishingStone} from '../islands/moon-shell/fishingStone.ts';
import {makeMapleBridge} from './mapleBridgePaper';
import {mouthWash,bellMouth} from '../islands/world-data/bell-threshold';
import type {VillageLamp} from './villageGust';
import {WIND_SIGN} from '../islands/world-data/wind-sign';
import {WIND_REST} from '../islands/world-data/wind-rest.ts';
import {MAPLE_SPRING_REST} from '../islands/world-data/maple-spring-rest.ts';
import {lookoutRail} from './lookoutRail';
import {paperDaybook,duskInlay,meadowLeaves,emberLeaves} from './daylight-palette';
import {chimeRack} from './puzzleChimes';
import {cliffCourse} from './cliffCourse';
import {cutStumpPrint} from './stumpBreak';
import * as T from 'three';
import {ARCHIPELAGO,ROOM_PROPS,propAnchor,towerAnchor,groundHeight,roomInfo,signedLand,routeDistance,OCEAN_Y,type IslandSpace,type WorldSite,type Room} from '../islands/world';
import {COASTS} from '../islands/world-data/coast-polygons';
import type {IslandId} from '../islands/contract';
import {grass,rosette,tower,skiff,foldedSail,crag,coil,lantern,folioCrane,driftStump,clothGate,buildCoast,type Flag,type LightSpot} from './coastLand';
import {Paper,ccw,area,cleanLoop,normal,beam,box,drum,arc,ellipse,rand,ribbon,strips,V,type Pt,type Vec} from './paperGeometry';
export type IslandMesh={solid:T.BufferGeometry;foldStall?:T.BufferGeometry;plants:T.BufferGeometry;emit:T.BufferGeometry;wet:T.BufferGeometry;flags:Flag[];lights:LightSpot[];mill:Vec[];villageLamps:VillageLamp[];mist:Vec[];bounds:IslandSpace['bounds']};
const lipPaper=new T.Color('#c2a7c6'),vaultPaper=new T.Color('#4e608c');
const color=(base:string,v:number)=>'#'+new T.Color(base).multiplyScalar(v).getHexString(),m=(a:Pt,b:Pt):Pt=>[(a[0]+b[0])*.5,(a[1]+b[1])*.5],dst=(a:Pt,b:Pt)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function flattenTop(b:Paper,id:IslandId,rings:Pt[][],pal:string[],randF:()=>number){
 const w=ARCHIPELAGO[id];visitCoastFacets(rings,(a,d,e)=>{
 const cx=(a[0]+d[0]+e[0])/3,cz=(a[1]+d[1]+e[1])/3,room=roomInfo(id,{x:cx,z:cz});let base=room.dungeon?duskInlay.paper:pal[0];
 const rr=w.routes.filter(q=>q.kind!=='pier').reduce((v,r)=>Math.min(v,routeDistance({x:cx,z:cz},r)/r.r),9);if(rr<.55)base=room.dungeon?duskInlay.walk:paperDaybook(id).walk;
 const pos=(p:Pt):Vec=>[p[0],groundHeight(id,{x:p[0],z:p[1]}),p[1]];const grain=.974+.043*randF()+.045*Math.sin(cx*.70+cz*.64);
 if(id!=='purple-bell'||Math.abs(cx-bellMouth.x)>4.3||Math.abs(cz-bellMouth.z)>3.65||
    ![a,d,e,[cx,cz] as Pt].some(p=>mouthWash(p[0],p[1]).weight>0)){b.tri(pos(a),pos(e),pos(d),base,grain);return;}
 const ink=(p:Pt)=>{const {weight,inside}=mouthWash(p[0],p[1]);if(!weight)return base;
  return '#'+new T.Color(base).lerp(lipPaper.clone().lerp(vaultPaper,inside),weight).getHexString();};
 const paint=(p:Pt,q:Pt,r:Pt,depth:number)=>{if(depth&&Math.max(dst(p,q),dst(q,r),dst(r,p))>.46){
  const pq=m(p,q),qr=m(q,r),rp=m(r,p);paint(p,pq,rp,depth-1);paint(pq,q,qr,depth-1);paint(rp,qr,r,depth-1);paint(pq,qr,rp,depth-1);return;}
  b.tri(pos(p),pos(r),pos(q),base,grain,[ink(p),ink(r),ink(q)]);};paint(a,d,e,4);});
}
function shell(b:Paper,x:number,y:number,z:number,s:number){let a:Vec[]=[[x,y+.03*s,z]],r:Vec[]=[];for(let j=0;j<=13;j++){let t=j/13,an=.04+t*(Math.PI-.08),u=Math.cos(an)*s,h=Math.sin(an)*s;let pt:Vec=[x+u*.95,y+h*.97+.07*s,z-.17*s-.18*s*h],ridge:Vec=[x+u*.82,y+h*.80+.11*s,z+(j%2?.06:-.06)*s];if(j>0){b.tri(a[0],r[r.length-1],ridge,j%2?'#d6bda9':'#e8d8bd');b.quad(r[r.length-1],a[a.length-1],pt,ridge,j%2?'#c6a995':'#eadac2');}a.push(pt);r.push(ridge);}}
function tree(b:Paper,gr:Paper,x:number,y:number,z:number,s:number,fall:boolean,seed:number){const pal=fall?emberLeaves:meadowLeaves;beam(b,[x,y,z],[x+.04*s,y+.81*s,z-.044*s],.095*s,.072*s,'#716052','#514e47',6);beam(b,[x+.03*s,y+.54*s,z],[x-.38*s,y+1.01*s,z-.1*s],.050*s,.025*s,'#776853','#514f48');for(let [u,h,v,rr] of [[-.39,.85,-.08,.52],[.26,.86,.04,.55],[-.04,1.13,-.11,.56]])crag(gr,x+u*s,y+h*s,z+v*s,rr*s,rr*.82*s,.49*s,seed+Math.round(h*100),pal,pal[2]);}
function bell(b:Paper,x:number,y:number,z:number,s:number){beam(b,[x-.46*s,y,z],[x-.45*s,y+1.11*s,z],.053*s,.049*s,'#756654');beam(b,[x+.45*s,y,z],[x+.45*s,y+1.11*s,z],.050*s,.046*s,'#77675d');beam(b,[x-.54*s,y+1.10*s,z],[x+.55*s,y+1.10*s,z],.057*s,.057*s,'#8b765e');beam(b,[x,y+1.09*s,z],[x,y+.89*s,z],.017*s,.017*s,'#a89777');drum(b,x,z,[.40,.44,.51,.71,.84,.89].map(t=>y+t*s),[.32,.35,.28,.22,.12,.06].map(t=>t*s),[['#82765c','#8f8768'],['#d0b583'],['#7d806b','#919277'],['#b0a681'],['#baa981']],10);beam(b,[x,y+.48*s,z],[x+.031*s,y+.32*s,z],.020*s,.036*s,'#675b56');}
function bench(b:Paper,x:number,y:number,z:number,s=1){for(let p of [-.36,.36]){box(b,x+p*s,y,z,.095*s,.27*s,.24*s,'#736252','#8f7c66');beam(b,[x+p*s,y,z-.18*s],[x+p*s,y+.51*s,z-.20*s],.04*s,.036*s,'#6c6054');}box(b,x,y+.315*s,z,.99*s,.07*s,.31*s,'#8c735c','#b69a77');box(b,x,y+.51*s,z-.17*s,1.0*s,.12*s,.055*s,'#8f795f','#b59b77');}
function canopy(b:Paper,g:Paper,x:number,y:number,z:number,s:number,pal:string,panels=b){for(let a of [-1,1])for(let d of [-1,1])beam(b,[x+a*.56*s,y,z+d*.33*s],[x+a*.56*s,y+1.06*s,z+d*.33*s],s*.038,s*.026,'#7e6c56');let ap:Vec=[x+.02*s,y+1.43*s,z-.12*s],r:Vec[]=[[-.69,-.43],[.69,-.43],[.69,.43],[-.69,.43]].map(([u,v])=>[x+u*s,y+1.02*s,z+v*s]);for(let j=0;j<4;j++)panels.tri(r[j],r[(j+1)%4],ap,j%2?pal:'#dcd1ad');box(panels,x,y+.36*s,z+.15*s,1.0*s,.10*s,.37*s,'#7a6654','#bc9e77');lantern(b,g,x+.55*s,y+.77*s,z+.34*s,.18*s);}
const wood=['#826c57','#937b62','#a98f70','#8e7963'];
function makePier(b:Paper,a:IslandSpace,id:IslandId){let r=a.routes.find(q=>q.kind==='pier')!,p=r.points[0],d=r.points[1],dx=d.x-p.x,dz=d.z-p.z,q=quayLayout(p,d),vx=q.ux,vz=q.uz,pal=pierTimberPalette(id),sil=pierSilhouetteLayout(q);for(let i=0;i<q.panels.length;i++){const {x,z}=q.panels[i];box(b,x,q.bottom,z,q.width,q.top-q.bottom,q.depth,pal.plankSide,pal.planks[i%4],-q.yaw);}for(const f of sil.flanks){box(b,f.x,f.bottom,f.z,f.width,f.top-f.bottom,f.span,pal.curbDeep,pal.curbTop,-q.yaw);box(b,f.creaseX,f.top-.014,f.creaseZ,.014,.015,f.span,pal.curbSide,pal.foldCrease,-q.yaw);}box(b,sil.toe.x,sil.toe.bottom,sil.toe.z,sil.toe.width,sil.toe.top-sil.toe.bottom,sil.toe.depth,pal.curbDeep,pal.curbTop,-q.yaw);for(const post of sil.posts){beam(b,[post.x,OCEAN_Y-.20,post.z],[post.x,post.topY,post.z],.082,.072,pal.pilingBody,pal.pilingShade,7);if(post.bollard)drum(b,post.x,post.z,[post.topY-.035,post.topY+.012,post.topY+.042],[.086,.094,.066],[[pal.curbDeep],[pal.bollardCap]],7);}coil(b,p.x+dx*.82+vz*.44,.095,p.z+dz*.82-vx*.44,.68);
 // The dock interaction watches dock.water, not a random coastline pixel. Paired buoys straddle
 // precisely that point, with more than 1.9 metres of clear water between hulls.
 const water=a.dock.water;for(let k of [-1,1]){let xx=water.x+vz*1.21*k,zz=water.z-vx*1.21*k;drum(b,xx,zz,[OCEAN_Y-.10,OCEAN_Y+.09,OCEAN_Y+.17,OCEAN_Y+.27],[.089,.15,.134,.052],[[k<0?'#b9634f':'#71977b'],['#e1d4ae'],[k<0?'#b46550':'#71947c']],7,.13);beam(b,[xx,OCEAN_Y+.22,zz],[xx,OCEAN_Y+.69,zz],.022,.017,'#826e51');let yy=OCEAN_Y+.63;b.tri([xx,yy,zz],[xx+.22,yy+.031,zz-.035],[xx+.026,yy-.12,zz],k<0?'#c97658':'#dacb99');}}

export function buildIsle(id:IslandId):IslandMesh{
 const a=ARCHIPELAGO[id],pal=paperDaybook(id).paper,rnd=rand(320+id.length*23),b=new Paper(),g=new Paper(),plants=new Paper(),w=new Paper(),foldStall=id==='purple-bell'?new Paper():undefined,flags:Flag[]=[],lights:LightSpot[]=[],mill:Vec[]=[],villageLamps:VillageLamp[]=[],mist:Vec[]=[],rings=COASTS[id] as Pt[][];
 flattenTop(b,id,rings,pal,rnd);makePier(b,a,id);if(id==='lighthouse-center')lookoutRail(b);const prop=(x:number,z:number)=>groundHeight(id,{x,z});
 for(let inx=0;inx<rings.length;inx++){
  let p=cleanLoop(rings[inx],.54,39+inx,.013);if(inx)p=p.reverse();const n=p.length;
  let normals=p.map((_,i)=>normal(p,i)),c=p.map(([x,z])=>prop(x,z)),t=[0,.05,.14,.21,.33,.45,.50,.72,1,1.48],offs=[0,.012,.041,-.014,.02,-.055,-.021,-.061,-.074,-.16];let rr=t.map((k,j)=>p.map(([x,z],i):Vec=>{let nr=normals[i],y=c[i]-(c[i]-OCEAN_Y)*k,sc=offs[j]+.025*(j>1?Math.sin(x*2.13+z*1.04+j*.25):0);return[x+nr[0]*sc,y,z+nr[1]*sc]}));
  const pcs=[[pal[2]],['#b4a490',pal[2]],[color(pal[1],1.35),color(pal[1],1.17)],[color(pal[1],.86)],[color(pal[1],.70),color(pal[1],.81)],[color(pal[1],1.08)],[color(pal[1],.55),color(pal[1],.68)],[color(pal[1],.68),color(pal[1],.49)],['#39474d']];
  for(let j=1;j<rr.length;j++)strips(b,rr[j-1],rr[j],pcs[j-1],j*31+inx);
  for(let i=0;i<n;i++){let [x,z]=p[i],no=normals[i],wx=x-no[0]*.14,wz=z-no[1]*.14,y=prop(wx,wz);
   if(rnd()<.16)grass(plants,wx,y+.004,wz,.19+rnd()*.28,75+i,id==='red-maple'?2:id==='moon-shell'?1:0);
   if(i%17===2&&rnd()>.50){let sd=.18+rnd()*.20;crag(b,x+no[0]*.11,OCEAN_Y+.005,z+no[1]*.11,sd,sd*.58,sd*.59,i+921,['#667573','#717b76','#50606a'],'#89928b');}
  }
 }
 const lm=(k:string)=>a.landmarks.find(p=>p.id===k)?.at;const rm=(k:string)=>a.rooms.find(p=>p.id===k)?.at;
 const anchored=(p:{x:number;z:number}|undefined,f:(x:number,y:number,z:number)=>void)=>{if(p)f(p.x,prop(p.x,p.z),p.z)};
 const around=(k:string,tag:'tree'|'shell'|'temple'|'mill'|'arch',sc:number)=>{let rr=a.rooms.find(q=>q.id===k);if(!rr)return;let p=propAnchor(rr);anchored(p,(x,y,z)=>{if(tag==='tree'){tree(b,plants,x,y,z,sc,id==='red-maple',126+Math.round(x));tree(b,plants,x-.75*sc,y,z+.26*sc,sc*.67,id==='red-maple',38+Math.round(z));}else if(tag==='shell'){shell(b,x,y,z,sc);shell(b,x-.48*sc,y,z+.13*sc,sc*.43)}else if(tag==='temple')foldedSail(b,flags,x,y,z,sc);else if(tag==='mill'){drum(b,x,z,[y,y+sc*.22,y+sc*1.22,y+sc*1.43],[sc*.37,sc*.42,sc*.27,.045*sc],[wood,['#c2a987','#b39b7d'],wood],8);mill.push([x,y+1.25*sc,z+sc*.26]);}else{for(let n of [-1,1])crag(b,x+n*.62*sc,y,z,.23*sc,.28*sc,1.08*sc,62+n,['#696578','#8b7a8d','#8a7a84']);box(b,x,y+1.05*sc,z,1.64*sc,.16*sc,.30*sc,'#716777','#ad9b9e',.06);}})};
 for(const [r,tag,sc] of ROOM_PROPS[id]??[])around(r,tag,sc);
 if(id==='morning-moss'){anchored(lm('waterfall-front'),(x,y,z)=>mist.push([x,y+.28,z]));}
 if(id==='moon-shell'){anchored(lm('far-bronze-bell'),(x,y,z)=>bell(b,x,y,z,.84));paintMoonTerrace(b,b);}
 if(id==='purple-bell'){
  for(const [i,r] of purpleStoneTreads.entries()){
   const [v,w,u]=r.triangle.map(p=>[...p] as Vec);
   b.tri(v,w,u,r.riser?'#88808d':i%8<4?'#d6c8c1':'#e5d4c9');
  }
  for(const p of purpleLookoutRail(q=>prop(q.x,q.z))){
   // Stone panel and wood cap meet flush; together exactly the physical cuboid.
   box(b,p.x,p.y-p.h/2,p.z,p.w,p.h-.056,p.d,'#76677e','#a491ad',-p.yaw);
   box(b,p.x,p.y+p.h/2-.056,p.z,p.w,.056,p.d,'#a28269','#d5b69a',-p.yaw);
  }
  anchored(lm('pillar-group'),(x,y,z)=>{for(let j of [-1,1]){crag(b,x+j*.81,y,z-.38,.25,.22,1.12,321+j,['#6f6681','#90819b','#70627d'],'#bdabac');}});}
 // A088 supplies the Red Maple spring water and its local pooled mist.
 // Only these four fifth-island roadside lamps hang. Other piers/canopies retain the
 // original rigid lantern geometry and batches unchanged. The pole and fork stay in land.
 const roadside=(x:number,y:number,z:number,size:number,station:number)=>{
  if(id!=='wind-lantern'){lantern(b,g,x,y,z,size);return;}
  const pin:Vec=[x+.132,y+.35,z+.235];
  beam(b,[x,y-.015,z],[x,y+.353,z],.036,.030,'#826c57','#685641',6);
  beam(b,[x,y+.338,z],[pin[0]+.014,pin[1]+.016,pin[2]+.019],.032,.025,'#987e60','#725d46',6);
  beam(b,[x,y+.157,z],[x+.084,y+.342,z+.147],.019,.015,'#937b62','#6e5945',5);
  villageLamps.push({at:pin,size:size*1.14,station});
 };
 if(id==='wind-lantern'){anchored(lm('lantern-array'),(x,y,z)=>{for(let j=0;j<3;j++){beam(b,[x+.43*j,y,z-.63],[x+.43*j,y+.71-j*.07,z-.63],.037,.031,wood[j]);roadside(x+j*.43,y+.70-j*.07,z-.63,.26,j+1);}});}
 if(id==='lighthouse-center'){let hs=a.sites.find(s=>s.kind==='lighthouse')!;let {x,z}=towerAnchor(hs);let sleep=new Paper();tower(b,sleep,flags,lights,x,prop(x,z),z,1.21);b.p.push(...sleep.p);b.n.push(...sleep.n);let dormant=new T.Color('#6e8780');for(let k=0;k<sleep.p.length;k+=3)b.c.push(dormant.r,dormant.g,dormant.b);}
 for(let s of a.sites){if(s.kind==='ring')continue;const x=s.x,z=s.z,y=prop(x,z);
  switch(s.kind){
   case'dock':{let dx=Math.sin(a.dock.yaw),dz=Math.cos(a.dock.yaw),xx=x+dz*.52,zz=z-dx*.52;beam(b,[xx,y,zz],[xx,y+.67,zz],.059,.047,'#806a50');roadside(xx,y+.64,zz,.25,0);break;}
   case'sign':{
    // Eaved wooden back, an ochre pin and a folded sheet bearing three decreasing bell stamps.
    const bz=z+WIND_SIGN.postZ;
    const px=x+WIND_SIGN.postX;beam(b,[px,y,bz],[px,y+1.32,bz],.070,.061,'#74564e','#594b48',6);
    beam(b,[px,y+.24,bz],[x-.34,y+.62,bz],.047,.035,'#806759','#5e4c47',5);
    box(b,x,y+.53,bz,1.49,.82,.105,'#725761','#978079');
    box(b,x,y+1.34,bz,1.60,.09,.28,'#594760','#89748a');
    box(b,x,y+1.43,bz,1.41,.05,.21,'#8c7584','#b49aa4');
    const face=(u:number,v:number,d=.068):Vec=>[x+u,y+v,bz+d];
    b.surface([face(-.62,.63),face(.58,.63),face(.64,.69),face(.64,1.245),face(-.62,1.245)],'#fff0c8');
    b.tri(face(.46,1.245,.071),face(.64,1.085,.071),face(.64,1.245,.071),'#d5af85');
    box(b,x-.44,y+1.205,bz+.082,.15,.036,.016,'#b27254','#cc8b6c');
    for(const [cx,r] of [[-.36,.160],[.035,.12],[.34,.087]]){
      const f=(u:number,v:number)=>face(cx+u*r,.875+v*r,.084);
      b.surface([f(-.85,-.22),f(.85,-.22),f(.58,.19),f(.48,.65),f(.20,.91),f(-.20,.91),f(-.48,.65),f(-.58,.19)],'#634a64');
      b.tri(f(-.21,-.38),f(0,-.58),f(.21,-.38),'#785e5a');
    }
    break;
   }
   case'trade':canopy(b,g,x-.20,y,z-.59,.85,id==='red-maple'?'#af6755':id==='purple-bell'?'#907492':id==='moon-shell'?'#859593':'#b79d6f',foldStall??b);break;
   case'rest':{
    if(id==='moon-shell')makeFishingStone(b,x,y,z);
    else if(id==='wind-lantern'){
     const q=WIND_REST,woodZ=z+q.benchZ;
     for(const side of [-1,1]){
      box(b,x+side*.359,y,woodZ,.093,q.top-.052,.245,'#865c45','#a77a50');
      beam(b,[x+side*.36,y,woodZ-.12],[x+side*.36,y+.48,woodZ-.17],.038,.032,'#7c5743','#845e46');
     }
     box(b,x,y+q.top-.058,woodZ,q.halfWidth*2,.058,q.edgeFront*2,'#aa714f','#e1ad74');
     box(b,x,y+.415,woodZ-.172,.998,.111,.052,'#a27253','#cf9c6d');
    }else if(id==='red-maple'){
     const c=MAPLE_SPRING_REST.curbCenter,cy=prop(c.x,c.z),bz=MAPLE_SPRING_REST.brazierAt,by=prop(bz.x,bz.z);
     box(b,c.x,cy,c.z,.68,MAPLE_SPRING_REST.curbTop,.26,'#8e6d5e','#c79b7e',-MAPLE_SPRING_REST.standYaw);
     drum(b,bz.x,bz.z,[by,by+.06,by+.17,by+.21],[.20,.23,.18,.14],[['#8b6d5c'],['#b88363'],['#d9b894']],8);
     drum(g,bz.x,bz.z,[by+.17,by+.24,by+.41,by+.46],[.085,.12,.11,.05],[['#f6c57a'],['#ffe6ad'],['#f2b56b']],8);
     drum(b,bz.x,bz.z,[by+.45,by+.50],[.13,.028],[['#8a4f3d']],8);
    }else bench(b,x,y,z-.25,1);
    break;
   }
   case'boss':{let shift=.64;for(let j of [-1,1]){crag(b,x+j*shift,y,z-.16,.16,.15,.17,767+j,['#807672','#8f8580'],'#b1a693');beam(b,[x+j*shift,y+.10,z-.16],[x+j*(shift+.065),y+1.13,z-.18],.057,.044,'#766152');flags.push({at:[x+j*shift,y+1.07,z-.18],length:.43,drop:.16,role:j>0?'red':'ochre'});}
    // Exact trial end, never an automatic trigger. Twin notches point perpendicular to the calm loop.
    arc(b,x,y+.023,z,.57,.43,3.49,5.89,.042,'#ad916b',9);break;}
   case'skirmish':{ // Paired practice pennants and two non-luminous toe marks, smaller and distinct from the tall boss gate.
    for(let j of [-1,1]){let xx=x+j*.40,zz=z+.03*j;beam(b,[xx,y,zz],[xx,y+.57,zz],.037,.024,'#6b6d5b');flags.push({at:[xx,y+.52,zz],length:.28,drop:.125,role:'cream'});b.cap(ellipse(xx,zz,.15,.1),y+.017,pal[2]);}
    arc(b,x,y+.015,z,.40,.32,.08,2.61,.025,'#b3aa88',9);break;}
   case'resource':if(id!=='wind-lantern'&&id!=='purple-bell')crag(b,x,y,z,.20,.18,.084,s.id.length*31,['#81837b','#8d8f82'],'#a19b85');break;
   case'puzzle':{if(id==='purple-bell'&&s.order===1)chimeRack(b);if(id==='moon-shell'){drum(b,x,z,[y,y+.11],[.32,.28],[['#899490','#94a39b']],7);w.cap(ellipse(x+.29,z+.35,1.04,.76,18,187,.22),y+.026,'#ffffff');}if(id==='red-maple'){makeMapleBridge(b);}if(id==='wind-lantern')folioCrane(b,flags,x,z,true);break;}
   case'chest':{if(id==='red-maple'||id==='purple-bell')break;box(b,x,y,z,.53,.22,.34,'#78604c','#b29972');box(b,x,y+.18,z,.56,.046,.36,'#846d55','#a58d66');break;}
   case'updraft':{for(let j=0;j<4;j++){let t=-2+j*.62;arc(b,x,y+.018,z,.68,.58,t,t+.31,.029,'#b9bc9d',4);}const outbound=id==='wind-lantern',mast=outbound?1.02:.73;beam(b,[x-.48,y,z-.36],[x-.47,y+mast,z-.36],.042,.029,'#847760');flags.push({at:[x-.47,y+mast-.01,z-.36],length:outbound?.98:.65,drop:outbound?.22:.13,role:outbound?'red':'cream',angle:outbound?cliffCourse.clothAngle:undefined});break;}
   case'postcard':break; // Named movable bottle and card are drawn by the postcard site, not baked into land.
  }
 }
 return {solid:b.geom(),foldStall:foldStall?.geom(),plants:plants.geom(),emit:g.geom(),wet:w.geom(),flags,lights,mill,villageLamps:villageLamps.sort((a,b)=>a.station-b.station),mist,bounds:a.bounds};
}
import {WORLD} from '../game/contract';
import {shelf,northSpur,type Coast,type Sign} from './coastLand';
export function buildThemeArena(id:IslandId,field=false):Coast{
 const H=WORLD.arena,a=ARCHIPELAGO[id],p=cleanLoop(H.outline.map(x=>[x[0],x[1]]),.54,id.length+67,.065),pal=paperDaybook(id).paper,rnd=rand(95+id.length),b=new Paper(),g=new Paper(),plants=new Paper(),wet=new Paper(),hs:Coast['hulls']=[],flags:Flag[]=[],lights:LightSpot[]=[],mo:Vec[]=[],signs:Sign[]=[];
 // One source buffer: [low remnants | fixed terrain/other cover | intact stump].
 // Switching span changes only the accepted cover; no hidden whole mesh or extra draw on either tier.
 const stateful=field&&id==='morning-moss';const sd=H.covers[1];if(stateful)cutStumpPrint(b,sd.x,sd.z,sd.r);const wholeStart=b.p.length/3;
 const col=paperDaybook(id).court;shelf(b,hs,p,0,col,id.length+175);
 const Q=p.map(([x,z],i):Vec=>{let n=normal(p,i),off=.32+.13*Math.sin(x*1.83+z*.8);return [x-n[0]*off,.007,z-n[1]*off]});strips(b,p.map(([x,z])=>[x,.003,z]),Q,[pal[2],color(pal[2],.85),color(pal[2],.91)],19);
 for(let j=0;j<34;j++){let x=rnd()*15-7.5,z=rnd()*8.2-4.1,n=4+Math.floor(rnd()*3),dd=.16+rnd()*.62;b.cap(ellipse(x,z,dd,dd*(.09+rnd()*.2),n,j,.27),.009,color(col,1.06+rnd()*.12));}
 for(let i=0;i<p.length;i+=2){let [x,z]=p[i],n=normal(p,i);if(rnd()<.35)grass(plants,x-n[0]*.15,.012,z-n[1]*.15,.20+rnd()*.32,i+27,id==='red-maple'?2:0);}
 const c=H.covers[0],d=H.covers[1];
 if(id==='purple-bell'){drum(b,c.x,c.z,[0,.09,.17,.80,1.04,1.12],[.61,.62,.49,.43,.52,.47],[['#6e6478'],['#ad9891'],['#796b86','#89768d'],['#b5a39c'],['#7a7085']],7);drum(b,d.x,d.z,[0,.12,.34,.87,1.03],[.64,.69,.58,.46,.42],[['#7c735f'],['#aa9672'],['#8a816a','#9b8c70'],['#b8a480']],9);for(let k=-1;k<=1;k++){arc(b,1,.018,0,3.81+k*.15,2.45+k*.11,-1.79,-.31,.033,'#958998',26);}for(let k=0;k<5;k++){let x=-6.+k*2.7,z=-6.49;crag(b,x,-.5,z,.56,.48,1.40,80+k,['#6d6379','#867588','#544f69']);}bell(b,4.23,.0,-5.81,1.45);}
 else if(id==='moon-shell'){crag(b,c.x,0,c.z,c.r*.98,c.r*.94,c.h*.78,46,['#82928c','#69838a','#a3a897'],'#c8c2a4');shell(b,c.x,c.h*.42,c.z,c.r*.87);crag(b,d.x,0,d.z,d.r*.98,d.r*.93,d.h,678,['#9b9b88','#89988c','#748485'],'#bac0a8');for(let k=0;k<3;k++)shell(b,5.51+k*.51,.01,-5.36+k*.22,.52+.29*k);for(let k=0;k<5;k++)arc(b,4,.016,-1.0,3.4+k*.11,2.10+k*.12,-2.70,-1.57,.035,'#a9b4a1',18);}
 else {northSpur(b,c.x,c.z,c.r,c.h);if(!stateful)driftStump(b,d.x,d.z,d.r,d.h);if(id==='morning-moss'){tree(b,plants,-4.25,.0,-5.75,1.02,false,44);rosette(plants,-1.30,.018,-1.83,.18,65);mo.push([-2,.20,3.89]);}
 if(id==='red-maple'){tree(b,plants,4.74,.0,-5.58,1.13,true,38);for(let j=0;j<39;j++){let x=rnd()*13-6.5,z=rnd()*7-3.5,s=.07+rnd()*.10;b.tri([x,.016,z-s],[x+s*.64,.017,z+s*.66],[x-s*.57,.017,z+s*.78],j%4?'#a07e66':'#bd7054');}mo.push([-2.07,.22,3.41]);}
 if(id==='wind-lantern'){folioCrane(b,flags,3.49,-5.99);for(let j=0;j<5;j++){let x=-5+j*2.1,z=-3.65+.12*j;for(let k=0;k<2;k++)ribbon(b,[[x,.014,z+k*.10],[x+.35,.014,z-.07+k*.10],[x+.59,.014,z+.01+k*.10]],.024,'#939e9a');}flags.push({at:[5.32,1.22,-5.21],length:.92,drop:.18,role:'cream'});}}
 const sh=H.shallows,ep=ellipse(sh.x,sh.z,sh.rx,sh.rz,34,71+id.length,.12);b.cap(ep.map(([x,z])=>[sh.x+(x-sh.x)*1.08,sh.z+(z-sh.z)*1.1]),.016,color(pal[1],1.25));wet.cap(ep,.027,'#ffffff');
 // The same measured retreat, reversible from frame one, and inactive reward plinth as the shared physics.
 const ex=H.exit;for(let k of [-1,1]){let xx=ex.x+.22,zz=ex.z+k*.78;beam(b,[xx,0,zz],[xx,.76,zz],.08,.055,'#786a58');lantern(b,g,xx,.74,zz,.30);}signs.push({x:ex.x+.20,y:.65,z:ex.z-.75,text:'return',width:.78});box(b,ex.x+.20,.54,ex.z-.79,.99,.22,.08,'#626e6c','#ad9b80');lights.push([ex.x+.22,.92,ex.z+.78,1.9]);const rw=H.reward;if(!field)drum(b,rw.x,rw.z,[.006,.12],[.36,.31],[[pal[2]]],8,.20,.82);else{flags.push({at:[ex.x+.22,.80,ex.z+.78],length:.47,drop:.13,role:'cream'});}
 const brokenEnd=b.p.length/3;if(stateful)driftStump(b,sd.x,sd.z,sd.r,sd.h);const end=b.p.length/3,land=b.geom();if(stateful)land.setDrawRange(wholeStart,end-wholeStart);
 return {land,openedRange:stateful?{id:sd.id,wholeStart,brokenEnd,end}:undefined,greens:plants.geom(),warm:g.geom(),wet:wet.geom(),hulls:hs,flags,lights,signs,seaY:-2.38,marsh:[sh.x,sh.z],fog:mo,floor:p};
}
