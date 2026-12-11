import test from 'node:test';
import a from 'node:assert/strict';
import fs from 'node:fs';
import {dockBellPaper} from '../src/presentation/bell-parcel-paper.ts';
import {keeperStoryBeat} from '../src/game/keeper-stories.ts';

const css=fs.readFileSync(new URL('../src/presentation/npc-bubble.css',import.meta.url),'utf8');
test('native 568 Bell t88 p2 capture: the lifted rail name clears the first line and both touch targets',()=>{
 a.equal(keeperStoryBeat('purple-bell','紫钟蜂糖罐',3,'first').pages[1],'呜哇！这只海螺刚好跟我跑在一个调上！');
 const observed={title:{l:139.35357666015625,r:261.32232666015625,t:210.69259643554688,b:245.3118133544922},tailLeft:248,inkTop:238,baseBelow:-3,deg:-2.2,shadow:3};
 a.ok(observed.title.b>observed.inkTop,'original native screenshot proves overlap');
 const rules=css.match(/\[data-bell-rail\] \.ri-npc-label\{left:-7px;--tag-lift:(-\d+)px\}\s*\.pf-touch \.ri-npc-talk\.ri-npc-cloud\[data-bell-rail\]\[data-side=below\] \.ri-npc-label\{--tag-lift:(-\d+)px\}/);
 a.ok(rules,'lift only the live award rail label, not ordinary Bell');
 const dy=(Number(rules[2])-observed.baseBelow)*Math.cos(observed.deg*Math.PI/180);
 a.ok(observed.inkTop-(observed.title.b+dy+observed.shadow)>=4);
 a.ok(observed.title.t+dy>=12);
 const dx=-15-(Number(rules[2])-observed.baseBelow)*Math.sin(observed.deg*Math.PI/180);
 a.ok(observed.title.l+dx>=5 && observed.tailLeft-(observed.title.r+dx)>=2,
   'the name cannot obscure the actual cream paper tail');
 a.match(css,/\[data-bell-rail\] \.ri-npc-page\{grid-template-columns:52px 52px;gap:0;min-height:52px\}/);
 a.match(css,/\[data-overhead-fit\]\{width:152px\}/);
 a.match(css,/\.pf-stage\.pf-fine \.ri-npc-talk\.ri-npc-cloud \.ri-npc-line\{inset-inline-start:-10px\}/);
});
test('rail docking includes lift above the wrapper in both HUD/award exclusion and screen safety',()=>{
 const head={x:260,y:135,w:568,h:320}, rail={w:224,h:94}, full={w:0,h:0};
 const offscreenPrior={x:11,y:11,below:false,fit:false,bellRail:true};
 const farStage={l:410,r:470,t:180,b:220};
 const safe=dockBellPaper(head,farStage,[],full,null,offscreenPrior,rail);
 a.ok(safe);
 a.ok(safe.y>=23&&safe.x>=15,'name must fit the 5px stage safe margin, not just the wrapper');
 const obstructedPrior={...offscreenPrior,y:185};
 const reward={l:172,r:225,t:142,b:168};
 const notHidden=dockBellPaper(head,reward,[],full,null,obstructedPrior,rail);
 a.ok(notHidden);
 const covers=notHidden.x-4<reward.r+6&&notHidden.x+rail.w+4>reward.l-6&&notHidden.y-18<reward.b+6&&notHidden.y+rail.h+5>reward.t-6;
 a.equal(covers,false,'lift is included in reward exclusion; a stale prior must not hide it');
});
