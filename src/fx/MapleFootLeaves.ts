import * as T from "three";
import type { GameState } from "../game/contract.ts";
import { hasGroundSprint } from "../game/sprint-observation.ts";
import { surfaceAt } from "../islands/world.ts";
import { MAPLE_DECK, MAPLE_PAPER, touchedMapleLeaf } from "../islands/world-data/maple-footbridge.ts";
import { Paper } from "../scene/paperGeometry.ts";
import { mapleLeaf } from "../scene/mapleBridgePaper.ts";
import type { SprintFootfalls } from "./SprintDust.ts";

const N=12;
const blank=()=>({born:-1000,life:1,x:0,z:0,dx:0,dz:0,spin:0,scale:0,h:0,ink:0,hand:1});
/** The same propagated heel contacts as ordinary sprint dust. Unlike field dust or weather,
 * these flutter only if that shoe overlaps actual red/gold leaves embedded on these boards. */
export class MapleFootLeaves {
  readonly mesh:T.InstancedMesh<T.BufferGeometry,T.MeshBasicMaterial>;
  private readonly bank=Array.from({length:N},blank);
  private readonly axes=new T.Object3D();
  private readonly colors=MAPLE_PAPER.map(c=>new T.Color(c));
  private readonly motion=typeof matchMedia==="function"?matchMedia("(prefers-reduced-motion: reduce)"):undefined;
  private epoch=-1; private tick=-1; private cursor=0;
  constructor(private quiet?:boolean) {
    const b=new Paper(); mapleLeaf(b,0,0,0,1,0,"#ffffff","#d5b7a7","#fff0c3");
    this.mesh=new T.InstancedMesh(b.geom(),new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false}),N);
    this.mesh.name="maple.bridge.heel-cuttings";this.mesh.count=0;this.mesh.visible=false;
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);this.mesh.frustumCulled=false;
  }
  private clear(){this.mesh.visible=false;this.mesh.count=0;for(const p of this.bank)p.born=-1000;}
  sync(s:GameState,feet:SprintFootfalls|null) {
    const j=s.journey,h=s.hero;
    if(this.epoch!==s.epoch){this.clear();this.epoch=s.epoch;this.tick=s.tick;return;}
    if(s.tick===this.tick)return;this.tick=s.tick;
    if(!j||j.island!=="red-maple"||j.travel!=="foot"||j.region!=="land"||j.transition||s.mode!=="approach"){
      if(this.mesh.count)this.clear();return;
    }
    const quiet=this.quiet??this.motion?.matches??false;
    if(feet&&feet.epoch===s.epoch&&feet.tick===s.tick&&hasGroundSprint(s)) {
      for(let i=0;i<2;i++){
        if(!(feet.mask&(1<<i)))continue;
        const heel=feet.points[i],leaf=touchedMapleLeaf(heel);
        if(!leaf||Math.abs(heel.y-MAPLE_DECK.y)>.115||surfaceAt("red-maple",heel,j.flags)!=="timber")continue;
        const vx=h.vx/h.speed,vz=h.vz/h.speed,side=i?-1:1;
        for(let k=0;k<(quiet?1:3);k++){
          const p=this.bank[this.cursor++%N],cross=side*[.13,-.11,.24][k],aft=[.20,.37,.17][k];
          // In the ground litter at birth; the boot supplies backward and sideways momentum.
          p.x=leaf.x+.32*(heel.x-leaf.x)+cross*.10*vz;p.z=leaf.z+.32*(heel.z-leaf.z)-cross*.10*vx;
          p.dx=quiet?-.12*vx+cross*vz:-aft*vx+cross*vz;p.dz=quiet?-.12*vz-cross*vx:-aft*vz-cross*vx;
          p.born=s.tick;p.life=quiet?14:22+k*2;p.spin=leaf.spin+.8*k;p.hand=side*(k===1?-1:1);
          p.scale=(quiet?.064:[.11,.080,.099][k]);p.h=quiet?.115:[.35,.44,.27][k];p.ink=(leaf.ink+k)%3;
        }
      }
    }
    let n=0; const v=this.axes;
    for(const p of this.bank){
      const t=(s.tick-p.born)/p.life;if(t<0||t>=1)continue;
      const a=1-(1-t)*(1-t),rise=4*t*(1-t);
      v.position.set(p.x+p.dx*a,MAPLE_DECK.y+.027+p.h*rise,p.z+p.dz*a);
      v.rotation.set(.23+p.hand*(quiet?.62:2.16)*t,p.spin+p.hand*a*(quiet?.68:2.66),-.13+p.hand*(quiet?.24:1.34)*rise);
      v.scale.setScalar(p.scale*(1-.60*Math.max(0,(t-.60)/.40)));
      v.updateMatrix();this.mesh.setMatrixAt(n,v.matrix);this.mesh.setColorAt(n,this.colors[p.ink]);n++;
    }
    this.mesh.visible=!!n;this.mesh.count=n;if(n){this.mesh.instanceMatrix.needsUpdate=true;if(this.mesh.instanceColor)this.mesh.instanceColor.needsUpdate=true;}
  }
  dispose(){this.mesh.geometry.dispose();this.mesh.material.dispose();this.mesh.dispose();}
}
