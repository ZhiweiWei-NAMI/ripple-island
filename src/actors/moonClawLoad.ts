/**
 * Moon main encounter, original crabking.blend only. The fixed simulation owns
 * every contact, jump, radius and facing. The two paper forearms are bent, not
 * lengthened. Slam has one ground epicentre, NOT a claw that follows a victim.
 */
import * as T from 'three';
import type {GameState,Pawn,CombatCue} from '../game/contract';
import type {PaperRig} from './PaperRig';
type Side='L'|'R';type Arm={tag:Side,sg:number,top:T.Bone,palm:T.Bone,fixed:T.Bone,tip:T.Vector3,sole:{b:T.Bone,p:T.Vector3[]}[]};
const sat=(x:number)=>Math.max(0,Math.min(1,x)),sm=(x:number)=>(x=sat(x),x*x*(3-2*x));
const xyz=(o:T.Object3D)=>o.getWorldPosition(new T.Vector3()), qworld=(o:T.Object3D)=>o.getWorldQuaternion(new T.Quaternion());
function turnTo(b:T.Bone,from:T.Vector3,to:T.Vector3){
 if(from.lengthSq()<1e-8||to.lengthSq()<1e-8)return;
 const q=new T.Quaternion().setFromUnitVectors(from.normalize(),to.normalize()).multiply(qworld(b));
 b.quaternion.copy(qworld(b.parent!).invert().multiply(q));b.updateWorldMatrix(false,true);
}
// Unscaled two-link chains, preserving the side of the native outward elbow.
function aim(a:Arm,target:T.Vector3,pole:T.Vector3){
 const A=xyz(a.top),B=xyz(a.palm),C=a.fixed.localToWorld(a.tip.clone()),ac=target.clone().sub(A),v=ac.clone().normalize();
 const ab=B.clone().sub(A),bc=C.clone().sub(B),l=ab.length(),m=bc.length(),d=Math.min(l+m-.0005,Math.max(Math.abs(l-m)+.0005,ac.length()));
 const normal=pole.clone().sub(A);normal.addScaledVector(v,-normal.dot(v));if(normal.lengthSq()<1e-8){normal.copy(ab).addScaledVector(v,-ab.dot(v))}normal.normalize();
 const u=(l*l-m*m+d*d)/(2*d),el=A.clone().addScaledVector(v,u).addScaledVector(normal,Math.sqrt(Math.max(0,l*l-u*u)));
 turnTo(a.top,ab,el.clone().sub(A));const ep=xyz(a.palm);turnTo(a.palm,a.fixed.localToWorld(a.tip.clone()).sub(ep),A.addScaledVector(v,d).sub(ep));
}
function underside(a:Arm,save?:T.Vector3){let y=Infinity;for(const z of a.sole){const e=z.b.matrixWorld.elements;for(const p of z.p){const h=e[1]*p.x+e[5]*p.y+e[9]*p.z+e[13];if(h<y){y=h;if(save)save.copy(p).applyMatrix4(z.b.matrixWorld)}}}return y}
function floorStop(a:Arm,floor:number,down=false){const p=new T.Vector3(),base=xyz(a.top);
 for(let i=0;i<3;i++){const y=underside(a,p),d=floor-y;if(Math.abs(d)<.00025||d<0&&!down)return;
  const v=p.sub(base);v.y=0;const span=v.length();if(span<.04)return;
  const axis=new T.Vector3(-v.z,0,v.x).normalize(),delta=Math.max(-.26,Math.min(.26,d/span*1.01));
  const qq=new T.Quaternion().setFromAxisAngle(axis,delta).multiply(qworld(a.top));
  a.top.quaternion.copy(qworld(a.top.parent!).invert().multiply(qq));a.top.updateWorldMatrix(false,true)
 }}
export class MoonClawLoad{
 private arms:Arm[]=[];private prev=new Map<T.Bone,T.Quaternion>();private ep=-1;private land=-999;private marker:T.Object3D;private markerRest:T.Vector3;
 private sweep:CombatCue|null=null;private pressure:null|{tick:number,p:T.Vector3,n:T.Vector3,press:boolean,sg:number,seq:number,accepted?:boolean}=null;
 constructor(private r:PaperRig,id:string){
  this.marker=r.named['moss.foe.'+id+'.strike'];this.markerRest=this.marker.position.clone();
  const pos=r.skin.geometry.getAttribute('position'),ix=r.skin.geometry.getAttribute('skinIndex'),w=r.skin.geometry.getAttribute('skinWeight');
  for(const tag of ['L','R']as const){const sg=tag==='R'?1:-1,names=['arm.','palm.','jaw.fixed.','jaw.moving.'].map(s=>s+tag);
    const sets=names.map(n=>{const i=r.index[n],seen=new Set<string>(),p:T.Vector3[]=[],base=new T.Vector3(...r.station[n]);for(let j=0;j<pos.count;j++){if(ix.getX(j)!==i||w.getX(j)<.999)continue;const v=new T.Vector3().fromBufferAttribute(pos,j).sub(base),key=v.toArray().join('/');if(!seen.has(key)){seen.add(key);p.push(v)}}return{b:r.b[n],p}});
    const f=sets[2];const tip=f.p.reduce((a,b)=>b.z>a.z?b:a).clone();
    this.arms.push({tag,sg,top:sets[0].b,palm:sets[1].b,fixed:f.b,tip,sole:sets});
  }
 }
 rewind(){for(const[b,q]of this.prev)b.quaternion.copy(q);this.prev.clear();this.marker.position.copy(this.markerRest)}
 private local(x:number,y:number,z:number,foot:Pawn,yaw:number){const co=Math.cos(yaw),si=Math.sin(yaw);return new T.Vector3(foot.x+co*x+si*z,foot.y+y,foot.z-si*x+co*z)}
 apply(s:GameState,p:Pawn){
  if(s.boss!==p||p.id!=='crab-king'||s.journey?.island!=='moon-shell'||s.journey.region!=='arena'||s.journey.encounter!=='boss')return;
  if(this.ep!==s.epoch){this.ep=s.epoch;this.land=-999;this.sweep=null;this.pressure=null}
  const ph=p.phase,u=p.progress,age=p.phaseT,now=s.tick,c=s.cue;
  if(c?.kind==='sweep')this.sweep=c;
  // A real hit may have happened between two on-screen frames. Recover the genuine
  // current downswing from the simulator journal; don't invent a landing when no such event exists.
  const recent=s.events.filter(e=>e.epoch===s.epoch&&now>=e.tick&&now-e.tick<=24);
  for(const e of recent){if(e.kind==='slam'&&e.source==='boss'&&e.target==='world'&&(c?.kind==='slam'||ph==='recover')&&e.tick>this.land)this.land=e.tick}
  const groundedImpact=now-this.land, inSlam=s.bossMove==='slam'&&(ph==='windup'||ph==='active'||ph==='recover'&&groundedImpact<=22);
  const sw=this.sweep,inSweep=sw&&s.bossMove==='sweep'&&(ph==='windup'||ph==='active'||ph==='recover'&&age<=8);
  if(!inSlam&&!inSweep)return;
  const yaw=c?.yaw??(inSweep?sw!.yaw:p.attackYaw),sign=p.variant?1:-1;
  const local=(x:number,y:number,z:number)=>this.local(x,y,z,p,yaw);
  const primary:Side=(sign>0?'L':'R');let selected:Arm|null=null;
  if(inSweep&&ph==='active'){
    for(const e of recent){if(this.pressure?.tick===e.tick||now-e.tick>6||age-(now-e.tick)<(sw.activeFirst??4)||age-(now-e.tick)>(sw.activeLast??12)||!((e.kind==='hurt'&&e.source==='boss'&&e.target==='hero'&&!e.sourceId&&Math.abs(e.y-.95)<.001)||(e.kind==='block'&&e.source==='hero'&&e.target==='boss'&&Math.abs(e.y-.98)<.001)))continue;
      const dx=e.x-p.x,dz=e.z-p.z;const side=dx*Math.cos(yaw)-dz*Math.sin(yaw);
      this.pressure={tick:e.tick,p:new T.Vector3(e.x,e.y,e.z),n:new T.Vector3(e.nx,0,e.nz).normalize(),press:e.kind==='hurt',sg:Math.abs(side)<.14?(age-(now-e.tick)<=8?-sign:sign):Math.sign(side),seq:p.actionId}
    }
  }
  this.r.world.updateMatrixWorld(true);
  for(const a of this.arms){
    this.prev.set(a.top,a.top.quaternion.clone());this.prev.set(a.palm,a.palm.quaternion.clone());
    const pole=local(a.sg*1.35,.70,.02);
    let weight=1;
    if(inSlam){
      // Keep the native, outward claw that was the strongest original read. No new takeoff,
      // no inside re-grip. Pitch the same native arm only through its last four descending ticks:
      // the original outer paper face should reach the dune rather than hang 16–23 cm over it.
      const end=c?.activeFirst??18,baseY=underside(a);
      if(ph==='active'&&groundedImpact>22&&age>=end-4){
        const clear=.035+.036*Math.max(0,end-age-1);floorStop(a,Math.max(p.y+.008,Math.min(baseY,p.y+clear)),true);
      }else if(groundedImpact>=0&&groundedImpact<=18&&(ph==='active'||ph==='recover')){
        const mix=1-sm((groundedImpact-4)/14),to=Math.max(p.y+.008,baseY+(p.y+.012-baseY)*mix);
        floorStop(a,to,true)
      }
    }else if(sw){
      const q=ph==='windup'?0:ph==='recover'?1:sat((age-sw.activeFirst!+.65)/(sw.activeLast!-sw.activeFirst!));
      const mine=a.tag===primary,slide=mine?sat(q/.53):sat((q-.47)/.53);
      // The near lip, not the centre of a sharp zero-width ray, crosses the charged sector.
      // The first outer finger is already moving through the original .28-radian sweep thickness;
      // never anticipate the victim or a future hit. The opposite claw remains on its own half.
      const physicalQ=sat((age-sw.activeFirst!)/(sw.activeLast!-sw.activeFirst!));
      const edgeLead=.28*sm((age-sw.activeFirst!+3)/3);
      const nearTheta=ph==='active'?Math.max(0,sw.halfAngle*(1-2*physicalQ)-edgeLead):sw.halfAngle*(1-slide);
      const theta=mine?-sign*nearTheta:sign*sw.halfAngle*slide;
      const rad=1.39-.07*Math.abs(Math.sin(theta)),reach=local(Math.sin(theta)*rad,.91+.065*Math.sin(Math.PI*slide),Math.cos(theta)*rad);
      let goal:T.Vector3;
      if(mine){
        // Leave the first pincer forward while the far one takes the remainder of the sector;
        // previously a size cutoff snapped the genuine contacting wrist a metre backwards.
        const rest=local(a.sg*.43,.76,1.08);
        goal=reach.lerp(rest,sm((q-.47)/.50));
      }else{
        const coiled=local(a.sg*.68,.91,.86);
        goal=coiled.lerp(reach,sm(q/.54));
      }
      const hit=this.pressure;
      if(ph==='active'&&hit&&hit.seq===p.actionId&&now-hit.tick<=7&&hit.sg===a.sg){
        if(hit.accepted===undefined){
          const A=xyz(a.top),B=xyz(a.palm),C=a.fixed.localToWorld(a.tip.clone());
          hit.accepted=A.distanceTo(hit.p)<=A.distanceTo(B)+B.distanceTo(C)+.035 && goal.distanceTo(hit.p)<.55;
        }
        if(hit.accepted){
          const stroke=hit.p.clone();
          // The mathematical event is on the skin of the moving capsule, not the child's coat.
          // Settle this paper edge forward 55 mm and down 12 mm on real close body impact.
          // A guard stops at its own original contact; a missed/remote sweep never gets this stroke.
          if(hit.press){stroke.addScaledVector(hit.n,.055);stroke.y-=.012}
          goal.lerp(stroke,1-sm((now-hit.tick)/7));
        }
      }
      weight=ph==='windup'?sm(u/.7):ph==='recover'?1-sm(age/12):1;aim(a,goal,pole);
      if((q<.50&&mine)||(q>=.50&&!mine))selected=a;
    }
    if(weight<1){a.top.quaternion.slerp(this.prev.get(a.top)!,1-weight);a.palm.quaternion.slerp(this.prev.get(a.palm)!,1-weight);a.top.updateWorldMatrix(true,true)}
    if(inSweep)floorStop(a,p.y+.008);
  }
  if(inSweep&&ph==='active'&&selected){const point=selected.fixed.localToWorld(selected.tip.clone());this.marker.position.copy(this.marker.parent!.worldToLocal(point))}
 }
}
