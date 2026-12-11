import assert from 'node:assert/strict';
import test from 'node:test';
import * as bell from '../src/presentation/bell-parcel-paper.ts';
// HUD from the real R4 568 p2 capture; head/work from the same fixture's
// actual campaign inputs projected through the existing venue camera model.
const {dockBellPaper,bellNamePaint}=bell;
const boxes=(v:number[][])=>v.map(([l,t,r,b])=>({l,t,r,b}));
const guards=boxes([[214,6,354,89.75],[12,6,179,65.781],[12,110.781,212,156.781],[369.984,6,428,50],[512,6,556,50],[436,6,507,57],[37.336,216.242,114.445,293.352],[471.508,231.773,533.898,294.164],[419.313,246.406,465.313,292.406],[441.078,192.688,487.078,238.688],[494.922,184.094,540.922,230.094]]);
const wall=(q:number[])=>boxes([q])[0];
const badge={w:121,h:30,angle:-2.2};
const full={w:212,h:136.3125,badge},rail={w:224,h:93.46875,badge},compact={w:152,h:129.3125,badge:{...badge,w:115}};
const oldFull={x:179,y:162,below:true,fit:false};
const oldRail={x:130,y:206,below:true,fit:false,bellRail:true};
const intersects=(a:{l:number;t:number;r:number;b:number},b:{l:number;t:number;r:number;b:number},g=0)=>a.l<b.r+g&&a.r>b.l-g&&a.t<b.b+g&&a.b>b.t-g;
function validate(headXY:number[], gift:number[],prior:typeof oldFull=oldFull,stageGuards=guards){
 const [x,y]=headXY;
 const result=dockBellPaper({x,y,w:568,h:320},wall(gift),stageGuards,full,compact,prior,rail);
 assert.ok(result&&!result.noTail&&result.nameX!==undefined&&result.nameLift!==undefined,'ordinary true approach must retain the actual pointer');
 const z=result.bellRail?rail:result.fit?compact:full;
 const paint=bellNamePaint(result,z.badge,result.nameX,result.nameLift);
 const t=result.x+result.tipX!,v=result.y+result.tipY!;
 const tailBox=result.catchSide==='right'?wall([result.x-16,v-13,result.x+8,v+13]):
  result.catchSide==='left'?wall([result.x+z.w-9,v-13,result.x+z.w+16,v+13]):
  wall([t-14,result.y+(result.below?-2:z.h-4),t+14,result.y+(result.below?16:z.h+11)]);
 assert.ok(!intersects(tailBox,paint,2),'badge incl tilt and shadow must clear existing real tail');
 assert.ok(!intersects(paint,wall(gift),6));for(const g of stageGuards)assert.ok(!intersects(paint,g,5));
 assert.ok(paint.l>=5&&paint.r<=563&&paint.t>=5&&paint.b<=315);
 assert.equal(result.tipX,Math.max(15,Math.min(z.w-19,Math.round(x-result.x))),'anchor cannot be clamped away to avoid the badge');
 return result;
}
test('true-fixture stationary, east movement, near entry and south/north motion keep a clean printed tail',()=>{
 const samples=[
 [[259.6086,146.0106],[199.1286,94.4194,285.3587,195.5453]],// t88 original
 [[236.5034,145.9519],[202.8306,94.5492,262.2534,195.7430]],// t88 actual twelve east input steps
 [[242.0563,145.9519],[199.1286,94.4537,267.7401,195.6159]],// actual pre-E east motion
 [[232.4061,145.9522],[199.1286,94.5762,258.0896,195.7381]],
 [[227.0284,131.4587],[205.0853,81.2434,252.7785,199.7055]],// genuine southeast walk
 [[253.3049,148.7327],[199.4478,97.0030,279.0549,195.3030]],// genuine northeast walk
 [[236.9066,135.1467],[199.1286,84.3670,262.5900,196.3365]],
 ];
 let prior=oldFull;
 for(const [h,g] of samples)prior=validate(h,g,prior);
 for(const [h,g] of samples)validate(h,g,oldRail);
});
test('valid below-head prior re-points without artificial anchoring; both lateral catches still work',()=>{
 const g=[220,108,308,170];
 const first=validate([275,148],g,oldRail,[]),moved=validate([255,148],[200,108,288,170],first,[]);
 assert.notEqual(first.x+first.tipX!,moved.x+moved.tipX!);
 assert.equal(validate([110,170],[80,100,125,160],{...oldRail,x:180,y:120,below:false,catchSide:'right'} as typeof oldRail,[]).catchSide,'right');
 assert.equal(validate([480,170],[440,100,500,160],{...oldRail,x:190,y:120,below:false,catchSide:'left'} as typeof oldRail,[]).catchSide,'left');
});
