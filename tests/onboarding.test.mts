import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {readyPhysics} from '../src/game/physics.ts';import {WORLD} from '../src/game/contract.ts';
import {CampaignGame} from '../src/game/campaign.ts';
import { input,route,goSite,button,fight } from './route-tools.ts';
import { ARCHIPELAGO,dist,walkable,sailable } from '../src/islands/world.ts';
import {OUTER} from '../src/game/campaign-types.ts';
import { WalkNotes,objective,stageAnchor,visits, type Goal } from '../src/presentation/quest.ts';
import {chartPath,spaceFor,segmentClear,beadsFrom} from '../src/presentation/quest-path.ts';
import {readTrail,setTrail,clearTrail} from '../src/presentation/trail-link.ts';
await readyPhysics();
const files=process.env.RIPPLE_EARNED,logs:any[]=[];
test('fresh accepted exchange, real room, rest, voluntary field, kill / actual first pickup / departure are distinct steps',()=>{
 let g=new CampaignGame('low');g.start();const s=g.state,j=g.journey,n=new WalkNotes();const q=(side:'main'|'field'|'secret'='main')=>{n.observe(s);const o=objective(s,'keys',n,side)!;logs.push([s.tick,j.region,j.room,o.id,s.context?.id,j.keys.length,j.tradeStep]);return o;};
 assert.equal(q().id,'morning-moss:trade');assert.match(q().instruction,/E/);assert.doesNotMatch(objective(s,'touch',n)!.instruction,/[A-Z]/);
 goSite(g,'trade');assert.equal(q().id,'morning-moss:trade');assert.equal(j.gathered.length,0);button(g,'interact');assert.equal(j.tradeStep,1);assert.equal(q().id,'morning-moss:visit:grove');button(g,'interact');assert.equal(j.tradeStep,1);
 route(g,ARCHIPELAGO['morning-moss'].rooms.find(r=>r.id==='grove')!.at);assert.equal(q().id,'morning-moss:rest');goSite(g,'rest');assert.equal(q().id,'morning-moss:rest');button(g,'interact');assert.equal(q().id,'morning-moss:boss');for(let i=0;i<80;i++)g.step(input()); 
 assert.equal(q('secret').id,'locked-cove');goSite(g,'skirmish');assert.equal(q('field').id,'side:morning-moss:skirmish');assert.equal(j.region,'land');button(g,'interact');assert.equal(j.encounter,'field');assert.equal(q('field').combat,true);assert.equal(q('field').target,undefined);assert.equal(j.keys.length,0);route(g,WORLD.arena.exit,.25);button(g,'interact');assert.equal(j.region,'land');goSite(g,'boss');button(g,'interact');assert.equal(q().combat,true);fight(g);assert.equal(q().id,'claim:morning-moss');assert.equal(j.keys.length,0);route(g,WORLD.arena.reward,.25);for(let i=0;i<40;i++)g.step(input());button(g,'interact');assert.equal(j.keys.length,1);assert.equal(q().id,'exit:morning-moss');route(g,WORLD.arena.exit,.25);button(g,'interact');assert.equal(q().id,'morning-moss:dock');goSite(g,'dock');button(g,'interact');for(let i=0;i<30;i++)g.step(input());assert.equal(q().id,'sail:moon-shell'); 
});
test('planner connects real island main route nodes, seals do not get synthesized; clearances sampled independently every .035 m',()=>{
 const g=new CampaignGame('low');g.start();const real=g.state,report:any[]=[];
 const sample=(s:typeof real,from:any,goal:Goal)=>{const e=spaceFor(s,goal)!; const t=performance.now(),p=chartPath(from,goal.target!,goal.reach!*.84,e);let clean=true,strict=s.journey?.region==='sea'?(p:any)=>sailable(p,.42):s.journey?.region==='land'?(p:any)=>walkable(s.journey!.island,p,.32,s.journey!.flags):e.legal;for(let i=1;i<p.length;i++){let d=dist(p[i-1],p[i]),ct=Math.ceil(d/.035);for(let j=0;j<=ct;j++)if(!strict({x:p[i-1].x+(p[i].x-p[i-1].x)*j/ct,z:p[i-1].z+(p[i].z-p[i-1].z)*j/ct})){clean=false;break;}}report.push({id:goal.id,length:p.length,clean,ms:Math.round(performance.now()-t),last:p.at(-1)});return {ok:p.length>0&&clean,p};};
 for(const id of OUTER){const a=ARCHIPELAGO[id],s={...real,journey:{...real.journey!,island:id,region:'land' as const}},points=visits[id].map(r=>({id:r.id,p:stageAnchor(id,r)!,reach:r.kind?.length?.valueOf()?a.sites.find(v=>v.kind===r.kind)!.reach:1.1}));points.push({id:'boss',p:a.sites.find(q=>q.kind==='boss')!,reach:.87});let from=a.dock.land;for(const r of points){const s2={...s,hero:{...s.hero,...from}},x=sample(s2,from,{id:id+':'+r.id,title:'',instruction:'',island:id,region:'land',target:r.p,reach:r.reach});if(x.p.length)from=x.p.at(-1)!;}}
 const all=[...OUTER,'lighthouse-center'] as const;for(let i=1;i<all.length;i++){const id=all[i],old=all[i-1],from=ARCHIPELAGO[old].dock.water,ts={...real,hero:{...real.hero,...from},journey:{...real.journey!,island:old,region:'sea' as const}};sample(ts,from,{id:'boat:'+old+'>'+id,title:'',instruction:'',island:id,region:'sea',target:ARCHIPELAGO[id].dock.water,reach:.65});}
 if(process.env.RIPPLE_GUIDE_REPORT)fs.writeFileSync(process.env.RIPPLE_GUIDE_REPORT,JSON.stringify({cases:report,events:logs},null,2));assert.deepEqual(report.filter(r=>!r.clean||!r.length).map(r=>r.id),[]);
});
test('readable goal and disabled guide never write a diary',()=>{const g=new CampaignGame('low');g.start();const s=g.state,n=new WalkNotes,a=JSON.stringify(g.diary()),o=objective(s,'touch',n);setTrail(s,true,o);assert.equal(readTrail(s)?.enabled,true);setTrail(s,false,o);assert.equal(readTrail(s)?.enabled,false);n.skip(g.journey);assert.equal(JSON.stringify(g.diary()),a);clearTrail(s);assert.equal(readTrail(s),undefined);});
test('registered earned purple checkpoint: actual wrong / three bells, correct next physical bell, chest then normal return; true locked/lesson for remaining islands', {skip:!files},()=>{
 function reopen(id:string){const g=new CampaignGame('low');assert.ok(g.load(JSON.parse(fs.readFileSync(files+'/'+id+'.json','utf8'))));g.start();return g;}
 const g=reopen('field-purple-bell'),n=new WalkNotes(),o=()=>objective(g.state,'touch',n,'secret')!;const qmarks=[];
 for(const [play,wanted] of [[2,1],[1,2],[3,1],[1,2],[2,3],[3,0]]){goSite(g,'puzzle',play);button(g,'interact');const z=o();qmarks.push({tick:g.state.tick,play,wanted,goal:z.id,context:g.state.context?.id});if(wanted){assert.ok(z.id.endsWith(':'+wanted));assert.deepEqual(z.target,ARCHIPELAGO['purple-bell'].sites.find(s=>s.order===wanted&&s.kind==='puzzle'));}else assert.equal(z.id,'side:purple-bell:chest');}
 goSite(g,'chest');button(g,'interact');assert.ok(o().id!=='side:purple-bell:chest');g.dispose();
 for(const [id,goal] of [['field-red-maple','locked-maple'],['field-wind-lantern','locked-wind'],['seal-4','side:puzzle:red-maple'],['ready-postcard','choose-postcard'],['epilogue','done']]){const q=reopen(id);const task=objective(q.state,'keys',new WalkNotes(),id==='epilogue'||id==='ready-postcard'?'main':'secret')!;assert.equal(task.id,goal);q.dispose();}
 if(process.env.RIPPLE_CHIMES_REPORT)fs.writeFileSync(process.env.RIPPLE_CHIMES_REPORT,JSON.stringify(qmarks,null,2));
});
test('all shipping site IDs and landmark labels used by handbook actually exist; zero mobile keyboard jargon in quest branches',()=>{
 const g=new CampaignGame('low');g.start();let queried=0;const s=g.state;
 for(const id of [...OUTER,'lighthouse-center'] as const){const own=ARCHIPELAGO[id],cur=id==='lighthouse-center'?5:OUTER.indexOf(id); const req=id==='lighthouse-center'?['dock','lighthouse','postcard']:['dock','boss','rest','trade','skirmish','chest'];for(const key of req)assert.ok(own.sites.find(p=>p.id===key),id+':'+key);
  if(id!=='lighthouse-center'){for(const q of visits[id])assert.ok(stageAnchor(id,q));for(const order of id==='purple-bell'?[1,2,3]:[undefined])assert.ok(own.sites.find(p=>p.kind==='puzzle'&&(order===undefined||p.order===order)),id+' puzzle '+order);}
  for(const region of ['land','arena','sea'] as const)for(const choice of ['main','secret','field'] as const){const j={...s.journey!,island:id,region,keys:[...OUTER.slice(0,cur)],skills:[...(['wind','tide','break','ember','glide'] as const).slice(0,cur)]};const q=objective({...s,journey:j},'touch',new WalkNotes(),choice)!;assert.doesNotMatch(q.title+' '+q.instruction,/WASD|方向键|Esc|Tab|Enter|空格|(?:\b[A-Z]\b)|键盘/);queried++;}
 }
 assert.equal(queried,54);g.dispose();
});
test('five real seals: accepted berth, actual lantern then postcard order; choosing an image is separate from reaching the post', {skip:!files},()=>{
 const g=new CampaignGame('low');assert.ok(g.load(JSON.parse(fs.readFileSync(files+'/center-harbor-5.json','utf8'))));g.start();const s=g.state,n=new WalkNotes(),q=()=>{n.observe(s);return objective(s,'touch',n)!;};const marks=[];marks.push([s.tick,q().id,s.context?.id,s.journey!.ending]);assert.equal(q().id,'sail:lighthouse-center');
 route(g,ARCHIPELAGO['lighthouse-center'].dock.water,.22);button(g,'interact');for(let i=0;i<25;i++)g.step(input());assert.equal(q().id,'lighthouse-center:lighthouse');marks.push([s.tick,q().id,s.context?.id,s.journey!.ending]);goSite(g,'lighthouse');button(g,'interact');assert.equal(q().id,'lighthouse-center:postcard');marks.push([s.tick,q().id,s.context?.id,s.journey!.ending]);goSite(g,'postcard');button(g,'interact');assert.equal(q().id,'choose-postcard');marks.push([s.tick,q().id,s.context?.id,s.journey!.ending]);g.pause(true);assert.ok(g.command('postcard','moss'));assert.equal(q().id,'done');marks.push([s.tick,q().id,s.context?.id,s.journey!.ending]);g.dispose();
 if(process.env.RIPPLE_CENTER_REPORT)fs.writeFileSync(process.env.RIPPLE_CENTER_REPORT,JSON.stringify(marks,null,2));
});

test('resume at a genuinely cleared practice flag goes to the current boss, not the island entrance; no boss or key granted', {skip:!files},()=>{
 const g=new CampaignGame('low');assert.ok(g.load(JSON.parse(fs.readFileSync(files+'/field-purple-bell.json','utf8'))));g.start();const n=new WalkNotes(),s=g.state;assert.equal(s.context?.id,'skirmish');assert.ok(g.journey.flags.includes('field:purple-bell'));assert.equal(g.journey.keys.length,2);n.observe(s);assert.equal(objective(s,'keys',n)!.id,'purple-bell:boss');assert.ok(!g.journey.clears.includes('purple-bell'));g.dispose();
});
