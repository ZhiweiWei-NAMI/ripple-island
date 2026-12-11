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

// Exercise the actual semantic buttons emitted by NpcBubble. React creates the
// real refs/closures; only DOM focus, physical capture and the measured target
// are stand-ins. The keeper session/read request is the shipping game model.
async function verifyNpcSemanticExit() {
 const {existsSync}=await import('node:fs'),{createRequire,registerHooks}=await import('node:module');
 const {createElement,isValidElement}=await import('react'),{renderToStaticMarkup}=await import('react-dom/server');
 const {transformSync}=createRequire(import.meta.resolve('vite'))('esbuild');
 const src=new URL('../src/',import.meta.url);
 const hook=registerHooks({resolve(id,ctx,next){
  if(ctx.parentURL?.startsWith(src.href)&&id.startsWith('.')&&!/\.[a-z]+$/i.test(id))for(const ext of ['.ts','.tsx']){
   const uri=new URL(id+ext,ctx.parentURL);if(existsSync(uri))return next(uri.href,ctx);
  }return next(id,ctx);
 },load(url,ctx,next){
  if(url.startsWith(src.href)&&url.endsWith('.tsx'))return {shortCircuit:true,format:'module',source:transformSync(readFileSync(new URL(url),'utf8'),{loader:'tsx',jsx:'automatic',format:'esm'}).code};
  if(url.startsWith(src.href)&&url.endsWith('.css'))return {shortCircuit:true,format:'module',source:''};return next(url,ctx);
 }});
 const [{NpcBubble},model,{TRADES}]=await Promise.all([
  import(new URL('presentation/NpcBubble.tsx',src).href),import(new URL('game/npc-dialogue.ts',src).href),import(new URL('game/campaign-types.ts',src).href)
 ]).finally(()=>hook.deregister());
 const state={tick:441,epoch:1,playing:true,paused:false,hero:{x:1,z:0,hp:100,phase:'idle'},journey:{island:'morning-moss',region:'land',tradeStep:1,flags:['trade:0']},context:{id:'trade'}};
 const speak=()=>model.speakAtTrade(state,'morning-moss',{x:0,z:0},TRADES[0],1,'first');
 const first=speak();let interactions=0;
 const nodes=new Map();function find(v){if(Array.isArray(v)){v.forEach(find);return}if(!isValidElement(v))return;const p=v.props;if(typeof p.className==='string')for(const token of p.className.split(/\s+/))nodes.set(token,p);find(p.children)}
 function Capture(){find(NpcBubble({s:state,input:'keys',interact:()=>{interactions++;assert.equal(model.consumeKeeperPage(state),true)}}));return null}
 renderToStaticMarkup(createElement(Capture));
 const talk=nodes.get('ri-npc-talk'),card=nodes.get('ri-npc-card'),exit=nodes.get('ri-npc-exit'),turn=nodes.get('ri-npc-turn');
 assert.ok(talk&&card&&exit&&turn);let blurred=0;const captures=new Set(),released=[];
 const focus={dataset:{},disabled:false,contains(x){return x===this},blur(){blurred++;doc.activeElement=null}};
 const arrow={dataset:{},disabled:false,contains(x){return x===this}};
 const doc={activeElement:focus,elementFromPoint:()=>arrow};
 const box={contains:(x)=>x===arrow||x===focus,setPointerCapture:id=>captures.add(id),hasPointerCapture:id=>captures.has(id),releasePointerCapture:id=>{captures.delete(id);released.push(id)}};
 const el={inert:false,ownerDocument:doc,dataset:{phase:'present',line:String(first.id),page:'1'},querySelector:()=>box,contains:(x)=>box.contains(x)};
 talk.ref.current=el;exit.ref.current=focus;turn.ref.current=arrow;
 const previous=Object.getOwnPropertyDescriptor(globalThis,'document');
 Object.defineProperty(globalThis,'document',{value:doc,configurable:true});
 try{
  const p={button:0,currentTarget:box,pointerId:17,clientX:10,clientY:10,timeStamp:10,preventDefault(){}};
  // Physical compatibility click cannot dismiss or turn; the pointer path owns it.
  card.onPointerDown(p);assert.ok(captures.has(17));assert.equal(arrow.dataset.paperHeld,'17');
  exit.onClick({detail:1});turn.onClick({detail:1});assert.equal(model.keeperSpeech(state),first);assert.equal(interactions,0);
  // detail=0 is keyboard/AT semantic activation, including an already-focused ×.
  turn.onClick({detail:0});assert.equal(interactions,1);assert.equal(model.keeperSpeech(state),first);
  exit.onClick({detail:0});assert.equal(model.keeperSpeech(state),null);assert.equal(el.inert,true);
  assert.equal(doc.activeElement,null);assert.equal(blurred,1);assert.deepEqual(released,[17]);assert.equal(arrow.dataset.paperHeld,undefined);
  // While these painted buttons are retiring, a newly published model line is not theirs to close.
  const next=speak();exit.onClick({detail:0});turn.onClick({detail:0});card.onPointerUp({...p,timeStamp:20});
  assert.equal(model.keeperSpeech(state),next);assert.equal(model.consumeKeeperPage(state),false);assert.equal(interactions,1);
  assert.equal(blurred,1);assert.deepEqual(released,[17]);
 }finally{if(previous)Object.defineProperty(globalThis,'document',previous);else Reflect.deleteProperty(globalThis,'document')}
}

test('NPC press ink observes the joint physical hit gate and does not own focus or geometry',async()=>{
 const read=(p:string)=>readFileSync(new URL('../src/presentation/'+p,import.meta.url),'utf8');
 const view=read('NpcBubble.tsx'), stock=read('npc-bubble.css'),motion=read('paper-press.css');
 assert.match(view,/if\(!region\|\|!l.*return;[\s\S]*?e\.currentTarget\.setPointerCapture\(e\.pointerId\);[\s\S]*?button\.dataset\.paperHeld=String\(e\.pointerId\)/);
 assert.match(view,/onPointerCancel=\{paperCancel\} onLostPointerCapture=\{paperCancel\}/);
 assert.match(view,/regionAt\(e\)!==p\.region\|\|Math\.hypot\(e\.clientX-p\.x,e\.clientY-p\.y\)>14\)return;/);
 await verifyNpcSemanticExit();
 assert.match(view,/if\(e\.detail===0\)pageOnce\(\);/);
 assert.match(stock,/\.ri-npc-exit,\.ri-npc-talk \.ri-npc-turn\{min-width:52px;min-height:52px/);
 assert.match(stock,/\.ri-npc-talk button:focus-visible\{/);
 assert.match(motion,/@media \(prefers-reduced-motion: no-preference\) \{\s+\.pf-npc-exit-ink/);
 assert.doesNotMatch(motion,/\.ri-npc-(?:card|tail|label|line|step)|focus\(/);
});
