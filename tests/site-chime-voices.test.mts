import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {CHIMES,CHIME_VOICES,isSiteChime,makeSiteChime,siteChime,type ChimeVoice} from '../src/fx/puzzle-chimes.ts';
import type {Feedback} from '../src/game/contract.ts';

const event=(opts:Partial<Feedback>={}):Feedback=>({
 id:11,tick:100,epoch:3,kind:'chime-strike',source:'hero',sourceId:'hero',target:'world',targetId:'puzzle-2',
 variant:1,x:39.94,y:.40,z:-80.15,nx:1,nz:0,chimeResult:'progress',...opts,
});
test('A correct physical strike or genuine room recall chooses the same unchanged instrument',()=>{
 assert.deepEqual(CHIME_VOICES,['chime_low','chime_mid','chime_high','chime_dissonant']);
 for(let i=0;i<3;i++){
  assert.equal(siteChime(event({variant:i,targetId:'puzzle-'+(i+1),chimeResult:i===2?'complete':'progress'})),CHIME_VOICES[i]);
  assert.equal(siteChime(event({variant:i,targetId:'puzzle-'+(i+1),chimeResult:'free'})),CHIME_VOICES[i]);
  assert.equal(siteChime(event({variant:i,targetId:'puzzle-'+(i+1),kind:'chime-recall',source:'world',sourceId:'echo-chamber',chimeResult:undefined})),CHIME_VOICES[i]);
 }
});
test('Every confirmed wrong order has exactly the fourth voice; none for forged slots, boss bell or unknown speaker',()=>{
 for(let i=0;i<3;i++)assert.equal(siteChime(event({variant:i,targetId:'puzzle-'+(i+1),chimeResult:'reset'})),'chime_dissonant');
 for(const e of [
   event({kind:'bell-ring',source:'boss',sourceId:'great-bell'}),
   event({kind:'chime-recall',source:'hero'}),
   event({kind:'chime-recall',source:'world',sourceId:'great-bell'}),
   event({chimeResult:undefined}),event({targetId:'puzzle-1'}),event({source:'world'}),
   event({target:'hero'}),event({variant:3,targetId:'puzzle-4'}),
 ])assert.equal(siteChime(e),undefined);
 assert.equal(isSiteChime('constructor'),false);
 assert.equal(isSiteChime('bell-hi'),false);
});
const FS=22050;
const pcm=(n:ChimeVoice)=>makeSiteChime(n,FS).channels[0];
const bytes=(s:Float32Array)=>Buffer.from(s.buffer,s.byteOffset,s.byteLength);
test('The three calibrated notes remain deterministic, with fifth/fourth pitch steps and decreasing duration',()=>{
 const shas=["4f4ecc6ce5476579bef84889d6bdd52aaba6b9bd79b0e9d3f93d711a46f2fcf9","f87714aaf9e22197d0857cd88223ff2536a387ebcaca9fa7580ff3360877f1d8","c0bf5a603177ae2b32caf13e77742a259fa5dd6799fee07cf5933096a88be1ac"];
 const measured=CHIME_VOICES.slice(0,3).map(n=>createHash('sha256').update(bytes(pcm(n))).digest('hex'));
 assert.deepEqual(measured,shas);
 assert.deepEqual(CHIME_VOICES.slice(0,3).map(n=>Math.round(CHIMES[n].frequency)),[294,440,587]);
});
test('Dissonance is a new short unclipped bronze voice with two real dissonant modes',()=>{
 const s=pcm('chime_dissonant');
 assert.equal(s.length,Math.ceil(FS*.34));
 assert.ok(s.every(Number.isFinite));assert.ok(Math.max(...s.map(Math.abs))<=.441);
 assert.equal(s[0],0);assert.ok(Math.abs(s.at(-1)!)<.00001);
 const amp=(f:number)=>{
  let x=0,y=0;const a=Math.round(.012*FS),b=Math.round(.26*FS);
  for(let i=a;i<b;i++){const phase=2*Math.PI*f*i/FS,w=.5-.5*Math.cos(2*Math.PI*(i-a)/(b-a));x+=Math.cos(phase)*s[i]*w;y+=Math.sin(phase)*s[i]*w;}
  return Math.hypot(x,y);
 };
 const [e,a]=[amp(311.127),amp(440)];
 assert.ok(e>50&&a/e>.6&&amp(349.228)<e*.01&&amp(261.626)<e*.01);
});
