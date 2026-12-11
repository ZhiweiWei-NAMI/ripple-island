import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {Euler,Vector3,type SkinnedMesh} from 'three';
import {readyPhysics} from '../src/game/physics.ts';
import {CampaignGame} from '../src/game/campaign.ts';
import {pawn} from '../src/game/simulation.ts';
import {newFoeArmor,foeArmorRaised} from '../src/game/foe-armor.ts';
import {
 BELL_SKIRT_BRACE_TICKS,
 BELL_SKIRT_PUSH_TICKS,
 BELL_SKIRT_SHUDDER_TICKS,
 bellSkirtBodyReply,
 bellSkirtReceipt,
 drawBellSkirtSparks,
 presentsBellSkirt,
} from '../src/game/bell-skirt.ts';
import {actorCatalog,originalBodySource} from '../src/actors/creatures.ts';
import {displayFieldCast} from '../src/actors/fieldContactCast.ts';
import {FoeHitWhite} from '../src/actors/FoeHitWhite.ts';
import {makeCourier} from '../src/actors/courier.ts';
import {CourierPose} from '../src/actors/pose.ts';
import {isBronzeStop} from '../src/fx/clapper-contact.ts';
import {button,input} from './route-tools.ts';
import {fixture,mount,replay,type Leg} from './armor-019-play.ts';

// Node's test runner does not import TSX/CSS. Exercise the exact exported
// label classifier used by the live React component, not a test-side copy
// of its rule. Its declaration is deliberately pure and needs no UI imports.
const flairModuleUrl=new URL('../src/presentation/CombatReceipts.tsx',import.meta.url);
const flairSource=ts.createSourceFile('CombatReceipts.tsx',readFileSync(flairModuleUrl,'utf8'),
 ts.ScriptTarget.ES2022,true,ts.ScriptKind.TSX);
const declarations=flairSource.statements.filter((node):node is ts.FunctionDeclaration=>
 ts.isFunctionDeclaration(node)&&node.name?.text==='readFlair'&&
 !!node.modifiers?.some(mod=>mod.kind===ts.SyntaxKind.ExportKeyword));
assert.equal(declarations.length,1,'one production readFlair classifier is required');
const flairJs=ts.transpileModule(declarations[0].getText(flairSource),{
 compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022,isolatedModules:true},
}).outputText;
const {readFlair}:Pick<typeof import('../src/presentation/CombatReceipts.tsx'),'readFlair'>=
 await import('data:text/javascript,'+encodeURIComponent(flairJs));

await readyPhysics();

const books=fixture('guard-019-field.json');
const stageFront=books['purple-practice-front-windup-direct'];
const stageBreak=books['purple-practice-owned-plate-hit'];
const purpleKeys:Leg[]=JSON.parse(
 readFileSync(new URL('./fixtures/guard-ordinary-skin-inputs.json',import.meta.url),'utf8'),
).purple;
const swingIdx=purpleKeys.findIndex(x=>x[2]?.includes('J'));
const approachBefore=purpleKeys.slice(0,swingIdx);
const frontSwingAfter=purpleKeys.slice(swingIdx);

function beginSkirmish(entry=stageFront){
 const g=mount(entry,'skirmish');
 button(g,'interact');
 assert.equal(g.state.boss?.id,'bell-shell');
 return g;
}

/** Two ordinary westward whiffs in the live optional arena, followed by
 * walking out through the actual exit and re-entering. The paid Wind rhythm
 * persists but the original enemies start together again. No writes to state. */
function earnWindSwings(g:CampaignGame,count:1|2=2){
 const taps:Leg[]=Array.from({length:count},()=>[[5,1,'J'],[8,27,'']] as Leg[]).flat();
 const first=replay(g,taps).events;
 assert.equal(first.filter(e=>e.kind==='swing'&&e.source==='hero').length,count);
 assert.equal(first.filter(e=>e.kind==='whiff'&&e.source==='hero').length,count);
 assert.equal(g.journey.windBeat,count);
 assert.equal(g.journey.ordinaryBeat,0);
 for(let n=0;n<95&&g.state.context?.id!=='return';n++)g.step(input({x:-1}));
 assert.equal(g.state.context?.id,'return');
 button(g,'interact');assert.equal(g.state.context?.id,'skirmish');
 button(g,'interact');assert.equal(g.journey.region,'arena');
 assert.equal(g.journey.windBeat,count);
 assert.equal(g.journey.ordinaryBeat,0);
 assert.equal(g.state.boss?.hp,32);
}

function measureBellPose(g:CampaignGame){
 const b=g.state.boss!;
 const w=displayFieldCast(g.state,b).world;
 w.updateMatrixWorld(true);
 const m=w.getObjectByName('moss.cast.bell-shell.folded-and-bound') as SkinnedMesh;
 const source=originalBodySource(m)!;
 const hinge=m.skeleton.bones.find(x=>x.name.endsWith('.shell.hinge'))!;
 const body=m.skeleton.bones.find(x=>x.name.endsWith('.body'))!;
 const hingeEuler=new Euler().setFromQuaternion(hinge.quaternion,'YXZ');
 const bodyEuler=new Euler().setFromQuaternion(body.quaternion,'YXZ');
 const hingeIdx=source.b.findIndex(x=>x[0]==='shell.hinge');
 const v=new Vector3(),local=new Vector3(),invWorld=w.matrixWorld.clone().invert();
 let frontRimLocal=new Vector3(0,0,-Infinity),topCrownLocal=new Vector3(0,-Infinity,0);
 for(let f=0;f<source.f.length;f++){
  const face=source.f[f];
  for(let k=0;k<3;k++){
   const bv=source.v[face[k]];
   if(bv.length===4&&bv[3]===hingeIdx){
    m.getVertexPosition(f*3+k,v).applyMatrix4(m.matrixWorld);
    local.copy(v).applyMatrix4(invWorld);
    if(bv[2]>390)frontRimLocal=local.clone();
    if(bv[1]>1195)topCrownLocal=local.clone();
   }
  }
 }
 return {
  m,
  source,
  hingePos:hinge.position.clone(),
  hingeQuat:hinge.quaternion.clone(),
  hingeRx:hingeEuler.x,
  hingeRz:hingeEuler.z,
  bodyPos:body.position.clone(),
  bodyRx:bodyEuler.x,
  frontRimLocal,
  topCrownLocal,
 };
}

test('T-CHK-079 State 1 (打中破入 — 推开钟裙): 破绽窗口、举裙绕背与正面破壳重击均显著向后掀开钟裙并后仰，同步扣血、闪白与伤害飘字',t=>{
 // 1A: 破绽窗口 (recover) 命中 vs 未出刀同帧对照
 const gRecover=beginSkirmish(),gControl=beginSkirmish();
 try{
  const head:Leg[]=[...approachBefore,[8,64,'']],silent:Leg[]=frontSwingAfter.map(([d,n])=>[d,n,'']);
  replay(gRecover,head);replay(gControl,head);
  const hit=replay(gRecover,frontSwingAfter).events.find(e=>e.health?.owner==='bell-shell')!;
  replay(gControl,silent);
  assert.ok(hit,'recover opening cut must hit bell-shell');
  assert.deepEqual(hit.health,{owner:'bell-shell',before:32,after:5});
  assert.equal(hit.cutOpening,'recover');
  assert.ok(!gRecover.state.events.some(bellSkirtReceipt));

  // 同步闪白与破绽飘字验证
  const white=new FoeHitWhite('logical');
  white.observe(gRecover.state);
  assert.equal(white.weight('bell-shell',hit.tick),0.72);
  const flair=readFlair(hit,gRecover.state);
  assert.deepEqual(flair,{who:'bell-shell',kind:'opening',text:'−27',desc:'击中破绽，目标受到伤害27'});

  for(let i=0;i<3;i++){gRecover.step(input());gControl.step(input());}
  const reply=bellSkirtBodyReply(gRecover.state,gRecover.state.boss!);
  assert.equal(reply?.kind,'push');
  assert.ok(reply!.push>0.95);
  assert.equal(reply!.brace,0);
  assert.equal(reply!.shudder,0);
  assert.equal(bellSkirtBodyReply(gControl.state,gControl.state.boss!),undefined);

  const struck=measureBellPose(gRecover),base=measureBellPose(gControl);
  const dPitch=struck.hingeRx-base.hingeRx;
  const dHingeY=struck.hingePos.y-base.hingePos.y;
  const dHingeZ=struck.hingePos.z-base.hingePos.z;
  const dBodyRx=struck.bodyRx-base.bodyRx;
  const dBodyZ=struck.bodyPos.z-base.bodyPos.z;
  const dRimY=struck.frontRimLocal.y-base.frontRimLocal.y;
  const dRimZ=struck.frontRimLocal.z-base.frontRimLocal.z;

  assert.ok(dPitch<-0.40,`skirt must flip backward/upward (dPitch=${dPitch})`);
  assert.ok(dHingeY>0.08&&dHingeZ<-0.07,`hinge must lift and push back (dy=${dHingeY}, dz=${dHingeZ})`);
  assert.ok(dBodyRx<-0.12&&dBodyZ<-0.035,`body must lean and recoil backward (dBodyRx=${dBodyRx}, dBodyZ=${dBodyZ})`);
  assert.ok(dRimY>0.22&&dRimZ<-0.25,`front rim must flip high and back (dRimY=${dRimY}, dRimZ=${dRimZ})`);
  t.diagnostic(JSON.stringify({case:'1A-recover',dPitch,dHingeY,dHingeZ,dBodyRx,dBodyZ,dRimY,dRimZ}));
 }finally{gRecover.dispose();gControl.dispose();}

 // 1B: 举裙期间绕背普攻命中 (foeArmorRaised === true 但处于背后，不触发正面挡刀而直接破入掀裙)
 const gFlank=beginSkirmish();
 try{
  replay(gFlank,approachBefore);
  const b=gFlank.state.boss!,h=gFlank.state.hero;
  // 先在钟壳兽举裙蓄力初期翻滚绕至其侧后方、转身对准背部并贴近，在其举裙窗口内从背后出刀
  let flankedReady=false;
  for(let guardWait=0;guardWait<260;guardWait++){
   if(b.phase==='windup'&&b.phaseT<=4){
    const backX=-Math.sin(b.attackYaw),backZ=-Math.cos(b.attackYaw);
    const tangX=-Math.cos(b.attackYaw),tangZ=Math.sin(b.attackYaw);
    const rx=backX*0.55+tangX*0.83,rz=backZ*0.55+tangZ*0.83,rl=Math.hypot(rx,rz)||1;
    gFlank.step(input({x:rx/rl,z:rz/rl,heldDodge:true,edges:new Set(['dodge'])}));
    for(let d=0;d<15;d++)gFlank.step(input({x:backX*0.7+tangX*0.4,z:backZ*0.7+tangZ*0.4,run:true}));
    for(let c=0;c<12;c++){
     const ax=b.x-h.x,az=b.z-h.z,al=Math.hypot(ax,az)||1;
     gFlank.step(input({x:ax/al,z:az/al,run:al>1.05}));
    }
    if(foeArmorRaised(b)&&!presentsBellSkirt(gFlank.state,h,b)){flankedReady=true;break;}
   }
   const toX=b.x-h.x,toZ=b.z-h.z,dist=Math.hypot(toX,toZ)||1;
   gFlank.step(input({x:dist>1.35?toX/dist:0,z:dist>1.35?toZ/dist:0,run:true}));
  }
  assert.ok(flankedReady,'hero must reach flank/rear and face bell-shell while skirt is raised');
  assert.ok(foeArmorRaised(b),'bell-shell skirt remains raised at flank strike commitment');
  assert.equal(presentsBellSkirt(gFlank.state,h,b),false,'hero is outside front bell-skirt cone');

  const aimX=b.x-h.x,aimZ=b.z-h.z,aimLen=Math.hypot(aimX,aimZ)||1;
  const beforeHp=b.hp,cutTickStart=gFlank.state.tick;
  gFlank.step(input({x:aimX/aimLen,z:aimZ/aimLen,heldAttack:true,edges:new Set(['attack'])}));
  let flankHit;
  for(let i=0;i<14;i++){
   gFlank.step(input());
   flankHit??=gFlank.state.events.find(e=>e.tick>cutTickStart&&e.health?.owner==='bell-shell');
   if(flankHit)break;
  }
  assert.ok(flankHit,'flanking ordinary cut must damage bell-shell while skirt is raised in front');
  assert.ok(b.hp<beforeHp);
  assert.equal(b.foeArmor?.layers,1,'flank cut bypasses rather than breaking front armor');
  assert.ok(!gFlank.state.events.some(e=>e.tick>cutTickStart&&bellSkirtReceipt(e)));
  const white=new FoeHitWhite('logical');
  white.observe({...gFlank.state,tick:flankHit.tick});
  assert.equal(white.weight('bell-shell',flankHit.tick),0.72);
  const flair=readFlair(flankHit,gFlank.state);
  assert.equal(flair?.who,'bell-shell');
  assert.equal(flair?.kind,'enemy');

  for(let i=0;i<3;i++)gFlank.step(input());
  const reply=bellSkirtBodyReply(gFlank.state,b);
  assert.equal(reply?.kind,'push');
  assert.ok(reply!.push>0.8);
  assert.equal(reply!.brace,0);
  t.diagnostic(JSON.stringify({case:'1B-flank',hpBefore:beforeHp,hpAfter:b.hp,push:reply?.push,flair:flair?.text}));
 }finally{gFlank.dispose();}

 // 1C: 正面重击破壳命中 (heavy shell-break) -> 钟裙大幅后掀 + 破壳飘字
 const gBreak=beginSkirmish(stageBreak);
 try{
  const run=replay(gBreak,stageBreak.legs);
  const brk=run.events.find(e=>e.armorBreak?.material==='bell-skirt')!;
  const dmg=run.events.find(e=>e.tick===brk.tick&&e.health?.owner==='bell-shell')!;
  assert.ok(brk&&dmg,'heavy attack must emit both break and HP damage receipt');
  assert.deepEqual(dmg.health,{owner:'bell-shell',before:32,after:1});
  assert.equal(gBreak.state.boss?.foeArmor?.layers,0);
  assert.equal(presentsBellSkirt(gBreak.state,gBreak.state.hero,gBreak.state.boss!),false,'broken skirt never blocks front cuts again');
  assert.deepEqual(readFlair(brk,gBreak.state),{who:'bell-shell',kind:'break',text:'破壳!',desc:'敌方护甲已破'});
  assert.deepEqual(readFlair(dmg,gBreak.state),{who:'bell-shell',kind:'enemy',text:'−31',desc:'目标受到伤害31'});

  const white=new FoeHitWhite('logical');
  white.observe({...gBreak.state,tick:dmg.tick});
  assert.equal(white.weight('bell-shell',dmg.tick),0.72);

  // 回放到破壳后第 3 帧核验 3D 钟裙向后掀开姿态（绝不下压闭合）
  const gBreakPose=beginSkirmish(stageBreak);
  try{
   let prev='';
   const dirs=[[1,0],[1,-1],[1,1],[0,-1],[0,1],[-1,0],[-1,-1],[-1,1],[0,0]];
   for(const [d,n,held=''] of stageBreak.legs){
    for(let i=0;i<n;i++){
     const [x,z]=dirs[d],mag=Math.max(1,Math.hypot(x,z));
     const edges=new Set<'attack'>();
     if(held.includes('J')&&!prev.includes('J'))edges.add('attack');
     gBreakPose.step(input({x:x/mag,z:z/mag,heldAttack:held.includes('J'),edges}));
     prev=held;
     if(gBreakPose.state.tick===brk.tick+3){
      const reply=bellSkirtBodyReply(gBreakPose.state,gBreakPose.state.boss!);
      assert.equal(reply?.kind,'push');
      assert.ok(reply!.push>0.95);
      const pose=measureBellPose(gBreakPose);
      assert.ok(pose.hingeRx<-0.55,`broken hurt skirt must flip open backward, got rx=${pose.hingeRx}`);
      assert.ok(pose.hingePos.y>0.06&&pose.hingePos.z<-0.20);
     }
    }
   }
  }finally{gBreakPose.dispose();}
 }finally{gBreak.dispose();}
});

test('T-CHK-079 State 2 (正面被挡 — 钟裙顶住刀刃): 压低前顶迎向刀刃、短促刚性顶刀微震、弹刀火花与金属闷响，含第 3 刀回风斩跟进亦严密格挡不漏伤，且三维形变与状态一严格反向',t=>{
 const gBlock=beginSkirmish(),gUnstruck=beginSkirmish();
 const heroRig=makeCourier(),courierPose=new CourierPose(heroRig);
 try{
  // Earn both previous swings; keep the no-third-cut comparison on the
  // exact same route, with its untouched target and true impact timing.
  earnWindSwings(gBlock);
  earnWindSwings(gUnstruck);
  replay(gBlock,approachBefore);
  replay(gUnstruck,approachBefore);

  let prev='';
  const dirs=[[1,0],[1,-1],[1,1],[0,-1],[0,1],[-1,0],[-1,-1],[-1,1],[0,0]];
  const tipBeforeImpact=new Vector3(),tipAtImpact=new Vector3(),tipRebounded=new Vector3();
  let blockEvent;
  const shudderSamples:number[]=[];
  const bracePoses:ReturnType<typeof measureBellPose>[]=[];
  const unstruckPoses:ReturnType<typeof measureBellPose>[]=[];
  const extendedSwing:Leg[]=[...frontSwingAfter,[8,16,'']];

  for(const [d,n,held=''] of extendedSwing){
   for(let i=0;i<n;i++){
    const [x,z]=dirs[d],mag=Math.max(1,Math.hypot(x,z));
    const edges=new Set<'attack'>();
    if(held.includes('J')&&!prev.includes('J'))edges.add('attack');
    if(!blockEvent)heroRig.named['moss.hero.knife.tip'].getWorldPosition(tipBeforeImpact);
    gBlock.step(input({x:x/mag,z:z/mag,heldAttack:held.includes('J'),edges}));
    gUnstruck.step(input({x:x/mag,z:z/mag}));
    prev=held;
    courierPose.update(gBlock.state);

    const fresh=gBlock.state.events.find(e=>e.tick===gBlock.state.tick&&bellSkirtReceipt(e));
    if(fresh){
     blockEvent=fresh;
     heroRig.named['moss.hero.knife.tip'].getWorldPosition(tipAtImpact);
    }else if(blockEvent){
     const age=gBlock.state.tick-blockEvent.tick;
     const reply=bellSkirtBodyReply(gBlock.state,gBlock.state.boss!);
     if(age<=BELL_SKIRT_SHUDDER_TICKS){
      assert.equal(reply?.kind,'brace');
      assert.equal(reply?.push,0);
      shudderSamples.push(reply!.shudder);
     }
     if(age===3){
      bracePoses.push(measureBellPose(gBlock));
      unstruckPoses.push(measureBellPose(gUnstruck));
     }
     if(age===4){
      heroRig.named['moss.hero.knife.tip'].getWorldPosition(tipRebounded);
     }
     if(age>=BELL_SKIRT_BRACE_TICKS){
      assert.equal(reply,undefined,'brace must damp cleanly back to rest after BELL_SKIRT_BRACE_TICKS');
     }
    }
   }
  }

  assert.ok(blockEvent,'frontal ordinary cut must contact raised shell.hinge triangle and emit block');
  const b=gBlock.state.boss!;
  // 零掉血（含回风斩跟进后依然 32/32 满血）、零破甲、零闪白
  assert.equal(b.hp,32,'bell-shell must lose 0 HP on frontal block even when 3rd-cut wind follow-up fires');
  assert.equal(b.foeArmor?.layers,1);
  assert.ok(gBlock.state.events.some(e=>e.kind==='wind-release'),'3rd swing still released Wind');
  assert.ok(!gBlock.state.events.some(e=>e.health?.owner==='bell-shell'||e.armorBreak));

  const white=new FoeHitWhite('logical');
  white.observe({...gBlock.state,tick:blockEvent.tick});
  assert.equal(white.weight('bell-shell',blockEvent.tick),0,'blocked cut must never flash hit-white');
  assert.deepEqual(readFlair(blockEvent,gBlock.state),{
   who:'bell-shell',
   kind:'block',
   text:'格挡!',
   desc:'敌方成功格挡，这一击无伤',
  });

  // 金属闷响路由与弹刀火花核验
  assert.equal(isBronzeStop(blockEvent),true,'bell-skirt block must trigger damped metallic bronze-stop voice');
  const sparkColors=new Set<string>();
  let sparkStrokes=0;
  assert.equal(drawBellSkirtSparks(blockEvent,2,(_x,_y,_xx,_yy,_w,col)=>{sparkStrokes++;sparkColors.add(col);}),true);
  assert.ok(sparkStrokes>=12&&sparkColors.has('#664d5e')&&sparkColors.has('#f5ce8f')&&sparkColors.has('#fff4d2'));

  // 手腕与刀尖物理弹回核验
  const forwardVec=tipAtImpact.clone().sub(tipBeforeImpact);
  const reboundVec=tipRebounded.clone().sub(tipAtImpact);
  assert.ok(tipRebounded.distanceTo(tipAtImpact)>0.08,'hero blade tip must physically rebound away from skirt');
  assert.ok(forwardVec.dot(reboundVec)<0,'hero blade tip velocity must reverse on skirt impact');

  // 短促刚性顶刀微震（正负高频交替 + 8 帧内阻尼衰减）
  assert.equal(shudderSamples.length,BELL_SKIRT_SHUDDER_TICKS);
  assert.ok(Math.max(...shudderSamples)>0.5&&Math.min(...shudderSamples)<-0.15,'shudder must oscillate rigidly across +/-');
  assert.ok(Math.abs(shudderSamples.at(-1)!)<0.05,'shudder must damp cleanly toward 0 by end of shudder window');

  // 3D 姿态定量验证：钟裙压低（+Δrx, -Δy）并前顶迎向刀刃（+Δz），与状态一（-Δrx, +Δy, -Δz）严格反向
  const braced=bracePoses[0],unstruck=unstruckPoses[0];
  const braceDPitch=braced.hingeRx-unstruck.hingeRx;
  const braceDHinge=braced.hingePos.clone().sub(unstruck.hingePos);
  const braceDRim=braced.frontRimLocal.clone().sub(unstruck.frontRimLocal);
  assert.ok(braceDPitch>0.18,`skirt must press downward into blade (+dPitch=${braceDPitch})`);
  assert.ok(braceDHinge.y<-0.025&&braceDHinge.z>0.04,`hinge must press down and forward (dy=${braceDHinge.y}, dz=${braceDHinge.z})`);
  assert.ok(braceDRim.y<-0.08&&braceDRim.z>0.12,`front rim must lower and thrust forward toward blade (dRimY=${braceDRim.y}, dRimZ=${braceDRim.z})`);

  // 与状态一（push）直接做三维位移向量与俯仰角反向点积验证
  const pushVec=new Vector3(0,0.095,-0.085).normalize();
  const braceVec=new Vector3(0,braceDHinge.y,braceDHinge.z).normalize();
  const cosine=pushVec.dot(braceVec);
  assert.ok(cosine<-0.92,`State 1 push and State 2 brace translations must be nearly 180° opposite (cos=${cosine})`);
  t.diagnostic(JSON.stringify({braceDPitch,braceDHinge:braceDHinge.toArray(),braceDRim:braceDRim.toArray(),cosine,shudderSamples}));
 }finally{
  heroRig.dispose();
  gBlock.dispose();
  gUnstruck.dispose();
 }
});

test('a paid third cut rebounded before the skirt lowered: the original action still cannot hit that foe with Wind',t=>{
 const g=beginSkirmish();
 try{
  earnWindSwings(g);
  const run=replay(g,[...approachBefore,[8,35,''],...frontSwingAfter,[8,16,'']]);
  const blocked=run.events.find(bellSkirtReceipt);
  const gust=run.events.find(e=>e.kind==='wind-release');
  assert.ok(blocked&&gust);
  assert.equal(blocked.bladeActionId,gust.originCutActionId);
  assert.equal(blocked.epoch,gust.epoch);
  assert.equal(blocked.bellSkirtFace,2199);
  assert.equal(gust.tick-blocked.tick,5);
  const phase=(tick:number)=>run.motion.find(x=>x.tick===tick)!.foes.find(f=>f.id==='bell-shell')!;
  assert.equal(phase(blocked.tick).raised,true);
  assert.equal(phase(gust.tick).state,'active');
  assert.equal(phase(gust.tick).raised,false);
  assert.equal(phase(gust.tick).hp,32);
  assert.ok(!run.events.some(e=>e.kind==='wind-contact'&&e.targetId==='bell-shell'));
  assert.deepEqual(run.events.find(e=>e.kind==='wind-contact'&&e.targetId==='echo-bat')?.health,
    {owner:'echo-bat',before:29,after:18});
  t.diagnostic(JSON.stringify({block:blocked.tick,wind:gust.tick,action:gust.originCutActionId,
    face:blocked.bellSkirtFace,stillRaised:phase(gust.tick).raised}));
 }finally{g.dispose();}
});

function liveWindFromHere(g:CampaignGame){
 const s=g.state,h=s.hero,b=s.boss!,dx=b.x-h.x,dz=b.z-h.z,d=Math.hypot(dx,dz);
 const tick=s.tick;
 g.step(input({x:dx/d,z:dz/d,heldAttack:true,edges:new Set(['attack'])}));
 const wait=replay(g,[[8,25,'']]);
 const events=s.events.filter(e=>e.tick>tick),wind=events.find(e=>e.kind==='wind-release');
 assert.ok(wind&&events.some(e=>e.kind==='whiff'&&e.bladeActionId===wind.originCutActionId));
 assert.ok(!events.some(e=>e.bladeActionId===wind.originCutActionId&&bellSkirtReceipt(e)));
 const at=wait.motion.find(x=>x.tick===wind.tick)!.foes.find(f=>f.id==='bell-shell')!;
 return {wind,at,events};
}

test('a real empty third blade at the front leaves its independently longer Wind contact intact',t=>{
 const g=beginSkirmish();
 try{
  earnWindSwings(g);
  replay(g,[...approachBefore,[5,12,''],[8,4,'']]);
  const {wind,at,events}=liveWindFromHere(g);
  assert.equal(at.raised,true,'same raised front is not proof of a steel rebound');
  assert.equal(wind.tick,351);
  assert.deepEqual(events.find(e=>e.kind==='wind-contact'&&e.targetId==='bell-shell')?.health,
    {owner:'bell-shell',before:32,after:21});
  assert.deepEqual(events.find(e=>e.kind==='wind-contact'&&e.targetId==='echo-bat')?.health,
    {owner:'echo-bat',before:29,after:18});
  t.diagnostic(JSON.stringify({wind:wind.tick,raised:at.raised,noBlockedBlade:true}));
 }finally{g.dispose();}
});

test('after the real heavy takes the skirt, a later paid third Wind may still hit the open body',t=>{
 const g=beginSkirmish(stageBreak);
 try{
  earnWindSwings(g,1);
  const heavy=replay(g,stageBreak.legs);
  const plate=heavy.events.find(e=>e.armorBreak?.material==='bell-skirt');
  assert.ok(plate);
  assert.deepEqual(heavy.events.find(e=>e.tick===plate.tick&&e.health?.owner==='bell-shell')?.health,
    {owner:'bell-shell',before:32,after:1});
  assert.equal(g.journey.windBeat,2);
  const {wind,at,events}=liveWindFromHere(g);
  assert.equal(at.armor,0);
  assert.deepEqual(events.find(e=>e.kind==='wind-contact'&&e.targetId==='bell-shell')?.health,
    {owner:'bell-shell',before:1,after:0});
  t.diagnostic(JSON.stringify({heavy:plate.tick,wind:wind.tick,platesNow:at.armor}));
 }finally{g.dispose();}
});

test('T-CHK-079 State 3 (未出刀回防) 与负例 (远处面朝空挥、近身背对空挥): 平滑回防无掀裙抽搐，空挥零受击零顶刀且姿态完全一致',t=>{
 const gIdle=beginSkirmish(),gFarWhiff=beginSkirmish(),gBackWhiff=beginSkirmish();
 try{
  replay(gIdle,approachBefore);
  replay(gBackWhiff,approachBefore);
  for(let i=0;i<approachBefore.reduce((a,[,n])=>a+n,0);i++){
   gFarWhiff.step(input({x:i<18?1:-1,run:false}));
  }

  // 在同一钟壳兽举裙窗口：gIdle 不出刀；gFarWhiff 面朝钟壳兽远处空挥；gBackWhiff 近身背对钟壳兽空挥
  const bBack=gBackWhiff.state.boss!,hBack=gBackWhiff.state.hero;
  const awayX=hBack.x-bBack.x,awayZ=hBack.z-bBack.z,awayLen=Math.hypot(awayX,awayZ)||1;
  const bFar=gFarWhiff.state.boss!,hFar=gFarWhiff.state.hero;
  const toFarX=bFar.x-hFar.x,toFarZ=bFar.z-hFar.z,toFarLen=Math.hypot(toFarX,toFarZ)||1;
  assert.ok(toFarLen>2.3,'far whiff hero is outside ordinary blade reach');
  assert.ok(awayLen<1.6,'close away-facing hero is inside proximity range');

  const tBack0=gBackWhiff.state.tick,tFar0=gFarWhiff.state.tick;
  for(let k=0;k<3;k++){
   gIdle.step(input());
   gBackWhiff.step(input({x:awayX/awayLen,z:awayZ/awayLen}));
   gFarWhiff.step(input({x:toFarX/toFarLen,z:toFarZ/toFarLen}));
  }
  gIdle.step(input());
  gBackWhiff.step(input({x:awayX/awayLen,z:awayZ/awayLen,heldAttack:true,edges:new Set(['attack'])}));
  gFarWhiff.step(input({x:toFarX/toFarLen,z:toFarZ/toFarLen,heldAttack:true,edges:new Set(['attack'])}));

  const white=new FoeHitWhite('logical');
  let prevRx=measureBellPose(gIdle).hingeRx;
  let maxWindupToActiveBackFlip=0;
  const seenPhases=new Set<string>();

  for(let i=0;i<155;i++){
   const prevPhase=gIdle.state.boss!.phase;
   gIdle.step(input());
   gBackWhiff.step(input());
   gFarWhiff.step(input());

   const bIdle=gIdle.state.boss!;
   seenPhases.add(bIdle.phase);
   const pIdle=measureBellPose(gIdle),pBack=measureBellPose(gBackWhiff);
   if(prevPhase==='windup'&&bIdle.phase==='active'){
    // 消除旧版 windup -> active 首帧双重叠加导致的 -0.34 rad 凭空向后掀裙抽搐
    maxWindupToActiveBackFlip=Math.max(maxWindupToActiveBackFlip,prevRx-pIdle.hingeRx);
   }
   prevRx=pIdle.hingeRx;

   assert.equal(bellSkirtBodyReply(gIdle.state,bIdle),undefined);
   assert.equal(bellSkirtBodyReply(gBackWhiff.state,gBackWhiff.state.boss!),undefined);
   assert.equal(bellSkirtBodyReply(gFarWhiff.state,gFarWhiff.state.boss!),undefined);
   white.observe(gBackWhiff.state);
   assert.equal(white.weight('bell-shell',gBackWhiff.state.tick),0);

   // 近身背对空挥与完全未出刀的钟壳兽骨骼姿态分毫不差（无任何伪顶刀或伪受击抽动）
   if(i<28){
    assert.ok(pIdle.hingePos.distanceTo(pBack.hingePos)<1e-6);
    assert.ok(pIdle.hingeQuat.angleTo(pBack.hingeQuat)<1e-6);
   }
  }

  assert.ok(seenPhases.has('windup')&&seenPhases.has('active')&&seenPhases.has('recover')&&seenPhases.has('idle'));
  assert.ok(maxWindupToActiveBackFlip<0.02,`no spontaneous backward skirt flip on windup->active (got ${maxWindupToActiveBackFlip})`);
  if(gIdle.state.boss!.phase==='idle'){
   assert.ok(Math.abs(measureBellPose(gIdle).hingeRx)<0.03);
  }

  // 确认两类负例均真实发出了 swing + whiff，且针对钟壳兽零 block / 零扣血 / 零飘字
  for(const [label,game,t0] of [['far-whiff',gFarWhiff,tFar0],['back-whiff',gBackWhiff,tBack0]] as const){
   const evs=game.state.events.filter(e=>e.tick>t0);
   assert.ok(evs.some(e=>e.kind==='swing'&&e.source==='hero'),`${label} must emit swing`);
   assert.ok(evs.some(e=>e.kind==='whiff'&&e.source==='hero'),`${label} must emit whiff`);
   assert.ok(!evs.some(e=>bellSkirtReceipt(e)||e.kind==='block'||e.health?.owner==='bell-shell'),`${label} must trigger zero block/damage`);
   assert.equal(game.state.boss?.hp,32);
   for(const e of evs)assert.notEqual(readFlair(e,game.state)?.who,'bell-shell');
  }
  t.diagnostic(JSON.stringify({phases:[...seenPhases],maxWindupToActiveBackFlip}));
 }finally{
  gIdle.dispose();
  gFarWhiff.dispose();
  gBackWhiff.dispose();
 }
});

test('T-CHK-079 低帧跳帧 (5x/12x/25x) 与连续连击 (连挡 -> 破壳重击 -> 连续破绽命中) 阻尼回位无卡死零残留',t=>{
 const actors=[1,5,12,25].map(stride=>({stride,actor:actorCatalog['bell-shell'].create('bell-shell')}));
 const refActor=actorCatalog['bell-shell'].create('bell-shell');
 try{
  const b=pawn({x:0,z:0},32,0);
  b.id='bell-shell';b.look='bell-shell';b.foeArmor=newFoeArmor('bell-skirt');
  const hero=pawn({x:0,z:1.2},100,Math.PI);
  const events:any[]=[];
  const makeState=(tick:number)=>({
   mode:'arena' as const,playing:true,paused:false,tick,elapsed:tick/60,epoch:3,
   defeated:false,claimed:false,attempts:0,hero,boss:b,adds:[],cue:null,addCues:[],
   bossMove:null,bell:null,chargeAim:null,context:null,openedCovers:[],events,
   journey:{island:'purple-bell',region:'arena',encounter:'field'} as any,
  });

  let eid=1;
  for(let tick=1;tick<=65;tick++){
   if(tick<22){b.phase='windup';b.phaseDuration=56;b.phaseT=20+tick;b.progress=b.phaseT/b.phaseDuration;}
   else if(tick<42){b.phase='recover';b.phaseDuration=40;b.phaseT=tick-22;b.progress=b.phaseT/40;}
   else{b.phase='idle';b.phaseDuration=60;b.phaseT=tick-42;b.progress=b.phaseT/60;}

   if(tick===10||tick===16){
    events.push({
     id:eid++,tick,epoch:3,kind:'block',source:'boss',target:'hero',
     sourceId:'bell-shell',targetId:'hero',bellSkirtFace:2082,
     bladeActionId:eid,bladeContactAge:7,normalCut:'flat',
     x:0.04,y:0.62,z:0.32,nx:0,nz:1,variant:0,
    });
   }else if(tick===22){
    b.foeArmor!.layers=0;b.hp=16;
    events.push(
     {id:eid++,tick,epoch:3,kind:'hit',source:'hero',target:'boss',sourceId:'hero',targetId:'bell-shell',
      health:{owner:'bell-shell',before:32,after:16},x:0.03,y:0.60,z:0.30,nx:0,nz:1,variant:0},
     {id:eid++,tick,epoch:3,kind:'break',source:'hero',target:'boss',sourceId:'hero',targetId:'bell-shell',
      armorBreak:{material:'bell-skirt',before:1,after:0,actionId:99,impactEventId:1,cause:'heavy'},
      x:0.03,y:0.60,z:0.30,nx:0,nz:1,variant:0},
    );
   }else if(tick===28||tick===34){
    const before=b.hp;b.hp=Math.max(1,before-7);
    events.push({
     id:eid++,tick,epoch:3,kind:'hit',source:'hero',target:'boss',sourceId:'hero',targetId:'bell-shell',
     bladeActionId:eid,bladeContactAge:7,normalCut:'rising',cutOpening:'recover',
     health:{owner:'bell-shell',before,after:b.hp},x:-0.05,y:0.58,z:0.28,nx:0,nz:1,variant:0,
    });
   }

   const s=makeState(tick);
   if(tick===22){
    assert.equal(bellSkirtBodyReply(s,b),undefined);
   }
   if(tick===23){
    const r=bellSkirtBodyReply(s,b);
    assert.equal(r?.kind,'push');
    assert.equal(r?.brace,0);
   }
   if(tick===34){
    const r=bellSkirtBodyReply(s,b);
    assert.equal(r?.kind,'push');
    assert.ok(r!.push>0.8);
   }
   if(tick>=34+BELL_SKIRT_PUSH_TICKS){
    assert.equal(bellSkirtBodyReply(s,b),undefined);
   }

   for(const item of actors){
    if(tick===1||tick%item.stride===0||tick===65)item.actor.update(s,b);
   }
  }

  const cleanState={...makeState(65),events:[]};
  refActor.update(cleanState,b);
  const refMesh=refActor.world.getObjectByName('moss.cast.bell-shell.folded-and-bound') as SkinnedMesh;
  const refHinge=refMesh.skeleton.bones.find(x=>x.name.endsWith('.shell.hinge'))!;
  const refBody=refMesh.skeleton.bones.find(x=>x.name.endsWith('.body'))!;

  for(const {stride,actor} of actors){
   const mesh=actor.world.getObjectByName('moss.cast.bell-shell.folded-and-bound') as SkinnedMesh;
   const hinge=mesh.skeleton.bones.find(x=>x.name.endsWith('.shell.hinge'))!;
   const body=mesh.skeleton.bones.find(x=>x.name.endsWith('.body'))!;
   const posErr=hinge.position.distanceTo(refHinge.position)+body.position.distanceTo(refBody.position);
   const rotErr=hinge.quaternion.angleTo(refHinge.quaternion)+body.quaternion.angleTo(refBody.quaternion);
   assert.ok(posErr<1e-6,`stride=${stride} left residual bone translation: ${posErr}`);
   assert.ok(rotErr<1e-4,`stride=${stride} left residual bone rotation: ${rotErr}`);
   assert.ok((actor.world.userData.motion?.impact??0)<0.005,`stride=${stride} left residual impact weight`);
  }
  t.diagnostic(JSON.stringify({stridesChecked:actors.map(a=>a.stride),pushWindow:BELL_SKIRT_PUSH_TICKS,braceWindow:BELL_SKIRT_BRACE_TICKS}));
 }finally{
  refActor.dispose();
  for(const a of actors)a.actor.dispose();
 }
});
