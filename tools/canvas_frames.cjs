/* Actual Canvas drawing source in a native Canvas harness. Static illustrations from tested states, not browser pictures. */
'use strict';
const vm=require('node:vm'),fs=require('node:fs'),p=require('node:path'),ct=require('@napi-rs/canvas'),assert=require('node:assert/strict');
const base=p.resolve(__dirname,'..'),output=p.join(base,'qa/sea');
ct.GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc','QAHan');
ct.GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc','QAHanBold');
const data=require('../src/sea/morning-moon.qa.json'),test=require('../qa/sea/physics-kernel.json');
const ht=fs.readFileSync(p.join(base,'dist/ripple-morning-moon-navigation-lab.html'),'utf8');
const probe=`globalThis.qaDrawView=(state)=>{Object.assign(st,state);draw();drawMini();return {view,...st.p}};`;
const source=ht.split('<script>')[1].split('</script>')[0].replace('/* SEA_QA_HOOK */',probe);
const canvas=ct.createCanvas(932,430),mini=ct.createCanvas(212,166);
function obj(){return {style:{},classList:{toggle(){}},parentElement:{getBoundingClientRect:()=>({x:0,y:0})},getBoundingClientRect:()=>({x:0,y:0,width:932,height:430}),addEventListener(){},setPointerCapture(){}};}
const m={sea:Object.assign(canvas,obj()),mini:Object.assign(mini,obj())};
const R={document:{getElementById:k=>m[k]||(m[k]=obj())},devicePixelRatio:1,performance:{now:()=>0},addEventListener(){},requestAnimationFrame(){},console,Math,Date};
R.globalThis=R;vm.runInNewContext(source,R,{timeout:3000});
const caseData=[
 ['码头起点 · 晨苔',null,{}],
 ['真实水面中点 · 晨苔 → 月贝',test.trace.find(e=>e.type==='water-midpoint'),{mode:'sea',port:data.channel.a,zoom:.58,heading:-Math.PI/2,vx:-7,vy:-188,trip:{from:data.channel.a,to:data.channel.b,seenMid:true}}],
 ['抵岸锚点 · 月贝',test.trace.find(e=>e.type==='landed'&&e.port===data.channel.b),{mode:'pier',port:data.channel.b,zoom:1.16,trip:null}],
 ['另一次实走中点 · 月贝 → 晨苔',test.trace.find(e=>e.type==='water-midpoint'&&e.from===data.channel.b),{mode:'sea',port:data.channel.b,zoom:.58,heading:Math.PI/2,vx:7,vy:188,trip:{from:data.channel.b,to:data.channel.a,seenMid:true}}]
];
const board=ct.createCanvas(1190,686),c=board.getContext('2d');
c.fillStyle='#14333b';c.fillRect(0,0,1190,686);
c.fillStyle='#f5e7c6';c.font='28px QAHanBold';c.fillText('连续海面 · 渲染器预览',20,39);
c.fillStyle='#b4d9cd';c.font='13px QAHan';c.fillText('从物理测试记录取四个视角，用游戏的同一 Canvas 画法重绘；不是触控或浏览器截图。',22,66);
for(let i=0;i<caseData.length;i++){
 const [label,e,extra]=caseData[i];if(i)assert(e);
 const state=e?{p:{x:e.x,y:e.y},time:e.seconds,...extra}:extra;
 const v=R.qaDrawView(state);
 const x=20+(i%2)*583,y=87+Math.floor(i/2)*291;
 c.fillStyle='#f3d7a0';c.font='15px QAHanBold';c.fillText(label,x+4,y+17);
 c.drawImage(canvas,x,y+28,565,260);
 c.globalAlpha=.90;c.fillStyle='#214d56';c.fillRect(x+476,y+33,82,65);c.drawImage(mini,x+478,y+36,78,61);c.globalAlpha=1;
 c.fillStyle='#1f464d';c.fillRect(x+6,y+254,146,28);c.fillStyle='#dfefe0';c.font='12px monospace';
 c.fillText([v.x,v.y].map(n=>n.toFixed(2)).join(',  '),x+13,y+272);
}
fs.writeFileSync(p.join(output,'renderer-sample-board.webp'),board.toBuffer('image/webp'));
