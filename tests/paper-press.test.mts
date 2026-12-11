import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { carryPaperPress } from '../src/presentation/paper-press.ts';

test('a committed navigation may remove the button immediately, retaining only its prior paint geometry', () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'matchMedia');
  let reduce = false;
  Object.defineProperty(globalThis, 'matchMedia', { configurable:true, value: () => ({matches:!reduce}) });
  let current: Ink | null = null;
  let commits=0;
  class Ink {
    className=''; inert=false; style={}; attrs=new Map<string,string>(); listeners=new Map<string,()=>void>();
    setAttribute(name:string,value:string){this.attrs.set(name,value);}
    addEventListener(name:string,fn:()=>void){this.listeners.set(name,fn);}
    remove(){if(current===this)current=null;}
  }
  const stage={querySelector:()=>current, append:(node:Ink)=>{current=node;}};
  let connected=true;
  const button = {
    disabled:false, getAttribute:()=>null,
    closest:(selector:string)=> selector==='.pf-stage'&&connected ? stage : null,
    ownerDocument:{createElement:(tag:string)=>{assert.equal(tag,'span');return new Ink();}},
    getBoundingClientRect:()=>({left:21,top:82,width:104,height:44}),
  };
  const carry=()=>carryPaperPress(button as unknown as HTMLButtonElement);
  try{
    carry(); connected=false; commits++;
    assert.equal(commits,1);
    const ink=current as Ink|null;
    assert.ok(ink);
    assert.equal(ink.inert,true);
    assert.equal(ink.attrs.get('aria-hidden'),'true');
    assert.deepEqual(ink.style,{left:'21px',top:'82px',width:'104px',height:'44px'});
    ink.listeners.get('animationend')?.();
    assert.equal(current,null);
    connected=true; reduce=true; carry(); assert.equal(current,null);
    reduce=false; button.disabled=true; carry(); assert.equal(current,null);
    button.disabled=false; carry(); const first=current; carry(); assert.notEqual(current,first);
  }finally {
    if(previous) Object.defineProperty(globalThis,'matchMedia',previous);
    else Reflect.deleteProperty(globalThis,'matchMedia');
  }
});

test('real material CTA still selects the exact recipe route with untouched reading box contract',()=>{
  const src=readFileSync(new URL('../src/presentation/PackInventory.tsx',import.meta.url),'utf8');
  assert.match(src,/className="pack-detail-reading" role="region" aria-label="物品说明" tabIndex=\{0\}/);
  assert.match(src,/className="pack-use" onClick=\{e=>\{carryPaperPress\(e.currentTarget\);select\("制作"\);\}\}>查看制作配方/);
  const css=readFileSync(new URL('../src/presentation/paper-press.css',import.meta.url),'utf8');
  assert.match(css,/position:fixed;\s*z-index:110;\s*pointer-events:none;/);
  assert.doesNotMatch(css,/pack-detail-reading|pack-use|overflow|data-avoid/);
});

test('existing menu and inventory readers are not remounted for their changing paint',()=>{
 const read=(p:string)=>readFileSync(new URL('../src/presentation/'+p,import.meta.url),'utf8');
 const panel=read('PaperPresentation.tsx'),pack=read('PackInventory.tsx'),css=read('paper-press.css');
 assert.match(panel,/<div className="pf-stamp" key=\{v.panel\+":"\+page\}>/);
 assert.match(panel,/<section\s+ref=\{dialog\}\s+role="dialog"/);
 assert.match(pack,/<span className="pack-detail-art" key=\{chosen.key\}>/);
 assert.match(pack,/key=\{chosen.key \+ \(input==="touch"&&receipt \? ":" \+ change\?\.id : ""\)\}/);
 assert.match(css,/\.pf-veil\[data-paper-opening\] \{ animation:pf-paper-reveal/);
 assert.match(css,/@keyframes pf-paper-reveal \{\s+from \{ opacity:\.96; \}\s+to \{ opacity:1; \}/);
 assert.doesNotMatch(css,/\.pf-sheet|transform:|height:|margin:|padding:|pack-detail-reading/);
});

test('NPC press ink observes the joint physical hit gate and does not own focus or geometry',()=>{
 const read=(p:string)=>readFileSync(new URL('../src/presentation/'+p,import.meta.url),'utf8');
 const view=read('NpcBubble.tsx'), stock=read('npc-bubble.css'),motion=read('paper-press.css');
 assert.match(view,/if\(!region\|\|!l.*return;[\s\S]*?e\.currentTarget\.setPointerCapture\(e\.pointerId\);[\s\S]*?button\.dataset\.paperHeld=String\(e\.pointerId\)/);
 assert.match(view,/onPointerCancel=\{paperCancel\} onLostPointerCapture=\{paperCancel\}/);
 assert.match(view,/regionAt\(e\)!==p\.region\|\|Math\.hypot\(e\.clientX-p\.x,e\.clientY-p\.y\)>14\)return;/);
 assert.match(view,/if\(e\.detail===0\)closeKeeperSpeech\(s\);/);
 assert.match(view,/if\(e\.detail===0\)pageOnce\(\);/);
 assert.match(stock,/\.ri-npc-exit,\.ri-npc-talk \.ri-npc-turn\{min-width:52px;min-height:52px/);
 assert.match(stock,/\.ri-npc-talk button:focus-visible\{/);
 assert.match(motion,/@media \(prefers-reduced-motion: no-preference\) \{\s+\.pf-npc-exit-ink/);
 assert.doesNotMatch(motion,/\.ri-npc-(?:card|tail|label|line|step)|focus\(/);
});
