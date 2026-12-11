import {mapleSugarAt} from "./world-data/maple-sugar.ts";
// Single geometry authority for playable island land, harbours, sea collision, landmarks, wind.
// All values are in the same world-metre XZ plane, including every vessel position and thermal.
import {ISLAND_IDS,type IslandId} from './contract.ts';
import {mapleBoardAt} from './world-data/maple-footbridge.ts';
import {NORMALIZED} from './world-data/normalized.ts';
import {thresholdFeet} from './world-data/bell-threshold.ts';
import {SAND_RACK} from './world-data/wind-sand-rack.ts';
import {WIND_SIGN} from './world-data/wind-sign.ts';
import {WIND_REST,windBenchBlocks} from './world-data/wind-rest.ts';
import {MAPLE_SPRING_BASIN,MAPLE_SPRING_REST} from './world-data/maple-spring-rest.ts';
export type WorldPoint={x:number;z:number};
export type SiteKind='skirmish'|'dock'|'boss'|'rest'|'resource'|'trade'|'puzzle'|'chest'|'updraft'|'lighthouse'|'postcard'|'ring'|'sign';
export interface WorldSite extends WorldPoint{id:string;kind:SiteKind;label:string;reach:number;order?:number}
export interface Room {id:string;label:string;at:WorldPoint;r:number;formal:boolean;arena:boolean;dungeon:boolean;type:string}
export interface Route {id:string;a:string;b:string;kind:string;r:number;points:WorldPoint[]}
export interface IslandSpace{id:IslandId;title:string;center:WorldPoint;dock:{land:WorldPoint;water:WorldPoint;yaw:number};sites:WorldSite[];colliders:{x:number;z:number;r:number;h:number}[];rooms:Room[];routes:Route[];landmarks:{id:string;at:WorldPoint;room:string}[];weather:string;palette:string[];resourceName:string;bossName:string;bounds:{minX:number;maxX:number;minZ:number;maxZ:number}}
export const OCEAN_Y=-.68;
export const SEA_BOUNDS={minX:-42,maxX:100,minZ:-108,maxZ:29} as const;
export const dist=(a:WorldPoint,b:WorldPoint)=>Math.hypot(a.x-b.x,a.z-b.z);
const seg=(p:WorldPoint,a:WorldPoint,b:WorldPoint)=>{let dx=b.x-a.x,dz=b.z-a.z,t=Math.min(1,Math.max(0,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1)));return Math.hypot(p.x-a.x-t*dx,p.z-a.z-t*dz)};
export const routeDistance=(p:WorldPoint,r:Route)=>{let d=1e5;for(let i=1;i<r.points.length;i++)d=Math.min(d,seg(p,r.points[i-1],r.points[i]));return d;};
export function signedLand(a:IslandSpace,p:WorldPoint){let d=Infinity;for(let k of a.rooms)if(!k.arena)d=Math.min(d,dist(k.at,p)-k.r);for(let k of a.routes)d=Math.min(d,routeDistance(p,k)-k.r);return d;}
const calcBounds=(a:IslandSpace)=>{let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;const add=(p:WorldPoint,r:number)=>{minX=Math.min(minX,p.x-r);maxX=Math.max(p.x+r,maxX);minZ=Math.min(minZ,p.z-r);maxZ=Math.max(maxZ,p.z+r)};a.rooms.filter(k=>!k.arena).forEach(r=>add(r.at,r.r));a.routes.forEach(r=>r.points.forEach(p=>add(p,r.r)));return {minX,maxX,minZ,maxZ}};
export type ShoreProp='tree'|'shell'|'temple'|'mill'|'arch';
export const ROOM_PROPS:Partial<Record<IslandId,[string,ShoreProp,number][]>>={
 'morning-moss':[['grove','tree',1.20],['mist','tree',.86],['dock','temple',1.03]],
 'moon-shell':[['echo-cave','shell',1.55],['shell-terrace','shell',1.04],['market','shell',1.26]],
 'purple-bell':[['middle-forge','arch',1.07]],
 'red-maple':[['maze','tree',1.21],['pavilion','temple',1.33],['spring','tree',1.10]],
 'wind-lantern':[['village','mill',1.27],['headwind','mill',.89],['workshop','temple',1.13]]};
// A replacement model and its foot collision get the same metre anchor. Upper cloth and canopy are passable, not a full bounding cylinder.
export const propAnchor=(r:Room)=>({x:r.at.x-r.r*.38+(r.id==='mist'?.78:0),z:r.at.z-r.r*.70});
export const towerAnchor=(s:WorldPoint)=>({x:s.x-1.36,z:s.z-.70});
function propFeet(a:IslandSpace){
 const put=(x:number,z:number,r:number,h:number)=>a.colliders.push({x,z,r,h});
 for(const [room,k,v] of ROOM_PROPS[a.id]??[]){let rr=a.rooms.find(q=>q.id===room);if(!rr)continue;let p=propAnchor(rr),f=(dx:number,dz:number,r:number,h:number)=>put(p.x+dx*v,p.z+dz*v,r*v,h*v);
  if(k==='tree'){f(0,0,.094,.83);f(-.75,.26,.065,.55);}
  if(k==='mill')f(0,0,.39,1.38);
  if(k==='arch'){for(const side of [-1,1])f(side*.62,0,.213,1.10);}
  if(k==='temple'){f(-.80,.22,.046,1.23);f(.64,.13,.046,1.23);}
  if(k==='shell'){for(const side of [-1,0,1])f(side*.55,-.11,.157,side===0?.88:.69);}
 }
 if(a.id==='lighthouse-center'){let s=a.sites.find(x=>x.kind==='lighthouse')!; // The original point lay *inside* the foot plinth; expose its reachable face, without moving the tower.
  s.x+=.53;s.z+=.28;const t=towerAnchor(s);put(t.x,t.z,1.104,.459);put(t.x,t.z,.86,2.83);}
 for(const s of a.sites){if(s.kind==='trade'){const v=.85;for(const i of [-1,1])for(const j of [-1,1])put(s.x-.20+i*.56*v,s.z-.59+j*.33*v,.033,.85);for(const i of [-1,0,1])put(s.x-.20+i*.253,s.z-.461,.092,.40);}}
}
function build(id:IslandId):IslandSpace{
 const raw=NORMALIZED[id],a={...raw,id,rooms:raw.rooms.map(r=>({...r,at:{...r.at}})),routes:raw.routes.map(r=>({...r,points:r.points.map(p=>({...p}))})),sites:raw.sites.map(r=>({...r})) as WorldSite[],colliders:[],dock:{land:{x:0,z:0},water:{x:0,z:0},yaw:0},bounds:{minX:0,maxX:0,minZ:0,maxZ:0}} as IslandSpace;
 const {at,dir}=raw.quaySeed,off=(s:number)=>({x:at.x+dir.x*s,z:at.z+dir.z*s});let reach=0;while(signedLand(a,off(reach))<.05&&reach<20)reach+=.05;
 const toe=off(reach+1.44),land=off(reach+1.21),water=off(reach+2.83);a.routes.push({id:'timber-pier',a:a.rooms[0].id,b:'dock',kind:'pier',r:.68,points:[off(Math.max(-.48,reach-1.19)),toe]});a.dock={land,water,yaw:Math.atan2(dir.x,dir.z)};a.sites.unshift({id:'dock',kind:'dock',label:'泊船木栈',...land,reach:1.04});
 // Align outlying historical sight pins onto the walkable pad edge, never letting a real site demand a swim.
 for(let s of a.sites){if(signedLand(a,s)<=-.36)continue;let best:WorldPoint|undefined,bd=Infinity;for(let r of a.routes){for(const p of r.points){let z=dist(s,p);if(z<bd){best=p;bd=z}}}for(let q of a.rooms){if(q.arena)continue;let z=dist(s,q.at);if(z<bd){best=q.at;bd=z}}if(best){let ox=s.x,oz=s.z;for(let j=1;j<=32;j++){let t=j/32;s.x=ox+(best.x-ox)*t;s.z=oz+(best.z-oz)*t;if(signedLand(a,s)<=-.38)break;}}}
 // Same sugar-bridge landmark and coordinates. Name the mechanism that a real hit can ignite.
 if(id==='red-maple'){
  a.sites.find(s=>s.kind==='puzzle')!.label='余烬灯盆';
  const q=a.sites.find(s=>s.kind==='rest')!;
  q.x=MAPLE_SPRING_REST.x;q.z=MAPLE_SPRING_REST.z;q.reach=MAPLE_SPRING_REST.reach;q.label=MAPLE_SPRING_REST.label;
  a.colliders.push(MAPLE_SPRING_BASIN);
 }
 if(id==='purple-bell'){
  a.colliders.push(...thresholdFeet);
  const pin=a.landmarks.find(l=>l.id===WIND_SIGN.id&&l.room===WIND_SIGN.room)!;
  a.sites.push({id:pin.id,kind:'sign',...pin.at,label:WIND_SIGN.label,reach:WIND_SIGN.reach});
  // A single offset stake, not a collision disc across the walking/reading point.
  a.colliders.push({x:pin.at.x+WIND_SIGN.postX,z:pin.at.z+WIND_SIGN.postZ,r:.065,h:1.32});
 }
 if(id==='wind-lantern'){
  a.sites.find(q=>q.kind==='rest')!.z+=WIND_REST.frontShift;
  const s=a.sites.find(q=>q.kind==='resource')!;for(const dx of SAND_RACK.feet)a.colliders.push({x:s.x+SAND_RACK.x+Math.cos(SAND_RACK.yaw)*dx,z:s.z+SAND_RACK.z-Math.sin(SAND_RACK.yaw)*dx,r:SAND_RACK.radius,h:.40+SAND_RACK.lift});}
 propFeet(a);a.bounds=calcBounds(a);return a;
}
export const ARCHIPELAGO=Object.fromEntries(ISLAND_IDS.map(id=>[id,build(id)])) as Record<IslandId,IslandSpace>;
export const ISLAND_ORDER=[...ISLAND_IDS];
const WIND_BENCH_SITE=ARCHIPELAGO['wind-lantern'].sites.find(q=>q.kind==='rest')!;
/** Both buoy roots are placed from the actual berth axis; ±1 is the two shoulders of its safe mouth. */
export function mooringEye(id:IslandId,side:-1|1):WorldPoint{let b=ARCHIPELAGO[id].dock;return{x:b.water.x+Math.cos(b.yaw)*1.21*side,z:b.water.z-Math.sin(b.yaw)*1.21*side};}

export function islandAt(p:WorldPoint):IslandId|null{for(let id of ISLAND_IDS){let a=ARCHIPELAGO[id],b=a.bounds;if(p.x>=b.minX&&p.x<=b.maxX&&p.z>=b.minZ&&p.z<=b.maxZ&&signedLand(a,p)<=0)return id;}return null;}
// Morning Moss waterfall paper-fog curtain: upstream puzzle swing spot stays open, while the narrow gorge
// doorway and downstream cove chamber remain physically sealed until wind slash clears puzzle:morning-moss.
const mossIsland=ARCHIPELAGO['morning-moss'],mossSpur=mossIsland.routes.find(r=>r.id==='mist-cove')!,fga=mossSpur.points[1],fgb=mossSpur.points[2],fgl=dist(fga,fgb),fgf={x:(fgb.x-fga.x)/fgl,z:(fgb.z-fga.z)/fgl},fgs={x:fgf.z,z:-fgf.x},fgc={x:fga.x+(fgb.x-fga.x)*.90,z:fga.z+(fgb.z-fga.z)*.90};
const fgAt=(n:number,side=0):WorldPoint=>({x:fgc.x+fgf.x*n+fgs.x*side,z:fgc.z+fgf.z*n+fgs.z*side});
const fgTail:Route={...mossSpur,points:[fgc,...mossSpur.points.slice(2)]},fgVault=mossIsland.rooms.find(r=>r.id==='cove')!;
export const MOSS_FOG_GATE={label:'瀑布密室·瀑帘纸雾',center:fgc,forward:fgf,side:fgs,halfWidth:mossSpur.r+.08,halfDepth:.105,outside:fgAt(-1.05),inside:fgAt(.75),safeReturn:fgAt(-1.12),room:'cove',flag:'puzzle:morning-moss'} as const;
export const mossFogOpen=(flags:readonly string[]=[])=>flags.includes(MOSS_FOG_GATE.flag);
export function mossFogBlocks(p:WorldPoint,r=.32,flags:readonly string[]=[]){
 if(mossFogOpen(flags))return false;
 const x=p.x-fgc.x,z=p.z-fgc.z,along=x*fgf.x+z*fgf.z,side=Math.abs(x*fgs.x+z*fgs.z);
 if(along<-MOSS_FOG_GATE.halfDepth-r)return false;
 return (along<.46+r&&side<=MOSS_FOG_GATE.halfWidth+r)||routeDistance(p,fgTail)<=mossSpur.r+r+.02||dist(p,fgVault.at)<=fgVault.r+r+.025;
}
// The sluice is the only entrance to this optional dead end. Coordinate source is the actual secret spur; the normal coast and boss route are separate.
const moonSpur=ARCHIPELAGO['moon-shell'].routes.find(r=>r.id==='echo-cave--secret')!,ma=moonSpur.points[1],mb=moonSpur.points[2],mglen=dist(ma,mb),mf={x:(mb.x-ma.x)/mglen,z:(mb.z-ma.z)/mglen},ms={x:mf.z,z:-mf.x},mc={x:ma.x+(mb.x-ma.x)*.8,z:ma.z+(mb.z-ma.z)*.8};
const mAt=(v:number,s=0):WorldPoint=>({x:mc.x+mf.x*v+ms.x*s,z:mc.z+mf.z*v+ms.z*s});
export const MOON_TIDE_GATE={label:'回音贝洞·落潮吊桥',center:mc,forward:mf,side:ms,halfWidth:moonSpur.r+.094,halfDepth:.122,outside:mAt(-1.19),inside:mAt(.92),safeReturn:mAt(-1.22),room:'secret'} as const;
export const moonPassOpen=(flags:readonly string[]=[])=>flags.includes('puzzle:moon-shell');
export function moonGateBlocks(p:WorldPoint,r=.32,flags:readonly string[]=[]){if(moonPassOpen(flags))return false;const dx=p.x-mc.x,dz=p.z-mc.z,f=dx*mf.x+dz*mf.z,side=Math.abs(dx*ms.x+dz*ms.z);return f>=-MOON_TIDE_GATE.halfDepth-r&&f<=3.55+r&&side<=1.56+r;}
// SC-W05. This dead end bends to the east; restrict only its neck and downstream land.
// The red bridge, pavilion, free dry coast and arena do NOT depend on the lantern or map flag.
const vIsland=ARCHIPELAGO['red-maple'],vSpur=vIsland.routes.find(r=>r.id==='pavilion--secret')!,va=vSpur.points[0],vb=vSpur.points[1],vl=dist(va,vb),vf={x:(vb.x-va.x)/vl,z:(vb.z-va.z)/vl},vs={x:vf.z,z:-vf.x},vc={x:va.x+(vb.x-va.x)*.81,z:va.z+(vb.z-va.z)*.81};
const vAt=(n:number,side=0):WorldPoint=>({x:vc.x+vf.x*n+vs.x*side,z:vc.z+vf.z*n+vs.z*side});
const vTail:Route={...vSpur,points:[vc,...vSpur.points.slice(1)]},vVault=vIsland.rooms.find(r=>r.id==='secret')!;
export const RED_VINE_GATE={label:'枫亭·卷叶藤岔',center:vc,forward:vf,side:vs,halfWidth:vSpur.r+.062,halfDepth:.105,outside:vAt(-1.08),inside:vAt(.53),safeReturn:vAt(-1.15),room:'secret',flag:'puzzle:red-maple'} as const;
export const redVineOpen=(flags:readonly string[]=[])=>flags.includes(RED_VINE_GATE.flag);
export function redVineBlocks(p:WorldPoint,r=.32,flags:readonly string[]=[]){if(redVineOpen(flags))return false;const x=p.x-vc.x,z=p.z-vc.z,along=x*vf.x+z*vf.z,side=Math.abs(x*vs.x+z*vs.z);if(along<-.105-r)return false;return (along<.42+r&&side<=RED_VINE_GATE.halfWidth+r)||routeDistance(p,vTail)<=vSpur.r+r+.02||dist(p,vVault.at)<=vVault.r+r+.025;}

// The stairwell is a single 0.83m-radius dry spur. The sill follows its middle segment,
 // past the runway fork, before the HUD's threshold. Its downstream footprint is the
 // original stair and room, not a bounding rectangle across neighboring land.
const ws=ARCHIPELAGO['wind-lantern'].routes.find(r=>r.id==='headwind--secret')!,wa=ws.points[1],wb=ws.points[2],wl=dist(wa,wb),wf={x:(wb.x-wa.x)/wl,z:(wb.z-wa.z)/wl},wc={x:wa.x+.14*wf.x,z:wa.z+.14*wf.z},wtail={...ws,points:[wc,...ws.points.slice(2)]},wvault=ARCHIPELAGO['wind-lantern'].rooms.find(r=>r.id==='secret')!;
export const WIND_STAIR_GATE={center:wc,forward:wf,halfWidth:ws.r+.08,label:'千灯梯小储室',flag:'puzzle:wind-lantern',safeReturn:{x:wc.x-.80*wf.x-.47*wf.z,z:wc.z-.80*wf.z+.47*wf.x}};
export function windStairBlocks(p:WorldPoint,r=.32,flags:readonly string[]=[]){
 if(flags.includes(WIND_STAIR_GATE.flag))return false;
 const dx=p.x-wc.x,dz=p.z-wc.z,along=dx*wf.x+dz*wf.z;
 return along>=-.09-r&&(Math.abs(along)<=.09+r&&Math.abs(dx*wf.z-dz*wf.x)<=WIND_STAIR_GATE.halfWidth+r||routeDistance(p,wtail)<=ws.r+r+.02||dist(p,wvault.at)<=wvault.r+r+.02);
}
/** Closed optional land latches only. Consumers verify that the old point is legal with JUST this
 * real flag enabled before restoring a prior save. This report never mutates flags or rewards. */
export function closedVaultAt(id:IslandId,p:WorldPoint,r=.32,flags:readonly string[]=[]):{unlockFlag:string;safeReturn:WorldPoint;label:string}|null{
 if(id==='morning-moss'&&mossFogBlocks(p,r,flags))return{unlockFlag:MOSS_FOG_GATE.flag,safeReturn:MOSS_FOG_GATE.safeReturn,label:MOSS_FOG_GATE.label};
 if(id==='wind-lantern'&&windStairBlocks(p,r,flags))return{unlockFlag:WIND_STAIR_GATE.flag,safeReturn:WIND_STAIR_GATE.safeReturn,label:WIND_STAIR_GATE.label};
 if(id==='moon-shell'&&moonGateBlocks(p,r,flags))return{unlockFlag:'puzzle:moon-shell',safeReturn:MOON_TIDE_GATE.safeReturn,label:MOON_TIDE_GATE.label};
 if(id==='red-maple'&&redVineBlocks(p,r,flags))return{unlockFlag:RED_VINE_GATE.flag,safeReturn:RED_VINE_GATE.safeReturn,label:RED_VINE_GATE.label};
 return null;
}
// The dry lead-in passed under the bell-shell stall's feet. Re-lay only
// that approach and join at the old fifth plank seam. The suspended deck
// and its original corridor crossing stay in the same place.
const foldOldApron={x:39.20,z:-80.10},foldKnee={x:37.08,z:-77.41};
const foldApronSeam={x:foldOldApron.x+(foldKnee.x-foldOldApron.x)*5/11,z:foldOldApron.z+(foldKnee.z-foldOldApron.z)*5/11};
export const PURPLE_SHORTCUT:Route={id:'folded-resonance-crossing',a:'echo-wing',b:'resonance',kind:'break-bridge',r:.88,points:[{x:38.04,z:-80.07},foldApronSeam,foldKnee,{x:35.41,z:-74.72},{x:32.947,z:-69.538}]};
export function walkable(id:IslandId,p:WorldPoint,radius=.32,flags:readonly string[]=[]){if(id==='morning-moss'&&mossFogBlocks(p,radius,flags)||id==='wind-lantern'&&(windStairBlocks(p,radius,flags)||windBenchBlocks(WIND_BENCH_SITE,p,radius))||id==='moon-shell'&&moonGateBlocks(p,radius,flags)||id==='red-maple'&&redVineBlocks(p,radius,flags))return false;let a=ARCHIPELAGO[id],d=a?signedLand(a,p):Infinity;if(id==='purple-bell'&&flags.includes('purple-wall-open'))d=Math.min(d,routeDistance(p,PURPLE_SHORTCUT)-PURPLE_SHORTCUT.r);return !!a&&Number.isFinite(p.x+p.z)&&d<=-Math.max(0,radius)+.004&&a.colliders.every(c=>Math.hypot(p.x-c.x,p.z-c.z)>=radius+c.r);}
/** The only migration for a diary standing in the formerly open A088 footprint.
 * Verify the entire original Red Maple load-floor test, without this one collider. */
export function oldMapleSpringStandingPoint(p:WorldPoint,flags:readonly string[]):boolean{
 const a=ARCHIPELAGO['red-maple'],old=.28;
 return Number.isFinite(p.x+p.z) && dist(p,MAPLE_SPRING_BASIN)<MAPLE_SPRING_BASIN.r+.32 &&
  !redVineBlocks(p,old,flags) && signedLand(a,p)<=-old+.004 &&
  a.colliders.every(c=>c===MAPLE_SPRING_BASIN || dist(p,c)>=old+c.r);
}
export function sailable(p:WorldPoint,radius=.45){if(!Number.isFinite(p.x+p.z)||p.x<SEA_BOUNDS.minX+radius||p.x>SEA_BOUNDS.maxX-radius||p.z<SEA_BOUNDS.minZ+radius||p.z>SEA_BOUNDS.maxZ-radius)return false;
 for(let id of ISLAND_IDS){let a=ARCHIPELAGO[id],b=a.bounds;if(p.x<b.minX-radius||p.x>b.maxX+radius||p.z<b.minZ-radius||p.z>b.maxZ+radius)continue;if(signedLand(a,p)<radius)return false;}return SEA_REEFS.every(r=>dist(p,r)>=r.r+radius);}
export const SEA_REEFS=[{x:-18.6,z:-21.1,r:1.05},{x:42.2,z:-69.9,r:1.19},{x:52.9,z:4.6,r:.85}];
export function roomInfo(id:IslandId,p:WorldPoint){let a=ARCHIPELAGO[id],best=a.rooms[0],bd=Infinity;for(let r of a.rooms){if(r.arena)continue;let d=dist(r.at,p)-Math.min(.95,r.r*.24);if(d<bd){bd=d;best=r}}return best;}
export function roomAt(id:IslandId,p:WorldPoint):string{let r=roomInfo(id,p);if(id==='morning-moss'&&r.id==='cove'&&(p.x-fgc.x)*fgf.x+(p.z-fgc.z)*fgf.z<MOSS_FOG_GATE.halfDepth)return mossIsland.rooms.find(q=>q.id==='mist')!.label;if(id==='red-maple'&&r.id==='secret'&&(p.x-vc.x)*vf.x+(p.z-vc.z)*vf.z<RED_VINE_GATE.halfDepth)return vIsland.rooms.find(q=>q.id==='pavilion')!.label;if(id==='moon-shell'&&r.id==='secret'&&(p.x-mc.x)*mf.x+(p.z-mc.z)*mf.z<MOON_TIDE_GATE.halfDepth)return ARCHIPELAGO[id].rooms.find(q=>q.id==='echo-cave')!.label;return r.label;}
export function siteOf(id:IslandId,kind:SiteKind){return ARCHIPELAGO[id].sites.find(s=>s.kind===kind);}
export function surfaceAt(id:IslandId,p:WorldPoint,flags:readonly string[]=[]):'earth'|'stone'|'timber'|'sugar'|'shallows'|'wind'|'updraft'{let a=ARCHIPELAGO[id];let dock=a.routes[a.routes.length-1];if(dock.kind==='pier'&&routeDistance(p,dock)<dock.r+.06)return'timber';let s=siteOf(id,'updraft');if(s&&dist(s,p)<1.13)return'updraft';let puzzle=siteOf(id,'puzzle');if(id==='moon-shell'&&puzzle&&dist(p,puzzle)<1.55&&!moonPassOpen(flags))return'shallows';if(id==='red-maple'&&flags.includes('sugar:red-maple')&&(mapleSugarAt(p)||puzzle&&dist(p,puzzle)<1.27))return'sugar';if(id==='red-maple'&&mapleBoardAt(p))return'timber';let r=roomInfo(id,p);if(id==='wind-lantern'&&r.id==='headwind')return'wind';if(id==='purple-bell'||id==='lighthouse-center'||r.id==='echo-cave')return'stone';return'earth';}
const ease=(p:WorldPoint,c:WorldPoint,r:number)=>{let t=Math.min(1,Math.max(0,1-dist(p,c)/r));return t*t*(3-2*t)};
export function groundHeight(id:IslandId,p:WorldPoint):number{let a=ARCHIPELAGO[id];if(dist(p,a.dock.land)<1.30)return .035;let result=0;for(let r of a.rooms){if(r.arena)continue;let h=r.id==='runway'?.76:r.id==='deck'?.65:r.id==='pavilion'?.49:r.id==='shell-terrace'?.48:r.id==='terrace'?.46:r.dungeon?.15:r.id==='mist'?.16:r.id==='maze'?.18:0;if(h)result+=h*ease(p,r.at,r.r+2.3);}return Math.min(.85,result);}
const W=ARCHIPELAGO['wind-lantern'],C=ARCHIPELAGO['lighthouse-center'],L=W.sites.find(s=>s.kind==='updraft')!,R=C.sites.find(s=>s.kind==='updraft')!;
export const GLIDE_RINGS:WorldSite[]=[.30,.54,.76].map((t,i)=>({id:'sea-thermal-'+(i+1),label:'回风气流环 '+(i+1),kind:'ring',x:L.x+(R.x-L.x)*t+.48*Math.sin(2.5*i),z:L.z+(R.z-L.z)*t-.53*Math.sin(i),order:i+1,reach:1.90}));W.sites.push(...GLIDE_RINGS);
export const WORLD_ROUTE_EXAMPLES=ISLAND_IDS.map(id=>({id,harbour:ARCHIPELAGO[id].dock,main:ARCHIPELAGO[id].routes.filter(c=>c.kind==='loop').map(c=>c.id),optionalGate:siteOf(id,'boss')??null}));
