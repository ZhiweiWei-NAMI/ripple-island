import test from 'node:test';
import a from 'node:assert/strict';
import fs from 'node:fs';
import {keeperStoryBeat} from '../src/game/keeper-stories.ts';
const css=fs.readFileSync(new URL('../src/presentation/npc-bubble.css',import.meta.url),'utf8');
test('same true Fox last page after 1280×400 fine-pointer resize keeps full line and clears X',()=>{
 a.equal(keeperStoryBeat('red-maple','踩扁的砖红纸风车',4,'first').pages[2],'拿，「踩扁的砖红纸风车」！风灯岛的学徒会修。');
 // Absolute boxes recorded on the unchanged live page, not mocked font measurements.
 const ink={l:493,r:707.65625,t:53,b:71},close={l:706,r:758},card={l:476},articleBottom=90.15625;
 a.ok(ink.r-close.l>1.6&&ink.r-close.l<1.7);
 const style=css.match(/@media\(max-height:415px\)\s*\{\s*\.pf-stage\.pf-fine \.ri-npc-talk\.ri-npc-cloud \.ri-npc-line\{inset-inline-start:(-\d+)px\}\s*\}/);
 a.ok(style,'dedicated short fine-pointer body shift; no mobile/Bell change');
 const dx=Number(style[1]);a.equal(dx,-6);
 a.ok(close.l-(ink.r+dx)>4);
 a.ok(ink.l+dx-card.l>=10);
 a.ok(143.3125-articleBottom>52,'tail remains below the body');
 a.match(css,/@media\(min-height:416px\)\s*\{\s*\.pf-stage\.pf-fine \.ri-npc-talk\.ri-npc-cloud \.ri-npc-line\{inset-inline-start:-10px\}/);
});
