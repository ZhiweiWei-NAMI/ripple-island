import type {Feedback,GameState} from "../game/contract.ts";
import type {OuterId} from "../game/campaign-types.ts";
import type {Goal,Side} from "./quest.ts";

export function taskProof(state:GameState,goal:Goal,side:Side,route:number){
 const j=state.journey;if(!j)return null;
 const id=j.island as OuterId;
 return {journey:j,goal,side,route,tick:state.tick,epoch:state.epoch,island:j.island,region:j.region,
   phase:state.hero.phase,x:state.hero.x,z:state.hero.z,trade:j.tradeStep,key:j.keys.includes(id),clear:j.clears.includes(id),
   field:j.flags.includes("field:"+id),puzzle:j.flags.includes("puzzle:"+id),
   puzzleStep:j.puzzles[id]??0,chest:j.flags.includes("chest:"+id),ending:j.ending,
   postcardOpen:j.flags.includes("postcard-open"),postcardSent:j.flags.includes("postcard-sent"),
   postcardDesign:j.postcard,sealCount:j.keys.length,travel:j.travel,
   landfall:j.region==="land"?state.events.find(e=>e.kind==="landfall"&&e.epoch===state.epoch&&e.landfall):undefined};
}
export type TaskProof=NonNullable<ReturnType<typeof taskProof>>;
export type TaskCompletion=Readonly<{from:string;to:string;title:string;epoch:number;tick:number}>;

/** Crossing from boat to land really replaces the scene. This is its one
 * explicit proof, independent of the unchanged same-scene task guard. The
 * event also supplies the arrival destination, so a correct-looking title or
 * a loaded/revisited island can never impersonate an earned completion. */
export function provenSailLanding(a:TaskProof,b:TaskProof):TaskCompletion|null{
 const receipt:Feedback|undefined=b.landfall,arrival=receipt?.landfall;
 if(!receipt||receipt.kind!=="landfall"||receipt.source!=="world"||receipt.target!=="hero"||
    !arrival||arrival.via!=="boat"||!arrival.firstVisit||receipt.epoch!==b.epoch||
    a.journey!==b.journey||a.side!=="main"||b.side!=="main"||
    b.epoch!==a.epoch+1||a.region!=="sea"||a.travel!=="boat"||b.region!=="land"||b.travel!=="foot"||
    arrival.from!==a.island||arrival.to!==b.island||arrival.from===arrival.to||
    a.goal.id!=="sail:"+arrival.to||a.goal.island!==arrival.to||a.goal.region!=="sea"||a.goal.id===b.goal.id||
    a.sealCount!==b.sealCount||a.ending!==b.ending||
    receipt.tick<a.tick||b.tick<receipt.tick||b.tick-receipt.tick>15)return null;
 return {from:a.goal.id,to:b.goal.id,title:a.goal.title,epoch:receipt.epoch,tick:receipt.tick};
}

export function sameTaskScene(a:TaskProof,b:TaskProof){
 return a.journey===b.journey&&a.epoch===b.epoch&&a.island===b.island&&a.region===b.region&&a.side===b.side&&b.tick>=a.tick;
}
/** Objective ID changes are not rewards. Accept only paired changes in the
 * existing authoritative facts, or an actually reached authored waypoint. */
export function provenTaskCompletion(a:TaskProof,b:TaskProof):TaskCompletion|null{
 const {id,title,target}=a.goal,{island}=a;
 if(!sameTaskScene(a,b)||id===b.goal.id)return null;
 const at=target?Math.hypot(target.x-b.x,target.z-b.z):Infinity;
 let ok=false;
 if(a.region==="land"&&a.side==="main"){
   if(id===island+":trade")ok=b.trade===a.trade+1;
   else if(id===island+":rest")ok=b.route===a.route+1&&b.phase==="rest"&&at<1.3;
   else if(id.startsWith(island+":visit:"))ok=b.route===a.route+1&&at<1.25;
   else if(id===island+":lighthouse")ok=a.ending==="unlit"&&b.ending==="lit";
   else if(id===island+":postcard")ok=!a.postcardOpen&&b.postcardOpen;
 }
 if(a.region==="arena"){
   if(id==="boss-fight:"+island)ok=!a.clear&&b.clear&&b.goal.id==="claim:"+island;
   if(id==="claim:"+island)ok=!a.key&&b.key&&b.goal.id==="exit:"+island;
   if(id==="field-fight")ok=!a.field&&b.field&&b.goal.id==="field-return";
 }
 if(a.region==="land"&&a.side==="secret"){
   if(id==="side:"+island+":chest")ok=!a.chest&&b.chest;
   if(id==="side:puzzle:"+island||id.startsWith("side:puzzle:"+island+":"))
     ok=b.puzzleStep===a.puzzleStep+1||(!a.puzzle&&b.puzzle);
 }
 return ok?{from:id,to:b.goal.id,title,epoch:b.epoch,tick:b.tick}:null;
}

/** This is a synchronous pause-menu transaction proof, not an observer of a
 * loaded end flag. The caller captures both sides of the actual command. */
export function provenPostcardSend(a:TaskProof|null,b:TaskProof|null,accepted:boolean,choice:unknown):TaskCompletion|null{
 if(!a||!b||!accepted||!(choice==="boat"||choice==="moss")||!sameTaskScene(a,b)||
    a.side!=="main"||a.sealCount!==5||b.sealCount!==5||a.ending!=="lit"||!a.postcardOpen||a.postcardSent||
    b.ending!=="postcard"||!b.postcardSent||b.postcardDesign!==choice||b.goal.id!=="done")return null;
 return {from:"choose-postcard",to:b.goal.id,title:a.goal.id==="choose-postcard"?a.goal.title:"选一张明信片寄出",
   epoch:b.epoch,tick:b.tick};
}
