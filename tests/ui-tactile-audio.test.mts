import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {chooseTactileTab,hatPreviewEdge,tactilePage,tactilePageEdge} from '../src/presentation/ui-tactile-edges.ts';
import {voyageEdge,voyageSurface} from '../src/presentation/voyage-surfaces.ts';

test('actual committed paper mapping: guide, Diary, task book and settings open/close their own edges, not chart/pack or file dialog',()=>{
 const face=(panel:string,page='home')=>tactilePage(panel,page);
 for(const p of ['guide','diary','quests','settings'] as const){
  const k=p==='quests'||p==='settings'?face('pause',p):face(p);
  const outside=face('pause');
  assert.deepEqual(tactilePageEdge(outside,k),{kind:'ui_open',face:p});
  assert.equal(tactilePageEdge(k,k),null);
  assert.deepEqual(tactilePageEdge(k,outside),{kind:'ui_close',face:p});
 }
 for(const page of ['home','chart','postcard','gear','ember','glide'])assert.equal(face('pause',page),null);
 const pause=voyageSurface('pause','home'),chart=voyageSurface('pause','chart');
 assert.equal(voyageEdge(pause,chart)?.sheet,'chart');
 assert.equal(voyageEdge(chart,pause)?.stage,'close');
 const ui=readFileSync(new URL('../src/presentation/PaperPresentation.tsx',import.meta.url),'utf8');
 assert.match(ui,/oldUiPaper\.current=uiPaper;\s*if\(edge&&m\)m\.audio\.playUiSfx/);
 assert.match(ui,/panel\("diary"\)/);assert.match(ui,/previewHat=\{\(\)=>m\.audio\.playUiSfx/);
});

test('a visible owned hat fitting changes the mirror without issuing the separate equip command',()=>{
 assert.equal(hatPreviewEdge(1,[0,1],null,0),true);
 assert.equal(hatPreviewEdge(1,[0,1],1,0),false);
 assert.equal(hatPreviewEdge(2,[0,1],1,0),false);
 assert.equal(hatPreviewEdge(0,[0,1],null,0),false);
 assert.equal(hatPreviewEdge(0,[0,1],1,0),true);
 const ui=readFileSync(new URL('../src/presentation/PackInventory.tsx',import.meta.url),'utf8');
 assert.match(ui,/HatMirror hat=\{fit\?\?j.equipment.hat\}/);
 assert.match(ui,/stageHat\(row.ref.index\);previewHat\(\);/);
 assert.match(ui,/onTab=\{\(\)=>playMenu\("ui_tab",state.tick\)\}/);
});

test('actual workbench click handler resets preview on same heading silently, then cues a true category change',()=>{
 let tab='weapon',preview:number|null=2,turns=0;
 const press=(chosen:string)=>chooseTactileTab(tab,chosen,t=>{tab=t},()=>{preview=null},()=>{turns++});
 press('weapon');assert.equal(preview,null);assert.equal(turns,0);assert.equal(tab,'weapon');
 preview=1;press('armor');assert.equal(preview,null);assert.equal(turns,1);assert.equal(tab,'armor');
 const ui=readFileSync(new URL('../src/presentation/GearWorkshop.tsx',import.meta.url),'utf8');
 assert.match(ui,/onClick=\{\(\)=>chooseTactileTab\(slot,k,setSlot,\(\)=>setChosen\(null\),onTab\)\}/);
});
