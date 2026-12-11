import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {keeperStoryBeat} from '../src/game/keeper-stories.ts';

const css=fs.readFileSync(new URL('../src/presentation/npc-bubble.css',import.meta.url),'utf8');
const text='拿，「踩扁的砖红纸风车」！风灯岛的学徒会修。';

// Fixed snapshot of the true 1280x720 last Fox page. The recorded glyph paint
// at (730.5,202.5) was intercepted by the 52px X and an actual click closed.
// This test projects these measured boxes through the CSS translation; A6
// must separately recheck glyph paint and hit ownership on the new HTML.
test('1280 real Fox final-page ink clears the corner target without rebreaking',()=>{
 assert.equal(keeperStoryBeat('red-maple','踩扁的砖红纸风车',4,'first').pages[2],text);
 const previous={paint:{x:730.5,y:202.5},ink:{l:454,r:732.234375,t:189,b:211},exit:{l:730,r:782},card:{l:434,t:165,r:786,b:293.5},nameBottom:187.6359100341797,tailTop:289.5,oldInkBottom:234.25};
 assert.ok(previous.ink.r>previous.exit.l&&previous.paint.x>=previous.exit.l);
 const body=css.match(/@media\(min-height:416px\)\s*\{\s*\.pf-stage\.pf-fine \.ri-npc-talk\.ri-npc-cloud \.ri-npc-line\s*\{\s*inset-inline-start:(-?\d+)px\s*\}\s*\}/);
 assert.ok(body,'shift only measured full-height desktop line, not hit targets, widths, short viewport or touch');
 const dx=Number(body[1]);
 const shifted={l:previous.ink.l+dx,r:previous.ink.r+dx};
 assert.ok(previous.exit.l-shifted.r>=5,'the real old glyph no longer reaches the X');
 assert.ok(shifted.l-previous.card.l>=10,'at least 10px inset from the card outer edge');
 assert.equal(shifted.r-shifted.l,previous.ink.r-previous.ink.l);
 assert.ok(previous.ink.t-previous.nameBottom>=1.3,'badge print remains above the text');
 assert.ok(previous.tailTop-previous.oldInkBottom>=55,'tail remains below the text');
 assert.ok(previous.paint.x+dx<previous.exit.l,'projected old mis-close pixel is clear');
 assert.equal(previous.exit.r-previous.exit.l,52);
 assert.match(css,/bottom:-10px;width:24px;height:14px/);
 assert.match(css,/\[data-overhead-fit\]\{width:152px\}/);
 assert.match(css,/\[data-bell-rail\] \.ri-npc-page\{grid-template-columns:52px 52px/);
});
