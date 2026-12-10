// Optical roll, the first-play pane sequence, and the real ocean receiver.
// The source is the actual rotating lens mesh, not a parallel animation clock.
import * as T from 'three';
import {OCEAN_Y} from '../islands/world.ts';
import {redSailAge} from './beaconFleet.ts';
import type {GameState} from '../game/contract.ts';

export const PANE_STEP=18; // Three tenths of a second per physical pane.
export function warmPaneCount(age:number) {
  return age<0?0:Math.min(8,1+Math.floor((age*60+.0001)/PANE_STEP));
}

const zero=new WeakMap<GameState,{ep:number;t:number}>();
export function lensYaw(s:GameState) {
  let z=zero.get(s);
  if(!z||z.ep!==s.epoch){z={ep:s.epoch,t:0};zero.set(s,z);}
  const a=redSailAge(s);
  if(Number.isFinite(a))z.t=s.tick-Math.round(a*60);
  // The first beam comes out over the open harbour water. Reloaded lamps keep
  // turning; the phase is presentation only, not a second ending or diary flag.
  return -2.46+.33*(s.tick-z.t)/60;
}

export const BEAM_LENGTH=9.7, BEAM_PITCH=.456;
export const BEAM_OFFSET:[number,number,number]=[.5*BEAM_LENGTH*Math.cos(BEAM_PITCH),-.5*BEAM_LENGTH*Math.sin(BEAM_PITCH),0];
export function airGlass() {
  // ConeGeometry's +Y end is its tip. After rotation its -Y axis leaves the
  // lens and meets the water. Air dies away toward the separate surface bloom.
  const g=new T.ConeGeometry(.94,BEAM_LENGTH,12,5,true);
  const p=g.getAttribute('position'),rgba=new Float32Array(p.count*4);
  for(let i=0;i<p.count;i++){
    const t=.5-p.getY(i)/BEAM_LENGTH;
    rgba[4*i]=1;rgba[4*i+1]=.83;rgba[4*i+2]=.49;
    rgba[4*i+3]=.015+.23*(1-t)*(1-t);
  }
  g.setAttribute('color',new T.Float32BufferAttribute(rgba,4));return g;
}
export function seaLensReceiver() {
  let rotor:T.Object3D|undefined;
  const pos=new T.Vector3(),axis=new T.Vector3();
  return (scene:T.Scene,present:boolean,out:T.Vector4)=>{
    if(!present){rotor=undefined;if(out.z||out.w)out.set(1e4,1e4,0,0);return;}
    if(!rotor)rotor=scene.getObjectByName('moving-lighthouse-light');
    const m=rotor?.children[0];
    if(!m||!rotor?.parent?.visible){out.set(1e4,1e4,0,0);return;}
    // Read this frame's visible air-cone transform before the sea draw (-2).
    // Its centre also lies on the emitted ray, so its sea-plane intersection
    // needs no duplicated origin, speed, yaw, radius or animated light object.
    m.updateWorldMatrix(true,false);
    pos.setFromMatrixPosition(m.matrixWorld);
    axis.setFromMatrixColumn(m.matrixWorld,1).normalize().multiplyScalar(-1);
    if(axis.y>=-.0001){out.set(1e4,1e4,0,0);return;}
    const t=(OCEAN_Y-pos.y)/axis.y,k=1/Math.hypot(axis.x,axis.z);
    out.set(pos.x+axis.x*t,pos.z+axis.z*t,axis.x*k,axis.z*k);
  };
}

// This is resolved on the opaque navigable ocean itself (never on HUD, rock,
// puddles, or boat hulls). Yaw moves the centre; water phase breaks its ribbons.
export const seaLensShader=`
uniform vec4 beamFoot;
vec3 sweptWater(vec3 base,vec2 p,float wave,float phase) {
  vec2 d=p-beamFoot.xy;
  if(max(abs(d.x),abs(d.y))>3.4)return base;
  vec2 a=beamFoot.zw;
  float u=dot(d,a),v=dot(d,vec2(-a.y,a.x));
  float turb=.10*sin(3.2*u+phase*.77)+.045*wave;
  float rr=u*u*.136+(v+turb)*(v+turb)*.92;
  float glow=1.-smoothstep(.10,1.42,rr),body=1.-smoothstep(.08,.78,rr);
  float skip=smoothstep(-.55,.72,sin(4.2*v-2.1*u+.65*wave+phase*.46));
  float crest=smoothstep(-.17,.75,sin(9.0*u+1.7*v+.87*sin(2.8*v+1.7*u+.52*wave)-phase*1.44))*(.28+.72*skip);
  float glint=glow*(.15+.26*crest)+body*(.37+.22*crest);
  return mix(base,vec3(1.0,.67,.235),glint);
}`;
