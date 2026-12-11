import * as T from 'three';
import {CHIME_FLASH_TICKS} from './chimeFinish';
import type {ChimeBodyBox} from './chimeSight';

type Pitch=0|1|2;
type Style='struck'|'echo';
const ink={
 struck:{edge:'#b58d59',paper:'#fff3d8',tail:'#e7bd80',glyph:['#74492e','#435849','#645074'],},
 echo:{edge:'#b5a2a8',paper:'#f2e6d4',tail:'#cfbdc6',glyph:['#744f55','#575a62','#69537a'],},
} as const;
const pitchText=['低','中','高'] as const;
const clamp=(p:number)=>Math.min(1,Math.max(0,p));
const ease=(p:number)=>(p=clamp(p),p*p*(3-2*p));
const NOTE_W=88,NOTE_H=62;
function card(pitch:Pitch,style:Style) {
 const canvas=document.createElement('canvas');
 canvas.width=NOTE_W*2;canvas.height=NOTE_H*2;
 const c=canvas.getContext('2d')!,p=ink[style],show=p.glyph[pitch];
 const toe=pitch===0?23:10;
 c.scale(2,2);c.lineCap='round';c.lineJoin='round';
 // One little paper scrap, not an emoji, pill, glow or modal caption.
 function cut(upper:number,offset=0){
  c.beginPath();c.moveTo(9,11+offset);c.lineTo(65,10+offset);c.lineTo(78,22+offset);
  c.lineTo(78,41+offset);c.quadraticCurveTo(78,44+offset,74,44+offset);c.lineTo(toe+7,46+offset);
  c.lineTo(toe,54+offset);c.lineTo(toe,46+offset);c.lineTo(12,46+offset);
  c.quadraticCurveTo(7,46+offset,7,42+offset);c.lineTo(7,15+offset);c.quadraticCurveTo(7,11+offset,9,11+offset);
  c.closePath();c.globalAlpha=upper;
 }
 cut(.24,2);c.fillStyle='#493843';c.fill();
 cut(1);c.fillStyle=p.paper;c.strokeStyle=p.edge;c.lineWidth=1.65;c.fill();c.stroke();
 c.beginPath();c.moveTo(65,10);c.lineTo(65,22);c.lineTo(78,22);c.closePath();c.fillStyle=p.tail;c.fill();
 // The parts are cut from ink rather than a font: ♪ = one flagged stem,
 // ♫ = two heads and one bridge, ♬ = two heads with clear air between two bridges.
 // No staff lines cross the bridges; their count survives the small-screen mip.
 c.fillStyle=c.strokeStyle=show;
 const head=(x:number,y:number)=>{
  c.beginPath();c.ellipse(x,y,5.20,3.86,-.36,0,Math.PI*2);
  if(style==='echo'){c.lineWidth=2.18;c.stroke();}else c.fill();
 };
 const stem=(x:number,y:number,top:number)=>{
  c.lineWidth=3.16;c.beginPath();c.moveTo(x,y);c.lineTo(x,top);c.stroke();
 };
 if(pitch===0){
  head(22,37.1);stem(25.9,36.3,15.7);
  c.beginPath();c.moveTo(25.7,14.7);c.bezierCurveTo(28.1,18.1,35.8,18.9,35.9,23.6);
  c.quadraticCurveTo(36.2,25.9,34.4,28);c.bezierCurveTo(34.4,23.4,29.1,23.6,25.7,20.2);c.closePath();c.fill();
 }else{
  const y=pitch===1?37.3:35.7,top=pitch===1?19.1:15.8;
  head(18.3,y);head(33.7,y-2.6);stem(22.2,y-1,top);stem(37.6,y-3.6,top-2.6);
  const bridge=(off:number)=>{c.beginPath();c.moveTo(20.7,top+off-.9);c.lineTo(39.1,top+off-4);
   c.lineTo(39.1,top+off+.2);c.lineTo(20.7,top+off+3.3);c.closePath();c.fill();};
  bridge(0);if(pitch===2)bridge(8.5);
 }
 c.font='700 24px "Noto Sans CJK SC","PingFang SC","Microsoft YaHei",sans-serif';
 c.textAlign='center';c.textBaseline='middle';c.fillText(pitchText[pitch],55.7,30.5,25);
 const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;t.name=`paper.chime.${style}.${pitch+1}`;return t;
}
type Hinge={x:number;root:number;z:number};
function numberedLens(pitch:Pitch){
 // One reusable enamel face on the little fixed score-light, not a HUD badge.
 // Dark cut-out numerals remain readable when the faceted glass turns amber.
 const cv=document.createElement('canvas');cv.width=cv.height=96;const c=cv.getContext('2d')!;c.scale(3,3);
 c.lineJoin=c.lineCap='round';
 c.beginPath();c.moveTo(10,2);c.lineTo(22,2);c.quadraticCurveTo(25,2,27,5);c.lineTo(30,9);
 c.lineTo(30,24);c.lineTo(25,29);c.quadraticCurveTo(24,30,21,30);c.lineTo(8,30);
 c.lineTo(2,25);c.lineTo(2,10);c.quadraticCurveTo(2,7,5,5);c.closePath();
 c.fillStyle='#fff2cd';c.fill();c.strokeStyle='#624c3c';c.lineWidth=2.4;c.stroke();
 c.strokeStyle='#fff9dc';c.lineWidth=1.5;c.beginPath();c.moveTo(5,11);c.lineTo(8,6);c.lineTo(13,5);c.stroke();
 c.strokeStyle='#44342f';c.lineWidth=3.55;c.beginPath();
 if(pitch===0){c.moveTo(11,12);c.lineTo(16.4,8.5);c.lineTo(16.4,24);c.moveTo(11.8,24);c.lineTo(21.2,24);}
 else if(pitch===1){c.moveTo(10.5,11.8);c.bezierCurveTo(12,6.6,22.3,6.4,21.4,12);c.bezierCurveTo(21.1,16.4,14.6,18.2,10.5,23.8);c.lineTo(22.4,23.8);}
 else{c.moveTo(10.6,9.8);c.bezierCurveTo(15.7,6.3,23.8,8.2,20.6,13.3);c.quadraticCurveTo(19,15.6,15.8,16);
  c.bezierCurveTo(23.7,15.5,24.4,23.6,17.2,24.4);c.quadraticCurveTo(13,25,10.5,22.8);}
 c.stroke();
 const t=new T.CanvasTexture(cv);t.colorSpace=T.SRGBColorSpace;t.name='paper.chime.lens.'+(pitch+1);return t;
}
type Ring={at:number;pitch:Pitch;id:string;style:Style;wrong:boolean};

/** A single, world-occluded note for the most recent actual ring. An echo is only
 * an audible-style hint, not an extra press, stage change or button tutorial.
 * No audio state, wall clock, simulation writes, batch loop or per-frame textures. */
export function makeChimeNotes(hinges:readonly Hinge[]){
 const decks=(['struck','echo'] as const).map(style=>([0,1,2] as const).map(pitch=>card(pitch,style)));
 const mat=new T.SpriteMaterial({name:'Purple · folded score scrap',map:decks[0][0],depthTest:true,depthWrite:false,alphaTest:.028,toneMapped:false,transparent:true});
 const sprite=new T.Sprite(mat);sprite.name='world.purple.chime-note';sprite.center.set(.262,.131);sprite.visible=false;
 sprite.renderOrder=4;
 const mount=new T.Group();mount.add(sprite);mount.visible=false;
 // These enamel tabs sit on the top lip of the real scored beam, not over
 // its old pin (the stepped timber passes IN FRONT of that pin from the door).
 // Use the same fixed R3 suspension points as chimeRack; no camera override.
 const headerY=Math.max(hinges[0].root+.17,hinges[1].root+.35);
 const lamps=([0,1,2] as const).map(i=>{
  const map=numberedLens(i),m=new T.SpriteMaterial({map,depthTest:true,depthWrite:false,alphaTest:.16,toneMapped:false});
  const f=new T.Sprite(m),b=hinges[i];f.name='world.purple.ordinal.'+(i+1);
  const along=i===2?.18:.16,dx=i===2?.35:hinges[i+1].x-b.x,dz=i===2?.20:hinges[i+1].z-b.z;
  // The smaller bell uses its actual short end rail rather than the tall header.
  f.position.set(b.x+along,i===2?b.root+.14:headerY+.15,b.z+along*dz/dx+(i===2?.06:-.03));
  f.scale.set(.262,.24,1);mount.add(f);
  return {m,map,shade:-1};
 });
 const shades=['#d4cabc','#ffce76','#fff9c0','#decede','#ff6b6b'] as const;
 let ring:Ring|null=null,alpha=0;
 // Like a caption painted over a real object, it exists only in the live view.
 // Do not mirror the interface scrap into the sea whilst mirroring actual bronze.
 sprite.onBeforeRender=r=>{mat.opacity=r.getRenderTarget()?0:alpha;};
 const endRing=()=>{ring=null;sprite.visible=false;};
 const clear=()=>{endRing();mount.visible=false;};
 return {mount,clear,
   play(at:number,pitch:number,id:string,echo:boolean,wrong=false){
    if(pitch!==0&&pitch!==1&&pitch!==2)return;
    ring={at,pitch,id,style:echo?'echo':'struck',wrong};sprite.center.x=(pitch===0?23:10)/NOTE_W;mat.map=decks[echo?1:0][pitch];sprite.name='world.purple.chime-note.'+id;},
   frame(tick:number,boxes:readonly ChimeBodyBox[],stage:number){
    mount.visible=true;
    const age=ring?tick-ring.at:-1,wrongFlash=!!ring?.wrong&&age>=0&&age<CHIME_FLASH_TICKS;
    for(let i=0;i<lamps.length;i++){
     const lamp=lamps[i],lit=stage>i;
     // Resting colour mirrors the original saved progress pin. A wrong strike flashes
     // all three ordinal lamps red before extinguishing them; teaching echoes never latch.
     const shade=wrongFlash?4:ring?.pitch===i&&age>=0&&age<14?(ring.style==='echo'?3:2):(lit?1:0);
     if(shade!==lamp.shade){lamp.m.color.set(shades[shade]);lamp.shade=shade;}
    }
    if(!ring)return;
    const echo=ring.style==='echo',life=echo?22:43;
    if(age<0){sprite.visible=false;return;}
    if(age>=life){endRing();return;}
    const b=boxes[ring.pitch];if(!b){endRing();return;}
    const pop=ease((age+.5)/6),n=age/life,drift=ease(n),fall=ease((n-.56)/.44);
    // Bottom of this tiny flag floats just over the actual suspended crown;
    // the mounted instrument follows its native hinge, terrain and camera.
    // The upper two tabs fold from their near-left tail toward clear air.
    // Keep the tail beside the actual crown without hiding ink in the taller header.
    const p=ring.pitch;
    sprite.position.set((b.minX+b.maxX)/2+(p===0?0:p===1?.025:.045),b.maxY+.17+.066*p+(p===1?.23:p===2?.06:0)+(echo?.23:.36)*drift,(b.minZ+b.maxZ)/2);
    const width=(echo?.83:.93)*(.91+.09*pop-.047*fall);
    sprite.scale.set(width,width*NOTE_H/NOTE_W,1);
    alpha=(.82+.18*pop)*(1-fall)*(echo?.9:1);
    mat.opacity=alpha;sprite.visible=true;
   },dispose(){for(const {map,m} of lamps){map.dispose();m.dispose();}for(const deck of decks)for(const m of deck)m.dispose();mat.dispose();}
 };
}
