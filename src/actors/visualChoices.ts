/** The title UI reads this catalogue; the field resolver uses exactly the same registered
 * factories. This module is inert (no Three bundle, network, persistence or game-state writes).
 * Static local registration runs once from actor composition, before the app title is mounted. */
import type {AuthoredActor} from './assetAdapter';
export type ActorVisualChoice=Readonly<{id:string;label:string;sourceRef:string;verified:string}>;
export type ActorVisualEntry=Readonly<{key:string;label:string;defaultId:string;options:readonly ActorVisualChoice[]}>;
type Candidate=ActorVisualChoice&{factory:AuthoredActor};type Installed={entry:ActorVisualEntry;byId:ReadonlyMap<string,AuthoredActor>};
const installed=new Map<string,Installed>(),selected=new WeakMap<object,Readonly<Record<string,string>>>();
export let ACTOR_VISUAL_CATALOG: readonly ActorVisualEntry[]=Object.freeze([]);
const safeId=/^[a-z][a-z0-9.-]*$/;
/** Bootstrap-only. A label without both local factories and pinned compatibility evidence
 * cannot become a menu item. Nothing in a save, network response or UI can register code. */
export function installLocalActorChoices(key:string,label:string,defaultId:string,candidates:readonly Candidate[]){
 if(installed.has(key)||!safeId.test(key)||!label||candidates.length<2||candidates.filter(o=>o.id===defaultId).length!==1)throw Error('Invalid local cast options: '+key);
 const byId=new Map<string,AuthoredActor>(),list:ActorVisualChoice[]=[];
 for(const opt of candidates){const f=opt.factory;if(byId.has(opt.id)||!safeId.test(opt.id)||!opt.label.trim()||!opt.sourceRef.trim()||!opt.verified.trim()||f?.schema!=='ripple.actor/v1'||f.look!==key||typeof f.create!=='function'||!f.rights.trim())throw Error('Unverified local actor option: '+key+':'+opt.id);byId.set(opt.id,f);list.push(Object.freeze({id:opt.id,label:opt.label,sourceRef:opt.sourceRef,verified:opt.verified}));}
 const entry=Object.freeze({key,label,defaultId,options:Object.freeze(list)});installed.set(key,{entry,byId});ACTOR_VISUAL_CATALOG=Object.freeze([...installed.values()].map(x=>x.entry));
}
export function normalizeActorVisualChoices(raw:unknown):Readonly<Record<string,string>>{
 const read=raw!==null&&typeof raw==='object'&&!Array.isArray(raw)?raw as Record<string,unknown>:null;const out:Record<string,string>=Object.create(null);
 for(const[k,item]of installed){const v=read&&Object.prototype.hasOwnProperty.call(read,k)?read[k]:null;out[k]=typeof v==='string'&&item.byId.has(v)?v:item.entry.defaultId;}return Object.freeze(out);
}
/** Call only on actual Start/Continue with separately stored preferences. The title determines a
 * genuine, lasting five-seal unlock. Beginning/importing some other save never rewrites it here. */
export function setActorVisualChoices(runtime:object,raw:unknown,permission:{unlocked:boolean}):Readonly<Record<string,string>>{
 const result=normalizeActorVisualChoices(permission.unlocked===true?raw:null);selected.set(runtime,result);
 // Physics and rendering must resolve the same factory, independent of RAF rate.
 // A visual preference is not a save field or progression permission.
 const state=(runtime as {state?:object}).state;if(state&&typeof state==='object')selected.set(state,result);
 return result;
}
export function getActorVisualChoice(runtime:object,key:string):string|null{return selected.get(runtime)?.[key]??installed.get(key)?.entry.defaultId??null}
export function fieldVisualFactory(runtime:object,key:string,base:AuthoredActor):AuthoredActor{const item=installed.get(key);if(!item)return base;const pick=getActorVisualChoice(runtime,key);return item.byId.get(pick??item.entry.defaultId)??base;}
