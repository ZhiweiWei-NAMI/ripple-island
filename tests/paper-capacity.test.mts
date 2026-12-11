import assert from "node:assert/strict";
import test from "node:test";
import {fitPaper, movePaper, papersOverlap, titleCapacity, type PaperBox} from "../src/presentation/paper-capacity.ts";

const rect = (left: number, top: number, w: number, h: number): PaperBox =>
  ({ left, top, right:left+w, bottom:top+h });
const sizes = [[360,800],[390,844],[568,320],[640,360],[667,375],[844,390],[1024,576],[1280,720]] as const;

test("eight different viewports: two to three actual laid-out rows and overlapping top/status and bottom/control footprints yield safely", () => {
  for (const [w,h] of sizes) {
    const phone = w < 1000, inset = w === 640 ? 32 : 12;
    const safe = rect(inset, 10, w-2*inset, h-20);
    for (const rows of [1,2,3]) {
      const state = rect(inset, 10, phone ? 153 : 228, 58+rows*14);
      const task = rect(inset, state.bottom+8, phone ? 115 : 222, 55);
      const sideControls = rect(w-inset-154,10,154,59);
      const actions = rect(w-inset-187,h-107,181,91);
      const leftControl = rect(inset,h-102,79,78);
      const bloque = [state,task,sideControls,actions,leftControl];
      const note = rect(w*.5-54,h-86,108,rows*17+10);
      const p = fitPaper(note,safe,bloque,5,true);
      assert.ok(p, `${w}×${h} ${rows} rows demand a feasible vertical note slot`);
      const placed=movePaper(note,p.x,p.y);
      assert.equal(p.x,0);
      assert.ok(placed.top>=safe.top && placed.bottom<=safe.bottom);
      assert.equal(bloque.filter(b=>papersOverlap(b,placed,5)).length,0);
      const encounter = rect(w*.5-70,10,140,rows*17+8);
      const boss=fitPaper(encounter,safe,bloque,5);
      assert.ok(boss,`${w}×${h} ${rows} rows must have a status pocket`);
      const actual=movePaper(encounter,boss.x,boss.y);
      assert.ok(actual.left>=safe.left && actual.right<=safe.right && actual.top>=safe.top && actual.bottom<=safe.bottom);
      assert.equal(bloque.filter(b=>papersOverlap(b,actual,5)).length,0);
    }
  }
});

test("keeps the original approved position when it actually fits; no overlap fallback on a fully reserved screen", () => {
  const shape = rect(100,90,120,80),safe = rect(12,10,400,270);
  assert.deepEqual(fitPaper(shape,safe,[rect(12,10,77,100)]),{x:0,y:0});
  assert.equal(fitPaper(shape,safe,[safe]),null);
  assert.equal(fitPaper(rect(0,0,401,50),safe,[]),null);
  assert.equal(fitPaper(rect(0,0,25,271),safe,[]),null);
});

test("keeps a one or two-line full title, picks its true short copy at three lines, then defers exact text to the journal", () => {
  assert.equal(titleCapacity(17.55,17.55,17.55),"full");
  assert.equal(titleCapacity(35.12,17.55,17.55),"full");
  assert.equal(titleCapacity(52.65,35.1,17.55),"brief");
  assert.equal(titleCapacity(53,53,17.55),"journal");
  assert.equal(titleCapacity(0,0,0),"journal");
});

test("the 568/667 encounter never needs to be discarded after the measured full task yields to actionable controls", () => {
  for (const w of [568,667]) {
    const h=320, safe=rect(12,6,w-24,h-13), boss=rect(w-249,6,235,65);
    // Force a three-line area card and full task to fill the upper-left
    // corridor, while keeping the actual mobile moves/actions reserved.
    const rails=[rect(12,6,250,96),rect(w-202,6,190,56),
      rect(12,194,210,119),rect(w-210,196,198,117)];
    const fullTask=rect(12,108,w-24,81);
    assert.equal(fitPaper(boss,safe,[...rails,fullTask]),null);
    const compactTask=rect(168,108,112,44);
    const p=fitPaper(boss,safe,[...rails,compactTask]);
    assert.ok(p);
    assert.ok([...rails,compactTask].every(b=>!papersOverlap(b,movePaper(boss,p.x,p.y),5)));
  }
});

test("a flowing map caption may grow beyond its old 71px button without covering the satchel", () => {
  for(const w of [360,568,667,844]) {
    const right=w-12, pause=rect(right-44,6,44,44);
    for(const mapRows of [1,2,3]){
      const mapWidth=mapRows===1?71:92, mapHeight=49+16*(mapRows-1);
      const map=rect(pause.left-5-mapWidth,6,mapWidth,mapHeight);
      const pack=w===360?rect(right-58,map.bottom+4,58,44):rect(map.left-8-58,6,58,44);
      assert.ok(pack.left>=12);
      assert.ok([map,pack,pause].every(a=>[map,pack,pause].every(b=>a===b||!papersOverlap(a,b,4))));
    }
  }
});
