import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readyPhysics,len} from '../src/game/physics.ts';
import {CampaignGame} from '../src/game/campaign.ts';
import type {Feedback} from '../src/game/contract.ts';
import type {Cmd} from '../src/game/simulation.ts';
import {readFlair,stampNoteElement} from '../src/presentation/combat-receipts-model.ts';
import {button,input} from './route-tools.ts';
import {fixture,mount,replay} from './armor-019-play.ts';

await readyPhysics();

const moonBooks=fixture('guard-019-moon.json');

type MockSpan={
 className:string;
 textContent:string|null;
 dataset:Record<string,string|undefined>;
 attrs:Record<string,string>;
 children:string[];
 setAttribute(k:string,v:string):void;
 prepend(...nodes:unknown[]):void;
};

function makeMockSpan():MockSpan{
 return {
  className:'',
  textContent:null,
  dataset:{},
  attrs:{},
  children:[],
  setAttribute(k:string,v:string){this.attrs[k]=v;},
  prepend(...nodes:unknown[]){
   for(const n of nodes)this.children.unshift(String(n));
  },
 };
}

function parseHexRgb(hex:string):[number,number,number]{
 const clean=hex.trim().replace(/^#/,'');
 assert.equal(clean.length,6,`expected 6-digit hex color, got ${hex}`);
 return [
  parseInt(clean.slice(0,2),16),
  parseInt(clean.slice(2,4),16),
  parseInt(clean.slice(4,6),16),
 ];
}

function relativeLuminance(hex:string):number{
 const [r,g,b]=parseHexRgb(hex).map(v=>{
  const c=v/255;
  return c<=0.03928?c/12.92:((c+0.055)/1.055)**2.4;
 });
 return 0.2126*r+0.7152*g+0.0722*b;
}

function contrastRatio(fg:string,bg:string):number{
 const l1=relativeLuminance(fg),l2=relativeLuminance(bg);
 return (Math.max(l1,l2)+0.05)/(Math.min(l1,l2)+0.05);
}

function rgbSaturation(hex:string):number{
 const [r,g,b]=parseHexRgb(hex).map(v=>v/255);
 const hi=Math.max(r,g,b),lo=Math.min(r,g,b),d=hi-lo;
 if(d===0)return 0;
 const l=(hi+lo)/2;
 return d/(1-Math.abs(2*l-1));
}

/** Walk toward crab-king and tap a 1-frame ordinary blade slash once within melee reach. */
function landNextOrdinaryCut(g:CampaignGame,maxSteps=200,disallowRecover=false):Feedback{
 const s=g.state;
 let swung=false;
 for(let i=0;i<maxSteps;i++){
  const h=s.hero,b=s.boss!;
  const dx=b.x-h.x,dz=b.z-h.z,d=Math.max(1e-4,Math.hypot(dx,dz));
  const phaseOk=b.phase!=='windup'&&(!disallowRecover||b.phase!=='recover');
  const ready=!swung&&(h.phase==='idle'||h.phase==='walk')&&h.stamina>=10&&d<=1.72&&phaseOk;
  const edges=new Set<Cmd>();
  if(ready){edges.add('attack');swung=true;}
  const beforeIdx=s.events.length;
  g.step(input({x:dx/d,z:dz/d,run:d>1.9,heldAttack:ready,edges}));
  for(let k=beforeIdx;k<s.events.length;k++){
   const e=s.events[k];
   if(e.bladeActionId!==undefined&&e.health?.owner==='crab-king'){
    return e;
   }
   if(swung&&e.kind==='whiff'&&e.source==='hero'){
    swung=false;
   }
  }
  if(swung&&h.phase!=='attack')swung=false;
 }
 throw new Error('Expected ordinary blade cut to connect with crab-king');
}

test('T-CHK-067 正例 1：shieldArmor > 0 带盾状态下普通挥刀命中拍浪蟹产生衰减扣血与硬壳灰字标记（无破绽高光标签）',()=>{
 // A. 主线首次进场 (!moonRematch, shieldArmor = 2, HP = 120)
 const storyEntry=moonBooks['moon-first-ordinary-block'];
 const gStory=mount(storyEntry,'boss');
 try{
  button(gStory,'interact');
  const s=gStory.state;
  assert.equal(s.moonRematch,undefined);
  assert.equal(s.boss?.id,'crab-king');
  assert.equal(s.boss?.hp,120);
  assert.equal(gStory.bossShellLayers,2);

  for(let t=1;t<=215;t++){
   const press=t===198||t===199;
   gStory.step(input({
    x:t<=110?1:0,
    z:0,
    run:true,
    heldAttack:press,
    edges:new Set(t===198?['attack']:[]),
   }));
  }
  const hit=s.events.find(e=>e.bladeActionId!==undefined&&e.health?.owner==='crab-king');
  assert.ok(hit,'expected ordinary blade hit on armored story crab-king');
  assert.deepEqual(hit.health,{before:120,after:107,owner:'crab-king'});
  assert.equal(hit.crabShellState,'armored');
  assert.equal(gStory.bossShellLayers,2);

  const flair=readFlair(hit,s);
  assert.deepEqual(flair,{
   who:'crab-king',
   kind:'armored',
   text:'−13',
   desc:'硬壳减伤，目标受到衰减伤害13',
  });

  const span=makeMockSpan();
  stampNoteElement(span as unknown as HTMLSpanElement,flair!,hit.id,()=>'破绽' as unknown as Node);
  assert.equal(span.className,'ri-combat-note ri-combat-armored');
  assert.equal(span.dataset.rippleFloatingNumber,'armored');
  assert.equal(span.dataset.crabShellState,'armored');
  assert.equal(span.dataset.visualContrast,'shield-grey');
  assert.equal(span.dataset.owner,'crab-king');
  assert.deepEqual(span.children,[],'armored grey float must never attach critical/opening badge');
 }finally{
  gStory.dispose();
 }

 // B. 练习再战进场 (moonRematch = true, foeArmor.layers = 2, 即使处于招式收招 recover 只要壳未破仍保持硬壳灰字无破绽高光)
 const rematchEntry=moonBooks['moon-two-plates'];
 const gRematch=mount(rematchEntry,'boss');
 try{
  button(gRematch,'interact');
  const s=gRematch.state;
  assert.equal(s.moonRematch,true);
  assert.equal(gRematch.bossShellLayers,2);
  for(let n=1;n<=140;n++){
   const x=n<=130?1:0,z=0,J=n===130;
   gRematch.step(input({x,z,run:false,heldAttack:J,edges:J?new Set(['attack']):new Set()}));
  }
  const hit=s.events.find(e=>e.bladeActionId!==undefined&&e.health?.owner==='crab-king');
  assert.ok(hit);
  assert.equal(hit.cutOpening,'recover');
  assert.equal(hit.crabShellState,'armored');
  const flair=readFlair(hit,s);
  assert.equal(flair?.kind,'armored','intact crab shell must suppress gold opening flair until shell breaks to 0');
 }finally{
  gRematch.dispose();
 }
});

test('T-CHK-067 正例 2 & 负例 A：护甲归零瞬间弹出「破壳!」，翻身倒地 2.5s (150 ticks) 内承受全额白字伤害，恢复重新竖壳后自动切回带盾灰字',()=>{
 const rematchEntry=moonBooks['moon-two-plates'];
 let armoredDamage=0;
 const g=mount(rematchEntry,'boss');
 try{
  button(g,'interact');
  const s=g.state;
  assert.equal(s.boss?.hp,120);
  assert.equal(g.bossShellLayers,2);

  // 先在满壳状态下打出一记普通挥刀作为衰减伤害基准 (active 8 或 idle 12)
  const armoredCut=landNextOrdinaryCut(g,200,true);
  armoredDamage=armoredCut.health!.before-armoredCut.health!.after;
  assert.equal(armoredCut.crabShellState,'armored');
  assert.equal(readFlair(armoredCut,s)?.kind,'armored');
  assert.ok(armoredDamage===8||armoredDamage===12,`expected armored ordinary cut damage 8 or 12, got ${armoredDamage}`);
 }finally{
  g.dispose();
 }

 // 2A. 两次破壳重击归零护甲 -> 2.5s (150 ticks) 翻身倒地窗口 -> 普通挥刀全额白字 (23 vs 带盾 8/12)
 const g2=mount(rematchEntry,'boss');
 try{
  button(g2,'interact');
  const s=g2.state;
  const run=replay(g2,rematchEntry.legs);
  const breaks=run.events.filter(e=>e.kind==='break'&&e.target==='boss');
  assert.equal(breaks.length,2);
  for(const brk of breaks){
   assert.deepEqual(readFlair(brk,s),{
    who:'crab-king',
    kind:'break',
    text:'破壳!',
    desc:'敌方护甲已破',
   });
  }

  const firstBreakHit=run.events.find(e=>e.tick===breaks[0].tick&&e.health?.owner==='crab-king');
  assert.ok(firstBreakHit);
  assert.equal(firstBreakHit.crabShellState,'armored');

  const finalBreak=breaks[1];
  assert.equal(finalBreak.armorBreak?.after,0);
  assert.equal(g2.bossShellLayers,0);
  assert.equal(s.boss?.phase,'hurt');
  assert.equal(s.boss?.phaseDuration,150,'toppled stun window must be exactly 150 ticks (2.5s at 60Hz)');

  const breakHit=run.events.find(e=>e.tick===finalBreak.tick&&e.health?.owner==='crab-king');
  assert.ok(breakHit);
  assert.equal(breakHit.crabShellState,'exposed');
  assert.equal(readFlair(breakHit,s)?.kind,'exposed');

  const toppledCut=landNextOrdinaryCut(g2,90);
  assert.ok(toppledCut.tick>=finalBreak.tick&&toppledCut.tick<finalBreak.tick+150,
   `toppled cut tick ${toppledCut.tick} must fall inside [break=${finalBreak.tick}, break+150=${finalBreak.tick+150})`);
  const toppledDamage=toppledCut.health!.before-toppledCut.health!.after;
  assert.equal(toppledDamage,23,'toppled crab-king takes full 23 vulnerable damage vs 8/12 armored');
  assert.ok(toppledDamage>=armoredDamage*1.9,'toppled full damage must clearly exceed armored dampened damage');
  assert.equal(toppledCut.crabShellState,'exposed');

  const toppledFlair=readFlair(toppledCut,s);
  assert.deepEqual(toppledFlair,{
   who:'crab-king',
   kind:'exposed',
   text:'−23',
   desc:'破甲倒地，目标受到全额伤害23',
  });

  const exposedSpan=makeMockSpan();
  stampNoteElement(exposedSpan as unknown as HTMLSpanElement,toppledFlair!,toppledCut.id,()=>'破绽' as unknown as Node);
  assert.equal(exposedSpan.className,'ri-combat-note ri-combat-exposed');
  assert.equal(exposedSpan.dataset.rippleFloatingNumber,'exposed');
  assert.equal(exposedSpan.dataset.crabShellState,'exposed');
  assert.equal(exposedSpan.dataset.visualContrast,'toppled-white');
 }finally{
  g2.dispose();
 }

 // 2B. 负例守卫 A：破甲倒地满 150 ticks (2.5s) 后拍浪蟹恢复起身重新竖起 2 格硬壳 (HP 35 > 12)，再次普通挥刀自动切回带盾衰减灰字
 const gRecover=mount(rematchEntry,'boss');
 try{
  button(gRecover,'interact');
  const s=gRecover.state;
  const run=replay(gRecover,rematchEntry.legs);
  const finalBreak=run.events.filter(e=>e.kind==='break'&&e.target==='boss')[1];
  assert.equal(gRecover.bossShellLayers,0);
  assert.equal(s.boss?.hp,35);

  while(s.tick<finalBreak.tick+150){
   gRecover.step(input());
  }
  assert.notEqual(s.boss?.phase,'hurt','crab-king recovers from toppled stun at breakTick + 150');
  assert.equal(gRecover.bossShellLayers,2,'crab-king re-raises its 2-layer hard shell after recovering from 2.5s topple');

  const postRecoveryCut=landNextOrdinaryCut(gRecover,200,true);
  assert.equal(postRecoveryCut.crabShellState,'armored');
  const postRecoveryFlair=readFlair(postRecoveryCut,s);
  assert.equal(postRecoveryFlair?.kind,'armored','damage float automatically switches back to armored grey once shell re-raises');
  const postRecoveryDamage=postRecoveryCut.health!.before-postRecoveryCut.health!.after;
  assert.ok(postRecoveryDamage===8||postRecoveryDamage===12,`expected post-recovery armored damage 8 or 12, got ${postRecoveryDamage}`);
 }finally{
  gRecover.dispose();
 }
});

test('T-CHK-067 正例 3：主线模式 (!moonRematch) 潮盾弹反削减 shieldArmor 2 -> 1 -> 0，触发「破壳!」、150 ticks 倒地白字及起身恢复灰字',()=>{
 const g=mount(moonBooks['moon-first-ordinary-block'],'boss');
 try{
  button(g,'interact');
  const s=g.state;
  assert.equal(s.moonRematch,undefined);
  assert.equal(g.bossShellLayers,2);
  g.journey.skills.push('tide');

  let zeroTick=-1;
  for(let t=1;t<=650&&zeroTick<0;t++){
   const h=s.hero,b=s.boss!;
   const q=g.journey.projectiles.find(p=>!p.reflected&&len(h,p)<0.72);
   const melee=s.cue&&b.phase==='active'&&(
    (s.bossMove==='slam'&&b.phaseT>=12&&b.phaseT<=14)||
    (s.bossMove==='sweep'&&b.phaseT>=5&&b.phaseT<=8)
   );
   const dx=b.x-h.x,dz=b.z-h.z,d=Math.max(1e-4,Math.hypot(dx,dz));
   const tap=Boolean((q||melee)&&h.phase!=='guard'&&h.stamina>=15);
   const hold=tap||(h.phase==='guard'&&h.phaseT<6);
   const edges=new Set<Cmd>(tap?['guard']:[]);
   if(h.hp<55&&g.tea)edges.add('tea');
   const walkIn=t<=110||(!s.cue&&b.phase!=='hurt'&&d>2.1);
   const prevLayers=g.bossShellLayers;
   g.step(input({
    x:walkIn?dx/d:0,
    z:walkIn?dz/d:0,
    run:t<=110,
    heldGuard:hold,
    edges,
   }));
   if(prevLayers!==0&&g.bossShellLayers===0){
    zeroTick=s.tick;
   }
  }
  assert.ok(zeroTick>0,'parry / reflected bubbles must break story crab-king shieldArmor from 2 to 0');
  assert.equal(s.boss?.phase,'hurt');
  assert.equal(s.boss?.phaseDuration,150,'story crab-king also topples for 150 ticks (2.5s) when shieldArmor hits 0');

  const breakEvents=s.events.filter(e=>e.tick===zeroTick&&e.kind==='break');
  assert.equal(breakEvents.length,1);
  assert.equal(readFlair(breakEvents[0],s)?.text,'破壳!');

  const reflectHit=s.events.find(e=>e.tick===zeroTick&&e.health?.owner==='crab-king');
  if(reflectHit){
   assert.equal(reflectHit.crabShellState,'exposed');
   assert.equal(readFlair(reflectHit,s)?.kind,'exposed');
  }

  // 倒地 150 ticks 期间上前补一刀普通斩击 -> 全额白字 (weapon=1 + wind tone: 22 * 1.1 = 24)
  const toppledStoryCut=landNextOrdinaryCut(g,90);
  assert.ok(toppledStoryCut.tick<zeroTick+150);
  assert.equal(toppledStoryCut.crabShellState,'exposed');
  assert.equal(readFlair(toppledStoryCut,s)?.kind,'exposed');
  assert.equal(toppledStoryCut.health!.before-toppledStoryCut.health!.after,24);

  // 跨过 zeroTick + 150 后起身重竖硬壳 -> 飘字自动切回带盾灰字
  while(s.tick<zeroTick+150)g.step(input());
  assert.equal(g.bossShellLayers,2);
  const recoveredStoryCut=landNextOrdinaryCut(g,200,true);
  assert.equal(recoveredStoryCut.crabShellState,'armored');
  assert.equal(readFlair(recoveredStoryCut,s)?.kind,'armored');
 }finally{
  g.dispose();
 }
});

test('T-CHK-067 负例守卫 B：普通挥空与破壳重击打空严格 0 飘字，正面硬壳格挡不产生任何扣血飘字',()=>{
 // 1. 破壳重击打空 (moon-rematch-empty)
 const emptyRematch=moonBooks['moon-rematch-empty'];
 const gHeavyMiss=mount(emptyRematch,'boss');
 try{
  button(gHeavyMiss,'interact');
  const z=replay(gHeavyMiss,emptyRematch.legs);
  assert.ok(z.events.some(e=>e.kind==='heavy-impact'));
  const flairs=z.events.map(e=>readFlair(e,gHeavyMiss.state)).filter(Boolean);
  assert.equal(flairs.length,0,'heavy whiff on crab-king must spawn strictly 0 floating tags');
  assert.equal(gHeavyMiss.state.boss?.hp,120);
  assert.equal(gHeavyMiss.bossShellLayers,2);
 }finally{
  gHeavyMiss.dispose();
 }

 // 2. 普通挥刀挥空 (远离拍浪蟹与背对拍浪蟹挥刀)
 const storyEntry=moonBooks['moon-first-ordinary-block'];
 const gOrdMiss=mount(storyEntry,'boss');
 try{
  button(gOrdMiss,'interact');
  const s=gOrdMiss.state;
  const startEventCount=s.events.length;
  for(let t=1;t<=45;t++){
   const tap=t===2||t===24;
   gOrdMiss.step(input({x:tap?-1:0,z:0,heldAttack:tap,edges:tap?new Set(['attack']):new Set()}));
  }
  const recent=s.events.slice(startEventCount);
  assert.ok(recent.filter(e=>e.kind==='whiff'&&e.source==='hero').length>=2,'expected at least 2 hero blade whiffs');
  const flairs=recent.map(e=>readFlair(e,s)).filter(Boolean);
  assert.equal(flairs.length,0,'ordinary blade whiffs must spawn strictly 0 floating numbers');
  assert.equal(s.boss?.hp,120);
 }finally{
  gOrdMiss.dispose();
 }

 // 3. 正面蓄力硬壳格挡只弹出「格挡!」文字标签，绝无数值伤害飘字
 const gBlock=mount(storyEntry,'boss');
 try{
  button(gBlock,'interact');
  const s=gBlock.state;
  const blockRun=replay(gBlock,storyEntry.legs);
  const crabFlairs=blockRun.events
   .map(e=>readFlair(e,s))
   .filter((q):q is NonNullable<ReturnType<typeof readFlair>>=>!!q&&q.who==='crab-king');
  assert.ok(crabFlairs.some(q=>q.kind==='block'&&q.text==='格挡!'));
  assert.ok(!crabFlairs.some(q=>q.kind==='armored'||q.kind==='exposed'||q.kind==='enemy'||q.kind==='opening'),
   'frontal shell block with 0 damage must never emit numeric damage float');
 }finally{
  gBlock.dispose();
 }
});

test('T-CHK-067 视觉对比度定量核验：带盾衰减灰字 (.ri-combat-armored) 与破甲倒地白字 (.ri-combat-exposed) 在亮度、字号、字重、描边厚度上对比鲜明',()=>{
 const css=readFileSync(new URL('../src/presentation/combat-receipts.css',import.meta.url),'utf8');
 const blockOf=(selector:string)=>{
  const escaped=selector.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const m=css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`));
  assert.ok(m,`missing CSS rule for ${selector}`);
  return m[1];
 };

 const armoredBlock=blockOf('.ri-combat-armored');
 const exposedBlock=blockOf('.ri-combat-exposed');
 const breakBlock=blockOf('.ri-combat-break');

 const readProp=(block:string,re:RegExp,label:string)=>{
  const m=block.match(re);
  assert.ok(m,`expected ${label} in CSS block: ${block}`);
  return m;
 };

 const armoredColor=readProp(armoredBlock,/(?:^|;)color:(#[0-9a-fA-F]{6})/,'.ri-combat-armored color')[1];
 const exposedColor=readProp(exposedBlock,/(?:^|;)color:(#[0-9a-fA-F]{6})/,'.ri-combat-exposed color')[1];
 const armoredSize=Number(readProp(armoredBlock,/font-size:(\d+(?:\.\d+)?)px/,'.ri-combat-armored font-size')[1]);
 const exposedSize=Number(readProp(exposedBlock,/font-size:(\d+(?:\.\d+)?)px/,'.ri-combat-exposed font-size')[1]);
 const armoredWeight=Number(readProp(armoredBlock,/font-weight:(\d+)/,'.ri-combat-armored font-weight')[1]);
 const exposedWeight=Number(readProp(exposedBlock,/font-weight:(\d+)/,'.ri-combat-exposed font-weight')[1]);
 const armoredStrokeMatch=readProp(armoredBlock,/-webkit-text-stroke:(\d+(?:\.\d+)?)px\s+(#[0-9a-fA-F]{6})/,'.ri-combat-armored stroke');
 const exposedStrokeMatch=readProp(exposedBlock,/-webkit-text-stroke:(\d+(?:\.\d+)?)px\s+(#[0-9a-fA-F]{6})/,'.ri-combat-exposed stroke');
 const armoredStrokePx=Number(armoredStrokeMatch[1]),armoredStrokeHex=armoredStrokeMatch[2];
 const exposedStrokePx=Number(exposedStrokeMatch[1]),exposedStrokeHex=exposedStrokeMatch[2];

 // 1. 冷灰钢蓝低饱和色校验 + 无暴击高光光晕 + 背景可读描边
 const [ar,ag,ab]=parseHexRgb(armoredColor);
 assert.ok(ab>ag&&ag>=ar,`expected cool steel-blue grey (B > G >= R), got ${armoredColor}`);
 const sat=rgbSaturation(armoredColor);
 assert.ok(sat<=0.25,`expected low-saturation armored grey (<= 0.25), got ${sat.toFixed(3)}`);
 assert.ok(contrastRatio(armoredColor,armoredStrokeHex)>=4.5,
  `armored grey fill ${armoredColor} against outline ${armoredStrokeHex} must remain >= 4.5:1 readable`);
 assert.match(armoredBlock,/filter:none/);
 const armoredShadow=readProp(armoredBlock,/text-shadow:([^;]+)/,'.ri-combat-armored text-shadow')[1];
 assert.doesNotMatch(armoredShadow,/0\s+0\s+[1-9]\d*px/,'armored grey float must not carry a critical glow halo');

 // 2. 高亮度纯白/暖白 + 大号粗体 + 深墨厚描边 vs 带盾灰字强对比
 const lumArmored=relativeLuminance(armoredColor);
 const lumExposed=relativeLuminance(exposedColor);
 assert.ok(lumExposed>=0.95,`expected high-luminance white (>= 0.95), got ${lumExposed.toFixed(3)}`);
 assert.ok(lumArmored>=0.22&&lumArmored<=0.45,`expected mid-low muted luminance for armored grey, got ${lumArmored.toFixed(3)}`);
 assert.ok(lumExposed/lumArmored>=2.5,
  `expected exposed/armored luminance ratio >= 2.5x, got ${(lumExposed/lumArmored).toFixed(2)}x`);
 assert.ok(contrastRatio(exposedColor,exposedStrokeHex)>=15,
  `expected exposed white vs deep-ink stroke contrast >= 15:1, got ${contrastRatio(exposedColor,exposedStrokeHex).toFixed(2)}:1`);

 assert.ok(exposedSize/armoredSize>=1.5,
  `expected exposed/armored font-size ratio >= 1.5x, got ${exposedSize}px / ${armoredSize}px = ${(exposedSize/armoredSize).toFixed(2)}x`);
 assert.ok(exposedWeight-armoredWeight>=200,
  `expected exposed/armored font-weight delta >= 200, got ${exposedWeight} vs ${armoredWeight}`);
 assert.ok(exposedStrokePx/armoredStrokePx>=1.75,
  `expected exposed/armored stroke thickness ratio >= 1.75x, got ${exposedStrokePx}px / ${armoredStrokePx}px = ${(exposedStrokePx/armoredStrokePx).toFixed(2)}x`);

 // 3. 紧凑横屏视口 (@media (max-height:500px)) 同样保持 >= 1.5x 字号缩放比
 const mediaMatch=css.match(/@media\s*\(max-height:500px\)\s*\{([\s\S]*)\}\s*$/);
 assert.ok(mediaMatch,'expected @media (max-height:500px) responsive block');
 const mediaCss=mediaMatch[1];
 const compactArmored=Number(mediaCss.match(/\.ri-combat-armored\{font-size:(\d+)px\}/)?.[1]??0);
 const compactExposed=Number(mediaCss.match(/\.ri-combat-exposed\{font-size:(\d+)px\}/)?.[1]??0);
 assert.ok(compactArmored>0&&compactExposed>0&&compactExposed/compactArmored>=1.5,
  `expected compact exposed/armored font-size ratio >= 1.5x, got ${compactExposed}px / ${compactArmored}px`);

 // 4. 「破壳!」提示高对比可读性
 const breakBg=readProp(breakBlock,/background:(#[0-9a-fA-F]{6})/,'.ri-combat-break background')[1];
 const breakFg=readProp(breakBlock,/color:(#[0-9a-fA-F]{6})/,'.ri-combat-break color')[1];
 assert.ok(contrastRatio(breakFg,breakBg)>=10,'破壳! badge must have >= 10:1 WCAG AAA contrast');
});
