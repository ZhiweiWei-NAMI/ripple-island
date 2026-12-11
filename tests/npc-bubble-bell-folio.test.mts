import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import * as bell from '../src/presentation/bell-parcel-paper.ts';

const badge={w:121,h:30,angle:-2.2};
// True 568 p2 at t88 measured 27.015625 × 17.546875 for the 2 / 3.
const folio={w:27.515625,h:18.046875};
const full={w:212,h:136.3125,badge},compact={w:152,h:148.46875,badge:{...badge,w:115}},rail={w:224,h:93.46875,badge,folio};
const box=(l:number,t:number,r:number,b:number)=>({l,t,r,b});
const hud=[
 box(214,6,354,89.75),box(12,6,179,65.78125),box(12,65.78125,113,109.78125),
 box(116,73.78,160,101.78),box(12,110.78125,212,156.78125),box(369.984,6,428,50),
 box(512,6,556,50),box(436,6,507,57),box(37.336,216.242,114.445,293.352),
 box(471.508,231.773,533.898,294.164),box(419.313,246.406,465.313,292.406),
 box(441.078,192.688,487.078,238.688),box(494.922,184.094,540.922,230.094)
];
const work=box(199.128595,94.419444,285.358683,195.54532);
const head={x:259.608632,y:146.010571,w:568,h:320};
const overlaps=(a:ReturnType<typeof box>,b:ReturnType<typeof box>)=>a.l<b.r&&a.r>b.l&&a.t<b.b&&a.b>b.t;

test('true paid 568 p2 right badge cannot obscure 2 / 3; alternate top slot preserves real tail and controls',()=>{
 const prior={x:184,y:206,below:true,fit:false,bellRail:true,tipX:76,nameX:108,nameLift:-18};
 const actualOldCount=box(372.984375,223,400,240.546875),oldName=box(292.777771,195.703659,414.746521,230.322876);
 assert.ok(overlaps(actualOldCount,oldName),'R5.2 live screenshot has an actual printed collision');
 const next=bell.dockBellPaper(head,work,hud,full,compact,prior,rail);
 assert.ok(next&&!next.noTail);
 assert.deepEqual([next.x,next.y,next.bellRail,next.tipX],[184,206,true,76]);
 assert.equal(next.folioSlot,'left','existing right badge position needs the opposite, higher print slot');
 const f=bell.bellFolioPaint(next,rail.w,folio,next.folioSlot);
 assert.ok(!overlaps(f,bell.bellNamePaint(next,badge,next.nameX!,next.nameLift!)));
 for(const g of [box(248,208,272,222),box(196,238,293,294.32),box(298,240.734,402,292.735),...hud])assert.ok(!overlaps(f,g));
 const nextStill=bell.dockBellPaper({...head,x:head.x-.4},work,hud,full,compact,next,rail);
 assert.equal(nextStill?.folioSlot,'left');
 const movedHead={...head,x:235},movedWork=box(203,94.55,262.25,195.743);
 const moved=bell.dockBellPaper(movedHead,movedWork,hud,full,compact,next,rail);
 assert.ok(moved?.folioSlot&&!moved.noTail);
 assert.deepEqual([moved.x,moved.y,moved.tipX],[184,206,51]);
 const movedFolio=bell.bellFolioPaint(moved,224,folio,moved.folioSlot);
 assert.ok(!overlaps(movedFolio,box(223,208,247,222)),'near tip51 still has visible tail');
});
test('true p3 terminal fallback retains the full 224 ×112.625 card, right folio and separate touch actions',()=>{
 const p={x:124,y:197,below:true,fit:false,bellRail:true,nameX:-4,nameLift:-18,noTail:true,workFallback:true};
 const res=bell.dockBellPaper(head,work,hud,full,compact,p,{...rail,h:112.625});
 assert.ok(res?.workFallback);
 assert.deepEqual([res.x,res.y,res.bellRail,res.folioSlot],[124,197,true,'right']);
 const f=bell.bellFolioPaint(res,224,folio,'right');
 assert.ok(!overlaps(f,box(238,241.3125,342,293.3125)));
 assert.ok(!overlaps(f,box(136,229,233,304.469)));
 assert.ok(!overlaps(f,bell.bellNamePaint(res,badge,res.nameX!,res.nameLift!)));
});
test('alternate folio slot is restricted to live paid rail and commits with the same DOM pose',()=>{
 const css=fs.readFileSync(new URL('../src/presentation/npc-bubble.css',import.meta.url),'utf8');
 const view=fs.readFileSync(new URL('../src/presentation/NpcBubble.tsx',import.meta.url),'utf8');
 assert.match(css,/\.pf-touch .ri-npc-talk\.ri-npc-cloud\[data-bell-rail\]\[data-bell-award-folio=left\] \.ri-npc-step\s*\{\s*top:-6px;left:6px;right:auto/);
 assert.match(view,/\(p\.folioSlot\?\?''\)/);assert.match(view,/if\(p\.folioSlot\)el\.dataset\.bellAwardFolio=p\.folioSlot;else el\.removeAttribute\('data-bell-award-folio'\)/);
 assert.match(view,/count\.offsetWidth\+\.5,h:count\.offsetHeight\+\.5/);
});

test('high-left real rail count has opaque readable ink backing inside the same occupied box',()=>{
 const css=fs.readFileSync(new URL('../src/presentation/npc-bubble.css',import.meta.url),'utf8');
 const left=css.match(/\[data-bell-award-folio=left\] \.ri-npc-step\s*\{([^}]+)\}/)?.[1];
 assert.ok(left);
 const bg=left.match(/background:(#[0-9a-fA-F]{6})(?:;|\s|$)/)?.[1];
 const ink=left.match(/color:(#[0-9a-fA-F]{6})(?:;|\s|$)/)?.[1];
 assert.ok(bg&&ink,'the first glyph must read over opaque paper, not the dark live scene');
 const lum=(hex:string)=>hex.slice(1).match(/../g)!.map(s=>Number.parseInt(s,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
 assert.ok((Math.max(lum(bg),lum(ink))+.05)/(Math.min(lum(bg),lum(ink))+.05)>=4.5);
 assert.doesNotMatch(left,/(?:padding|margin|width|height|outline)\s*:/);
 assert.match(left,/box-shadow:none/);
});
