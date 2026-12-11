import assert from 'node:assert/strict';import test from 'node:test';
import {dockBellPaper} from '../src/presentation/bell-parcel-paper.ts';
type B={l:number;t:number;r:number;b:number};
const clash=(a:B,b:B)=>a.r>b.l&&a.l<b.r&&a.t<b.b&&a.b>b.t;
const bbox=(l:number,t:number,r:number,b:number):B=>({l,t,r,b});
test('Bell gift keeps the printed sheet separate from performer, reward, task and finger controls at all three landscape widths',()=>{
 const cases=[
  {w:1280,h:720,x:586,y:328,want:{w:305,h:118},space:bbox(448,212,644,441),hud:[bbox(15,12,296,199),bbox(570,14,710,98),bbox(1038,14,1264,130),bbox(738,650,1264,707)]},
  {w:844,h:390,x:391,y:176,want:{w:245,h:117},space:bbox(309,109,425,242),hud:[bbox(10,8,200,145),bbox(353,10,493,86),bbox(667,8,833,83),bbox(656,247,833,380),bbox(8,235,161,383)]},
  {w:568,h:320,x:263,y:145,want:{w:214,h:134},space:bbox(195,90,296,213),hud:[bbox(8,8,170,126),bbox(225,10,355,79),bbox(418,8,559,70),bbox(449,195,496,242),bbox(504,190,553,237),bbox(420,250,550,310),bbox(8,197,136,311)]},
 ];
 for(const c of cases){
  const compact=c.w<1000?{w:146,h:146}:null;
  const rail=c.w<740?{w:218,h:86}:null;
  const x=dockBellPaper(c,c.space,c.hud,c.want,compact,null,rail);assert.ok(x,'safe readable pocket at '+c.w);
  const z=x.bellRail?rail!:x.fit?compact!:c.want,b=bbox(x.x-2,x.y-2,x.x+z.w+2,x.y+z.h+2);
  for(const q of [c.space,...c.hud])assert.equal(clash(b,q),false,c.w+': '+JSON.stringify(x));
  assert.ok(b.l>=0&&b.t>=0&&b.r<c.w&&b.b<c.h);assert.ok(z.w>=146);
  // The actual speaker can nod; preserve the chosen button coordinates while still safe.
  const next=dockBellPaper({...c,x:c.x-3,y:c.y+4},c.space,c.hud,c.want,compact,x,rail)!;
  assert.deepEqual([next.x,next.y,next.fit],[x.x,x.y,x.fit]);
 }
});
