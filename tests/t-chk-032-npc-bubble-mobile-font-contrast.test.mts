import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import * as speech from '../src/game/npc-dialogue.ts';
import * as bubbleModel from '../src/presentation/npc-bubble-model.ts';
import {goSite,button,input} from './route-tools.ts';

const site=new URL('../src/presentation/',import.meta.url);
const read=(p:string)=>readFileSync(new URL(p,site),'utf8');
const viteRequire=createRequire(import.meta.resolve('vite'));
function contrast(a:string,b:string){
 function Y(hex:string){assert.match(hex,/^#[0-9a-f]{6}$/i);const v=[1,3,5].map(k=>{
  const x=parseInt(hex.slice(k,k+2),16)/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;
 });return .2126*v[0]+.7152*v[1]+.0722*v[2];}
 const x=Y(a),y=Y(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);
}
// Run the shipping component and its paper subscriber. Only host nodes, scene projection,
// React hook scheduling, and cosmetic emotes are stand-ins; they supply no name or ink.
// This test neither measures a browser's computed style nor certifies a collision rectangle.
function paperHost(g:CampaignGame){
 const effects:Function[]=[],all=new Map<string,any>();let write:Function|undefined,cssLoaded=false;
 const frag=Symbol(),jsx=(type:any,props:any)=>({type,props});
 const port={exports:{} as any};
 const mod=(id:string):any=>{
  if(id==='react')return{useRef:(x:any)=>({current:x}),useLayoutEffect:(f:Function)=>effects.push(f)};
  if(id==='react/jsx-runtime')return{jsx,jsxs:jsx,Fragment:frag};
  if(id==='./npc-sight')return{watchSpeaker:(_s:unknown,f:Function)=>{write=f;return()=>{};}};
  if(id==='./npc-bubble.css'){cssLoaded=true;return{};}
  if(id.includes('/npc-dialogue'))return speech;
  if(id.includes('npc-bubble-model'))return bubbleModel;
  if(id==='./KeeperEmote')return{KeeperEmote:({host}:any)=>jsx('span',{ref:host,hidden:true})};
  if(id==='./keeper-emote')return{keeperStampTrack:()=>({sample:()=>null,stop(){}})};
  if(id==='./field-capacity')return{fieldPaperRevision:()=>0};
  if(id==='./two-thumb-menu')return{useThumbTap:()=>()=>({})};
  if(id.includes('frog-catch-paper'))return{reserveFrogPaper:(_e:any,_f:any,_b:any,p:any)=>p};
  if(id.includes('bell-parcel')||id.includes('npc-exit-ink')||id==='./bindings')return{};
  throw Error('unhandled paper dependency '+id);
 };
 const code=viteRequire('esbuild').transformSync(read('NpcBubble.tsx'),{loader:'tsx',jsx:'automatic',format:'cjs',target:'es2022'}).code;
 // Keep the media-query adapter lexical to the printed component. Real Rapier keeps Node's host clock.
 const paperWindow={matchMedia:()=>({matches:false})};
 new Function('require','module','exports','window',code)(mod,port,port.exports,paperWindow);
 const mount=(v:any,parent?:any)=>{if(Array.isArray(v)){v.forEach(a=>mount(a,parent));return;}if(!v||typeof v!=='object')return;
  const {type,props:p}=v;if(type===frag){mount(p.children,parent);return;}if(typeof type==='function'){mount(type(p),parent);return;}
  const a=new Map<string,string>(),style=new Map<string,string>();
  const n:any={props:p,parent,dataset:{},hidden:!!p.hidden,disabled:false,inert:false,textContent:'',offsetWidth:230,offsetHeight:90,
   closest:()=>null,querySelector:(c:string)=>all.get(c.slice(1)),hasAttribute:(k:string)=>a.has(k),setAttribute:(k:string,v:string)=>a.set(k,v),
   toggleAttribute:(k:string,b:boolean)=>b?a.set(k,''):a.delete(k),removeAttribute:(k:string)=>a.delete(k),
   getBoundingClientRect:()=>({left:0,top:0,right:230,bottom:90,width:230,height:90}),
   style:{setProperty:(k:string,v:string)=>style.set(k,v),getPropertyValue:(k:string)=>style.get(k)??'',removeProperty:(k:string)=>style.delete(k)}};
  for(const k of (p.className||'').split(/\s+/).filter(Boolean))all.set(k,n);
  if(p.ref)p.ref.current=n;mount(p.children,n);
 };
 mount(port.exports.NpcBubble({s:g.state,input:'touch',interact:()=>button(g,'interact')}));effects.forEach(f=>f());
 assert.ok(write&&cssLoaded,'real NpcBubble must subscribe and load its live stylesheet');
 const anchor={};return{at:(c:string)=>{const n=all.get('ri-npc-'+c);assert.ok(n,c);return n;},
  print:()=>{const l=speech.keeperSpeech(g.state);assert.ok(l);write!({x:270,y:180,w:568,h:320,epoch:g.state.epoch,anchor,line:l,asset:l.asset,name:l.name});return l;}};
}
test('T-CHK-032 | real Ake and Frog interactions print readable names, changing ink and the next page on the active bubble',async()=>{
 await readyPhysics();
 for(const [island,id,save] of [['morning-moss','ake',null],['moon-shell','frog','earned-one-seal-crab-king-gate.json']] as const){
  const g=new CampaignGame('low');try{
   if(save)assert.ok(g.load(JSON.parse(readFileSync(new URL('./fixtures/'+save,import.meta.url),'utf8'))));
   g.start();assert.equal(g.journey.island,island);goSite(g,'trade');const h=paperHost(g);button(g,'interact');let p=h.print();
   const root=h.at('talk'),ink=h.at('ink'),tag=h.at('label'),count=h.at('step'),turn=h.at('turn');
   assert.equal(root.hidden,false);assert.equal(root.inert,false);assert.equal(root.dataset.phase,'present');
   assert.equal(root.dataset.speaker,id);assert.equal(h.at('name').textContent,p.name);
   assert.equal(h.at('name').parent,tag);assert.equal(ink.parent,h.at('line'));assert.equal(h.at('line').parent,h.at('card'));
   assert.ok(contrast(root.style.getPropertyValue('--badge-bg'),root.style.getPropertyValue('--badge-ink'))>=4.5);
   const start=ink.textContent;for(let k=0;k<8;k++)g.step(input());p=h.print();
   assert.ok(ink.textContent.length>start.length&&ink.textContent.length<p.pages[0].text.length);
   assert.equal(ink.textContent+h.at('veiled').textContent,p.pages[0].text);
   turn.props.onClick({detail:0});p=h.print();assert.equal(ink.textContent,p.pages[0].text);
   assert.equal(count.textContent,'1 / '+p.pages.length);assert.equal(h.at('turn-label').textContent,'下一句');
   turn.props.onClick({detail:0});p=h.print();assert.equal(p.page,1);assert.equal(root.dataset.page,'2');
   assert.equal(ink.textContent+h.at('veiled').textContent,p.pages[1].text);assert.equal(count.textContent,'2 / '+p.pages.length);
  }finally{g.dispose();}
 }
});
test('T-CHK-032 | mobile landscape paper style keeps body, badge, folio and controls at 13 px or more with readable ink',()=>{
 const pc=viteRequire('postcss'),sheet=pc.parse(read('npc-bubble.css'));
 // Read declarations on shipping selectors (including explicit compact overrides), not parallel constants.
 // Parsed declarations are a source guard. Final cascading, wrapping, pixels and physical input are native review.
 function declarations(cls:string,key:string,w:number,h:number){
  const out:string[]=[];sheet.walkRules((r:any)=>{
   if(!r.selectors.some((s:string)=>s.match(new RegExp('\\.ri-npc-'+cls+'$'))))return;
   for(let p=r.parent;p;p=p.parent)if(p.type==='atrule'&&p.name==='media'){
    for(const m of p.params.matchAll(/(min|max)-(width|height)\s*:\s*(\d+(?:\.\d+)?)px/g)){
     const actual=m[2]==='width'?w:h;if(m[1]==='min'?actual<+m[3]:actual>+m[3])return;
    }
   }
   r.nodes.forEach((d:any)=>{if(d.type==='decl'&&(d.prop===key||(key==='font-size'&&d.prop==='font')))out.push(d.value);});
  });return out;
 }
 for(const [w,h] of [[568,320],[844,390]]){
  for(const cls of ['line','label','step','turn','exit']){
   const faces=declarations(cls,'font-size',w,h);assert.ok(faces.length,cls+' must target the actual paper node');
   for(const v of faces){const n=v.match(/(?:^|\s)(\d+(?:\.\d+)?)px(?=$|[\s/])/);assert.ok(n&&+n[1]>=13,cls+' '+v);}
  }
  const ink=declarations('line','color',w,h).at(-1),paper=declarations('card','background-color',w,h).at(-1);
  assert.ok(ink&&paper);assert.ok(contrast(ink,paper)>=4.5);
  const stops=declarations('card','background-image',w,h).flatMap(v=>v.match(/#[a-f0-9]{6}\b/gi)||[]);
  assert.ok(stops.length>=2);for(const c of stops)assert.ok(contrast(ink,c)>=4.5,'printed dialogue against '+c);
  assert.ok(declarations('label','background',w,h).some(x=>x.includes('var(--badge-bg')));
  assert.ok(declarations('label','color',w,h).some(x=>x.includes('var(--badge-ink')));
 }
});
