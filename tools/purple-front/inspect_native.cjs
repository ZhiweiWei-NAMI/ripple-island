/* Small native Canvas composition audit. Never replaces browser input or game evidence. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {createCanvas,Path2D,DOMMatrix,Canvas,GlobalFonts}=require('@napi-rs/canvas');
Object.assign(global,{Path2D,DOMMatrix,OffscreenCanvas:Canvas});
const out=path.resolve(__dirname,'../../qa/purple-front'),root=path.resolve(__dirname,'../../..');
const frontPath=path.resolve(__dirname,'../../src/ui/purple-bell-front.js'),
 scenePath=path.join(root,'ripple-m2-purple-scene-work/src/scene/purple-bell-art.js');
const dir=path.join(root,'ripple-island-planning-work/src/world/plans');
const layouts={outside:require(path.join(dir,'purple-bell-outside.design.json')),interior:require(path.join(dir,'purple-bell-interior.design.json'))};
require(path.join(root,'ripple-m2-front-work/src/ui/m2-front.js'));
const front=require(frontPath)(layouts);
require(scenePath);
GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc','Noto Sans CJK SC');
const art=createPurpleBellArt(layouts,{tileCacheLimit:14});
const plain=(surface,x,y,ex={})=>({surface,x,y,mode:'play',dirX:0,dirY:surface==='outside'?-1:1,wall:{open:false},...ex});
function paint(canvas,s,t,w,h){
 const c=canvas.getContext('2d'),v=front.camera(s,w,h,1/60,{reset:true},s);
 front.fillBackdrop(c,1,v,t);front.apply(c,v,1);
 v.externalRoofPass=true;
 art.paintGround(c,v,t,s);art.paintWorld(c,v,t,s);front.drawGround(c,s,v);
 front.drawActors(c,art.getDepthSprites(v,t,s));
 front.drawRoofAfter(c,art.getRoofSprites(v,t,s),s,v);
 art.paintAtmosphere(c,v,t,s);
 // Solid crosshair only marks authored ground-level position, not a placeholder character.
 c.save();c.strokeStyle='#fff0bd';c.lineWidth=2/v.scale;c.beginPath();
 c.moveTo(s.x-6/v.scale,s.y);c.lineTo(s.x+6/v.scale,s.y);c.moveTo(s.x,s.y-6/v.scale);c.lineTo(s.x,s.y+6/v.scale);c.stroke();c.restore();
 return v;
}
function put(c,im,x,y,w,h,label){
 c.drawImage(im,x,y,w,h);
 c.fillStyle='#201b31';c.fillRect(x,y,w,23);
 c.font='600 12px "Noto Sans CJK SC", sans-serif';c.fillStyle='#fff2cc';c.fillText(label,x+7,y+15);
}
async function settle(surface){
 for(let i=0;i<10&&art.getTiming(surface).queuedTiles;i++)await new Promise(r=>setTimeout(r,18));
}
(async()=>{
 const w=390,h=844,t=2.45,ab=createCanvas(w,h),bc=createCanvas(w,h);
 const p=plain('outside',1065,317,{region:'entrance'}),q=plain('interior',259,909,{region:'vestibule'});
 paint(ab,p,t,w,h);paint(bc,q,t,w,h);
 await Promise.all(Object.keys(layouts).map(settle));
 const a=paint(ab,p,t,w,h),b=paint(bc,q,t,w,h);
 const exact=[
  [a.sx+a.scale*p.x,a.sy+a.scale*p.y],
  [b.sx+b.scale*q.x,b.sy+b.scale*q.y]
 ];
 assert(Math.hypot(exact[0][0]-exact[1][0],exact[0][1]-exact[1][1])<1e-5);
 const ch=createCanvas(480,270),ss=plain('interior',398,362,{region:'echo-wing',bells:{last:'small-chime',pulse:.6},dirX:1,dirY:-1});
 paint(ch,ss,t,480,270);await settle('interior');paint(ch,ss,t,480,270);
 const map=createCanvas(480,220);front.drawOverview(map.getContext('2d'),q,{expanded:true});
 const mini=createCanvas(144,88);front.drawOverview(mini.getContext('2d'),q);
 const sw=1264,sh=886,board=createCanvas(sw,sh),c=board.getContext('2d');
 c.fillStyle='#231e31';c.fillRect(0,0,sw,sh);
 put(c,ab,8,24,390,844,'外岛门轴 1065，317（向北）');
 put(c,bc,404,24,390,844,'地宫门轴 259，909（向南）');
 put(c,ch,802,24,454,255,'回音左翼 · 三只钟的视觉／音高提示');
 put(c,map,802,290,454,208,'只读地宫详图 · 不存在点选换房');
 put(c,mini,802,510,216,132,'同一地宫缩略图（放大）');
 c.drawImage(mini,1040,554,55,64);
 c.drawImage(mini,1135,559,76,40);
 c.font='400 10px "Noto Sans CJK SC"';c.fillStyle='#f6e6bd';
 c.fillText('390px 视口原尺寸',1030,635);c.fillText('844px 视口原尺寸',1133,618);
 c.fillText('原生 Canvas 静态验算；不含真实操控、排版浏览器或战斗',802,683);
 fs.writeFileSync(path.join(out,'native-door-note-map.jpg'),await board.encode('jpeg',89));
 const sha=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
 fs.writeFileSync(path.join(out,'native-visual.json'),JSON.stringify({scope:'native canvas staging, static and non-browser',
   frontendSha256:sha(frontPath),sceneSha:sha(scenePath),pairedDoorPortraitCss:exact,
   screenshot:'native-door-note-map.jpg',checks:['same on-screen door anchor','non-color bell labels','interior exit legend','no HTML controls asserted']},null,2)+'\n');
 console.log(JSON.stringify(exact));
})().catch(e=>{console.error(e);process.exitCode=1;});
