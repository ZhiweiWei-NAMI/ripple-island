import {Group,Vector3} from 'three';
import {unzlibSync} from 'three/examples/jsm/libs/fflate.module.js';
import {originalSkin,idlePoseSampler,type NativeSkinSource} from './creatures.ts';
import {vendorPacks} from './vendorPacks.ts';
import {windRestReceipt} from '../game/wind-rest.ts';
import type {GameState} from '../game/contract.ts';
import {groundHeight,siteOf} from '../islands/world.ts';
import {WIND_REST} from '../islands/world-data/wind-rest.ts';

const site=siteOf('wind-lantern','rest')!, at={x:site.x+WIND_REST.crabX,z:site.z+WIND_REST.crabZ};
const X=new Vector3(1,0,0);
const dye:Record<string,string>={
  e4c49d:'a6c8bf',d0ac88:'82aa9f',b48963:'608e84',c9a98c:'729d90',936143:'4b746e',
  cab396:'566f79',af9276:'72818b',ddc2a1:'6b8d97','95684b':'45616c',
};
let source:NativeSkinSource|undefined;
const ease=(a:number)=>{const t=Math.max(0,Math.min(1,a));return t*t*(3-2*t);};
/** A local, non-merchant paper crab. Reuses the owned crab skin and its real
 * leg/head bones in a separate dyed instance, without a stall, dialogue or a Pawn. */
export class NightWatchCrab{
  readonly group=new Group();
  private rig:ReturnType<typeof originalSkin>|undefined;
  private pose:ReturnType<typeof idlePoseSampler>|undefined;
  private tick=-1;
  private epoch=-1;
  private calm?:boolean;
  constructor(){this.group.name='wind-rest.night-watch-crab';this.group.visible=false;}
  update(s:GameState,calm=false){
    const j=s.journey;
    this.group.visible=j?.island==='wind-lantern'&&j.region==='land'&&
      Math.hypot(s.hero.x-at.x,s.hero.z-at.z)<9;
    if(!this.group.visible)return;
    if(!this.rig){
      if(!source){
        const asset=JSON.parse(new TextDecoder().decode(unzlibSync(
          Uint8Array.from(atob(vendorPacks.ake),c=>c.charCodeAt(0))))) as NativeSkinSource;
        source={...asset,p:asset.p.map(c=>dye[c]??c)};
      }
      const r=this.rig=originalSkin(source,'wind-rest.night-watch-skin'),scale=.86/(source.e[1][1]-source.e[1][0]);
      r.finish();r.world.scale.setScalar(scale);
      r.world.position.set(at.x,groundHeight('wind-lantern',at)-source.e[1][0]*scale,at.z);
      r.world.rotation.y=-.71;
      this.group.add(r.world);
      this.pose=idlePoseSampler(source,r);
    }
    if(this.tick===s.tick&&this.epoch===s.epoch&&this.calm===calm)return;
    this.tick=s.tick;this.epoch=s.epoch;this.calm=calm;
    const r=this.rig,t=windRestReceipt(s)?.seatedTick,age=t===undefined?-1:s.tick-t;
    const w=ease(age/10)*(1-ease((age-13)/(WIND_REST.nodTicks-13)));
    this.pose!(calm?.32:(s.tick%240)/240);
    const head=r.b['head.PEEK'];
    // The face and both stalks actually hinge down and come back up. The
    // planted legs and heavy shell do not move along with the nod.
    head.rotateOnAxis(X,w*(calm?.46:.63));
    head.position.y-=w*.043/r.world.scale.y;
    r.world.updateMatrixWorld(true);
    this.group.userData.restNod={age,amount:w,seatedAt:t??null};
  }
  dispose(){this.rig?.dispose();this.group.clear();}
}
