/* Local, closed two-berth archive. No DOM and no inbound page messages. */
(function(g){
'use strict';
const MORNING='morning-moss',MOON='moon-shell',SCHEMA='ripple.archipelago.two-berth-qa.v1', IDS=[MORNING,MOON];
const fields={
 [MORNING]:['version','room','x','y','teaCap','shards','nodes','grove','boss','clover','leaves','weapon','armor','talked','patch','assist','stacks','cozy','seed'],
 [MOON]:['schema','version','region','x','y','shards','nodes','bossCleared','sealEarned','guardUnlocked','secretSeen','secretOpened','tideFound','tideCacheOpened','fieldCleared','tidePhase','tideRemaining','tideEgress','usedWait']
};
const own=(o,k)=>Object.hasOwn(o,k), finite=Number.isFinite, clip=(a,l,h)=>Math.max(l,Math.min(a,h));
const plain=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
const copy=o=>JSON.parse(JSON.stringify(o));
function createVoyageSave({codecs,safeNavigation,readRaw,writeRaw,legacyMorning=null,legacyMoon=null}){
 let state,lease=null,location='memory';
 if(!IDS.every(id=>codecs[id]?.parse&&codecs[id]?.fresh&&codecs[id]?.caps))throw TypeError('Two named codecs required');
 function island(id,source){
  if(!IDS.includes(id)||!plain(source))return null;
  const normalized=codecs[id].parse(source);if(!normalized)return null;
  return Object.fromEntries(fields[id].filter(k=>own(normalized,k)).map(k=>[k,Array.isArray(normalized[k])?[...normalized[k]]:normalized[k]]));
 }
 function shared(source){
  if(!plain(source)||!finite(source.health)||source.health<=0||source.health>1||!finite(source.stamina)||source.stamina<0||source.stamina>1||
     !Number.isInteger(source.tea)||source.tea<0||source.tea>3||typeof source.sound!=='boolean')return null;
  return {health:source.health,stamina:source.stamina,tea:source.tea,sound:source.sound};
 }
 function envelope(source){
  if(!plain(source)||source.schema!==SCHEMA||source.version!==1||!plain(source.lands))return null;
  const a=island(MORNING,source.lands[MORNING]),b=island(MOON,source.lands[MOON]),v=shared(source.shared);
  if(!a||!b||!v||(!IDS.includes(source.active)&&source.active!=='sea'))return null;
  const navigation=source.active==='sea'?safeNavigation(source.navigation):null;
  if(source.active==='sea'&&!navigation)return null;
  if(source.active!=='sea'&&source.navigation!==null)return null;
  return {schema:SCHEMA,version:1,active:source.active,lands:{[MORNING]:a,[MOON]:b},shared:v,navigation};
 }
 function initial(aIn,bIn){
  const a=(plain(aIn)&&codecs[MORNING].parse(aIn))||codecs[MORNING].fresh();
  const b=(plain(bIn)&&codecs[MOON].parse(bIn))||codecs[MOON].fresh();
  const ca=codecs[MORNING].caps(a);
  return {schema:SCHEMA,version:1,active:MORNING,lands:{[MORNING]:island(MORNING,a),[MOON]:island(MOON,b)},
   shared:{health:clip(a.hp/ca.hp,.001,1),stamina:1,tea:clip(a.tea,0,ca.tea),sound:a.sound!==false},navigation:null};
 }
 function parseJSON(raw){
  if(typeof raw!=='string'||raw.length>16384)return null;
  try{return JSON.parse(raw);}catch(_){return null;}
 }
 function start(){
  const saved=envelope(parseJSON(readRaw?.(SCHEMA)));
  state=saved||initial(legacyMorning,legacyMoon);lease=null;return !!saved;
 }
 function persist(){
  const encoded=JSON.stringify(state);
  location=writeRaw?.(SCHEMA,encoded)||'memory';
  return location;
 }
 function view(){return copy(state);}
 function activate(id,at=null){
  if(!IDS.includes(id))throw RangeError('Unknown surface');
  const data={...state.lands[id],nodes:[...state.lands[id].nodes]};
  if(at){
   if(!finite(at.x)||!finite(at.y))throw TypeError('Invalid port handover');
   data.x=at.x;data.y=at.y;if(id===MORNING)data.room='dock';
  }
  const c=codecs[id].caps(data),hp=clip(Math.round(state.shared.health*c.hp),1,c.hp),tea=Math.min(c.tea,state.shared.tea),stamina=state.shared.stamina*c.stamina;
  lease={id,hp,tea,stamina,maxHp:c.hp,maxStamina:c.stamina,maxTea:c.tea};
  data.hp=hp;data.tea=tea;data.sound=state.shared.sound;
  state.active=id;state.navigation=null;
  return {data, stamina, lease:{...lease}};
 }
 function capture(id,raw,sp){
  if(!IDS.includes(id)||state.active!==id||lease?.id!==id)return false;
  const terrain=island(id,raw);
  if(!terrain)return false;
  const c=codecs[id].caps(terrain),v=state.shared;
  const hp=finite(raw.hp)?clip(raw.hp,1,c.hp):lease.hp,tea=Number.isInteger(raw.tea)?clip(raw.tea,0,c.tea):lease.tea;
  const stamina=finite(sp)?clip(sp,0,c.stamina):lease.stamina;
  if(lease.maxHp!==c.hp)v.health=hp/c.hp;
  else if(hp!==lease.hp)v.health=hp===c.hp?1:clip(v.health+(hp-lease.hp)/c.hp,.001,1);
  if(lease.maxStamina!==c.stamina)v.stamina=stamina/c.stamina;
  else if(stamina!==lease.stamina)v.stamina=stamina===c.stamina?1:clip(v.stamina+(stamina-lease.stamina)/c.stamina,0,1);
  if(tea!==lease.tea)v.tea=clip(v.tea+tea-lease.tea,0,3);
  if(typeof raw.sound==='boolean')v.sound=raw.sound;
  lease={id,hp,tea,stamina,maxHp:c.hp,maxStamina:c.stamina,maxTea:c.tea};state.lands[id]=terrain;
  return true;
 }
 function afloat(serial){
  const v=safeNavigation(serial);
  if(!v)throw TypeError('Refuse illegal offshore checkpoint');
  state.active='sea';state.navigation=v;lease=null;return true;
 }
 function decode(raw){
  const o=parseJSON(raw);
  if(!plain(o))return null;
  if(o.schema===SCHEMA){const data=envelope(o);return data?{kind:'expedition',data}:null;}
  const b=codecs[MOON].parse(o);
  if(b)return {kind:'moon-only',data:b};
  const a=codecs[MORNING].parse(o);
  return a?{kind:'morning',data:a}:null;
 }
 function adopt(candidate){
  if(!candidate)return false;
  if(candidate.kind==='expedition'){
   const c=envelope(candidate.data);if(!c)return false;state=c;lease=null;
  }else if(candidate.kind==='moon-only'){
   const b=island(MOON,candidate.data);if(!b)return false;state.lands[MOON]=b;
  }else if(candidate.kind==='morning'){
   if(!island(MORNING,candidate.data))return false;
   state=initial(candidate.data,state.lands[MOON]);lease=null;
  }else return false;
  return true;
 }
 function sound(v){state.shared.sound=!!v;}
 function reset(){state=initial(null,null);lease=null;}
 const continued=start();
 return Object.freeze({SCHEMA,start,view,persist,activate,capture,afloat,decode,adopt,sound,reset,continued,storageKind:()=>location});
}
g.createVoyageSave=createVoyageSave;
if(typeof module==='object')module.exports={createVoyageSave,MORNING,MOON,SCHEMA};
})(typeof globalThis==='object'?globalThis:this);
