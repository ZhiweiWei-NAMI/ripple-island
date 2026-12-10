/**
 * Static, offline actor extension point. A content contributor can supply a new *native rig factory*
 * with a verified attribution; no URLs, scene injection, code from saves, or atlas fallbacks.
 * A factory owns only its returned transforms, never a Pawn, delta, health, events or collision.
 */
import * as T from 'three';
import type {GameState,Pawn} from '../game/contract';
export const ACTOR_ADAPTER_ABI='ripple.actor/v1' as const;
export interface ActorAdapter { readonly world:T.Group; update(state:GameState,pawn:Pawn):void; setHitWhite?(weight:number):void; dispose():void }
export interface AuthoredActor { readonly schema:typeof ACTOR_ADAPTER_ABI; readonly look:string; readonly originalSource:string; readonly rights:string; readonly create:(entityId:string)=>ActorAdapter; }
/** Construct at app composition only; rejected incomplete adapters are explicit errors, not sliding sprites. */
export function defineActor(o:AuthoredActor):AuthoredActor{
 if(o.schema!==ACTOR_ADAPTER_ABI||!/^[a-z][a-z0-9.-]*$/.test(o.look)||!o.originalSource.trim()||!o.rights.trim()||typeof o.create!=='function')
  throw Error('Invalid native actor adapter: '+o.look);
 return Object.freeze(o);
}
export function verifyActor(instance:ActorAdapter,id:string){let skinned=false;instance.world.traverse(o=>{const m=o as T.SkinnedMesh;
 if(m.isSkinnedMesh&&m.skeleton?.bones.length>2&&m.geometry.getAttribute('skinIndex')&&m.geometry.getAttribute('skinWeight'))skinned=true});
 if(!skinned||!instance.world.getObjectByName('moss.foe.'+id+'.strike')||!instance.world.getObjectByName('moss.foe.'+id+'.weak'))
  throw Error('Unbound actor or missing physical anchors: '+id);return instance}
export interface AuthoredHero {readonly schema:typeof ACTOR_ADAPTER_ABI;readonly originalSource:string;readonly rights:string;readonly create:()=>ActorAdapter}
export function verifyHero(a:AuthoredHero){
 if(a.schema!==ACTOR_ADAPTER_ABI||!a.rights.trim()||!a.originalSource.trim())throw Error('Invalid hero attribution');
 const instance=a.create();let skinned=false;instance.world.traverse(o=>{const m=o as T.SkinnedMesh;if(m.isSkinnedMesh&&m.skeleton?.bones.length>6&&m.geometry.hasAttribute('skinWeight'))skinned=true});
 const need=['knife.hilt','knife.fold','knife.tip','sole.L','sole.R','travel.helm.L','travel.helm.R','travel.glide.L','travel.glide.R','travel.shoulders'];
 if(!skinned||need.some(n=>!instance.world.getObjectByName('moss.hero.'+n)))throw Error('Missing original hero joints or contact sockets');
 return instance;
}
