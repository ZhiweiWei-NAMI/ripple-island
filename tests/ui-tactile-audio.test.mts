import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {chooseTactileTab,hatPreviewEdge,tactilePage,tactilePageEdge} from '../src/presentation/ui-tactile-edges.ts';
import {voyageEdge,voyageSurface} from '../src/presentation/voyage-surfaces.ts';

test('actual committed paper mapping: guide, Diary, task book and settings open/close their own edges, not chart/pack or file dialog',()=>{
 const face=(panel:string,page='home')=>tactilePage(panel,page);
 for(const p of ['guide','diary','quests','settings'] as const){
  const k=p==='quests'||p==='settings'?face('pause',p):face(p);
  const outside=face('pause');
  assert.deepEqual(tactilePageEdge(outside,k),{kind:'ui_open',face:p});
  assert.equal(tactilePageEdge(k,k),null);
  assert.deepEqual(tactilePageEdge(k,outside),{kind:'ui_close',face:p});
 }
 for(const page of ['home','chart','postcard','gear','ember','glide'])assert.equal(face('pause',page),null);
 const pause=voyageSurface('pause','home'),chart=voyageSurface('pause','chart');
 assert.equal(voyageEdge(pause,chart)?.sheet,'chart');
 assert.equal(voyageEdge(chart,pause)?.stage,'close');
 const ui=readFileSync(new URL('../src/presentation/PaperPresentation.tsx',import.meta.url),'utf8');
 assert.match(ui,/oldUiPaper\.current=uiPaper;\s*if\(edge&&m\)m\.audio\.playUiSfx/);
 assert.match(ui,/panel\("diary"\)/);assert.match(ui,/previewHat=\{\(\)=>m\.audio\.playUiSfx/);
});

test('a visible owned hat fitting changes the mirror without issuing the separate equip command',()=>{
 assert.equal(hatPreviewEdge(1,[0,1],null,0),true);
 assert.equal(hatPreviewEdge(1,[0,1],1,0),false);
 assert.equal(hatPreviewEdge(2,[0,1],1,0),false);
 assert.equal(hatPreviewEdge(0,[0,1],null,0),false);
 assert.equal(hatPreviewEdge(0,[0,1],1,0),true);
 const ui=readFileSync(new URL('../src/presentation/PackInventory.tsx',import.meta.url),'utf8');
 assert.match(ui,/HatMirror hat=\{fit\?\?j.equipment.hat\}/);
 assert.match(ui,/stageHat\(row.ref.index\);previewHat\(\);/);
 assert.match(ui,/onTab=\{\(\)=>playMenu\("ui_tab",state.tick\)\}/);
});

test('actual workbench click handler resets preview on same heading silently, then cues a true category change',()=>{
 let tab='weapon',preview:number|null=2,turns=0;
 const press=(chosen:string)=>chooseTactileTab(tab,chosen,t=>{tab=t},()=>{preview=null},()=>{turns++});
 press('weapon');assert.equal(preview,null);assert.equal(turns,0);assert.equal(tab,'weapon');
 preview=1;press('armor');assert.equal(preview,null);assert.equal(turns,1);assert.equal(tab,'armor');
 const ui=readFileSync(new URL('../src/presentation/GearWorkshop.tsx',import.meta.url),'utf8');
 assert.match(ui,/onClick=\{\(\)=>chooseTactileTab\(slot,k,setSlot,\(\)=>setChosen\(null\),onTab\)\}/);
});

test('one real glyph pulse dispatches its keeper WAV as npc_syllable only, and the six menu/quest cues stay independent',async()=>{
 const {registerHooks}=await import('node:module'),{createHash}=await import('node:crypto');
 const {CampaignGame}=await import('../src/game/campaign.ts'),{readyPhysics}=await import('../src/game/physics.ts');
 const {goSite,button,input,route}=await import('./route-tools.ts');
 const {ARCHIPELAGO}=await import('../src/islands/world.ts'),{OUTER}=await import('../src/game/campaign-types.ts');
 const {keeperSpeech,keeperGlyphCount}=await import('../src/game/npc-dialogue.ts');
 const {KEEPER_VOICE,createInkVoiceClock}=await import('../src/fx/island-foley.ts');
 const {WalkNotes,objective}=await import('../src/presentation/quest.ts');
 const {taskProof,provenTaskCompletion}=await import('../src/presentation/task-completion.ts');
 await readyPhysics();
 // Only the speaker/timer edge is a test adapter. Sites, input steps, characters,
 // role jitter, save rewards and the actual mixer/production WAV encodings are not substituted.
 const sounds:{pcm:string|null;rate:number;gain:number;pan:number}[]=[],loaded:string[]=[],jobs:(()=>void)[]=[];
 const listeners=new Map<string,Set<(e:unknown)=>void>>();
 const digest=(b:Buffer)=>createHash('sha256').update(b).digest('hex');
 class Howl{
  pcm:string|null; active=false; gain=.7; last=0;
  constructor(o:{src:string[]}){const u=o.src[0];
   this.pcm=u.startsWith('data:audio/wav;base64,')?digest(Buffer.from(u.split(',')[1],'base64').subarray(44)):null;
   if(this.pcm)loaded.push(this.pcm);
  }
  state(){return 'loaded';} playing(){return this.active;}
  play(){this.active=true;sounds.push({pcm:this.pcm,rate:1,gain:this.gain,pan:0});return this.last=sounds.length;}
  volume(gain?:number,id?:number){if(gain!==undefined){this.gain=gain;if(id)sounds[id-1].gain=gain;}return this.gain;}
  rate(rate:number,id:number){sounds[id-1].rate=rate;} stereo(pan:number,id:number){sounds[id-1].pan=pan;}
  stop(){this.active=false;} mute(){} unload(){} fade(){}
 }
 const shim={Howl,Howler:{ctx:{state:'running',resume:()=>Promise.resolve()},masterGain:{},usingWebAudio:true,volume(){return .75;}}};
 const globals={
  __uiA04Mixer:shim,window:{performance:globalThis.performance,setTimeout(f:()=>void){jobs.push(f);return 1;},
   addEventListener(k:string,f:(e:unknown)=>void){if(!listeners.has(k))listeners.set(k,new Set());listeners.get(k)!.add(f);},
   removeEventListener(k:string,f:(e:unknown)=>void){listeners.get(k)?.delete(f);}},
  document:{hidden:false},navigator:{userActivation:{isActive:true}},
 };
 const undo=Object.keys(globals).map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)] as const);
 for(const [k,value]of Object.entries(globals))Object.defineProperty(globalThis,k,{configurable:true,writable:true,value});
 const moduleUrl='data:text/javascript,'+encodeURIComponent('export const {Howl,Howler}=globalThis.__uiA04Mixer;');
 const hook=registerHooks({resolve(spec,ctx,next){
  if(spec==='howler')return {url:moduleUrl,shortCircuit:true};
  try{return next(spec,ctx);}catch(e){if(spec.startsWith('.')&&!/\.[\w]+$/.test(spec))return next(spec+'.ts',ctx);throw e;}
 }});
 let clean=()=>{};
 try{
  const {createFieldAudio,voice,UI_TACTILE_VOICES}=await import('../src/fx/audio.ts');
  hook.deregister();
  type Key=Parameters<typeof voice>[0];
  const pcm=(k:Key)=>{const x=voice(k).channels[0],b=Buffer.alloc(x.length*2);
   for(let i=0;i<x.length;i++){const f=Math.max(-1,Math.min(1,x[i]));b.writeInt16LE(Math.trunc(f*(f<0?32768:32767)),i*2);}return digest(b);
  };
  const g=new CampaignGame('low'),a=createFieldAudio(),s=g.state,j=g.journey,notes=new WalkNotes();
  clean=()=>{a.destroy();g.dispose();};
  a.unlock();assert.equal(a.inspect().unlocked,false);
  for(const fn of listeners.get('pointerdown')??[])fn({type:'pointerdown',isTrusted:true,pointerType:'mouse',button:0});
  a.unlock();assert.equal(a.inspect().unlocked,true);
  while(jobs.length)jobs.shift()!(); // both immediate and delayed device preload have settled
  assert.deepEqual(a.inspect().uiVoices,[...UI_TACTILE_VOICES]);
  for(const k of Object.values(KEEPER_VOICE))assert.equal(loaded.filter(x=>x===pcm(k.voice)).length,1,k.voice);
  assert(!loaded.includes(pcm('npc_syllable')),'a generic duplicate was preloaded');
  assert.equal(a.playUiSfx('npc_syllable',{hint:'ake'}),false,'a cue without live visible letters must not fake speech');
  assert.equal(sounds.length,0);
  g.start();goSite(g,'resource');button(g,'interact');
  for(const [i,island]of OUTER.entries()){
   if(i){goSite(g,'dock');button(g,'interact');for(let t=0;t<34;t++)g.step(input());
    route(g,ARCHIPELAGO[island].dock.water,.27);button(g,'interact');for(let t=0;t<34;t++)g.step(input());}
   goSite(g,'trade');assert.equal(keeperSpeech(s),null);
   notes.observe(s);const goal=objective(s,'keys',notes);
   const before=i===0?taskProof(s,goal!,'main',notes.at(j)):null;
   button(g,'interact');const l=keeperSpeech(s)!;assert(l);assert.equal(j.tradeStep,i+1);
   const role=l.asset as keyof typeof KEEPER_VOICE,tag=KEEPER_VOICE[role];
   if(i===0){
    a.sync(g);
    assert(a.inspect().starts.every(x=>x.kind!=='npc_talk'&&x.kind!=='npc_syllable'),'page-open gameplay receipt must not sound by itself');
    notes.observe(s);const proof=provenTaskCompletion(before!,taskProof(s,objective(s,'keys',notes)!,'main',notes.at(j))!);
    assert(proof);a.playQuestDone(proof,s);a.playQuestDone(proof,s);
   }
   const truth=createInkVoiceClock();let heard=0,silenced=0;
   for(let t=0;t<26;t++){
    const n=keeperGlyphCount(l,s.tick),p=truth(l,n),count=sounds.length;
    const quiet=!!p&&i===0&&p.ordinal===2;
    if(quiet)a.setMuted(true);
    a.playNpcInk(s,l,n);
    if(quiet){a.setMuted(false);silenced++;}
    a.playNpcInk(s,l,n); // identical redraw cannot emit a second or deferred pulse
    assert.equal(sounds.length-count,p&&!quiet?1:0);
    if(p&&!quiet){
     const e=a.inspect().starts.at(-1)!;
     assert.equal(e.kind,'npc_syllable');assert.equal(e.tick,s.tick);assert.deepEqual(e.pulse,p);
     assert.equal(p.voice,tag.voice);assert.equal(p.key,role);
     assert.deepEqual(sounds.at(-1),{pcm:pcm(tag.voice),rate:p.rate,gain:.48,
      pan:Math.max(-.28,Math.min(.28,(l.speaker.x-s.hero.x)*.114))});
     heard++;
    }
    g.step(input());
   }
   assert(heard>=2,role);if(i===0)assert.equal(silenced,1);
   // True E reveal clears the remainder silently, same authorized dialogue/page data.
   const cursor=sounds.length;
   assert(keeperGlyphCount(l,s.tick)<l.pages[l.page].glyphs.length);
   button(g,'interact');assert.equal(keeperSpeech(s),l);assert.equal(l.page,0);assert(l.revealed);
   a.playNpcInk(s,l,keeperGlyphCount(l,s.tick));assert.equal(sounds.length,cursor);
  }
  assert.equal(j.tradeStep,5);assert.equal(a.inspect().starts.filter(e=>e.kind==='quest_done').length,1);
  assert(a.inspect().starts.every(x=>x.kind!=='npc_talk'));
  assert(!sounds.some(x=>x.pcm===pcm('npc_syllable')));
  g.pause(true);assert(a.playUiSfx('ui_open',{tick:s.tick,face:'diary'}));
  assert(a.playUiSfx('ui_close',{tick:s.tick,face:'diary'}));a.playPackMenu('ui_tab',s.tick);
  assert.equal(g.command('equip',99,'weapon'),false);a.playUiDeny(s);
  assert(a.playUiSfx('ui_equip',{tick:s.tick,gain:.44,rate:.92,semantic:'hat_preview'}));
  assert.equal(j.equipment.hat,-1);assert.equal(g.command('craft',0,'hat'),true);
  assert.equal(g.command('hat',0,'hat'),true);a.sync(g);a.sync(g);
  const rows=a.inspect().starts;
  for(const kind of ['ui_open','ui_close','ui_tab','ui_deny','quest_done'] as const){
   assert.equal(rows.filter(e=>e.kind===kind).length,1);assert.equal(sounds.filter(x=>x.pcm===pcm(kind)).length,1);
  }
  assert.deepEqual(rows.filter(e=>e.kind==='ui_equip').map(e=>e.semantic),['hat_preview','equip_click']);
  assert.deepEqual(sounds.filter(x=>x.pcm===pcm('ui_equip')).map(e=>[e.gain,e.rate]),[[.44,.92],[.67,1]]);
 }finally{
  hook.deregister();clean();
  for(const [k,old]of undo)if(old)Object.defineProperty(globalThis,k,old);else Reflect.deleteProperty(globalThis,k);
 }
});
