import * as T from 'three';
import type {ChimeBodyBox} from './chimeSight';

type Pitch=0|1|2;
type Style='struck'|'echo';
const ink={
 struck:{edge:'#b58d59',paper:'#fff3d8',tail:'#e7bd80',glyph:['#74492e','#435849','#645074'],rules:'#bc9a70'},
 echo:{edge:'#b5a2a8',paper:'#f2e6d4',tail:'#cfbdc6',glyph:['#744f55','#575a62','#69537a'],rules:'#b7a3a8'},
} as const;
const pitchText=['低','中','高'] as const;
const clamp=(p:number)=>Math.min(1,Math.max(0,p));
const ease=(p:number)=>(p=clamp(p),p*p*(3-2*p));
const NOTE_W=88,NOTE_H=62;
function card(pitch:Pitch,style:Style) {
 const canvas=document.createElement('canvas');
 canvas.width=NOTE_W*2;canvas.height=NOTE_H*2;
 const c=canvas.getContext('2d')!,p=ink[style],show=p.glyph[pitch];
 c.scale(2,2);c.lineCap='round';c.lineJoin='round';
 // One little paper scrap, not an emoji, pill, glow or modal caption.
 function cut(upper:number,offset=0){
  c.beginPath();c.moveTo(9,11+offset);c.lineTo(65,10+offset);c.lineTo(78,22+offset);
  c.lineTo(78,41+offset);c.quadraticCurveTo(78,44+offset,74,44+offset);c.lineTo(30,46+offset);
  c.lineTo(23,54+offset);c.lineTo(23,46+offset);c.lineTo(12,46+offset);
  c.quadraticCurveTo(7,46+offset,7,42+offset);c.lineTo(7,15+offset);c.quadraticCurveTo(7,11+offset,9,11+offset);
  c.closePath();c.globalAlpha=upper;
 }
 cut(.24,2);c.fillStyle='#493843';c.fill();
 cut(1);c.fillStyle=p.paper;c.strokeStyle=p.edge;c.lineWidth=1.65;c.fill();c.stroke();
 c.beginPath();c.moveTo(65,10);c.lineTo(65,22);c.lineTo(78,22);c.closePath();c.fillStyle=p.tail;c.fill();
 // The same note symbol rises through two little staff lines. The plain-
 // language pitch label remains readable without colour or an audio cue.
 c.strokeStyle=p.rules;c.lineWidth=1.1;c.globalAlpha=.69;
 for(const y of [26,35]){c.beginPath();c.moveTo(15,y);c.lineTo(38,y);c.stroke();}
 c.globalAlpha=1;
 const y=39-pitch*7.6;
 c.beginPath();c.ellipse(25,y,5.05,3.65,-.38,0,Math.PI*2);c.fillStyle=show;c.strokeStyle=show;
 if(style==='echo'){c.lineWidth=1.9;c.stroke();}else c.fill();
 c.lineWidth=2.55;c.beginPath();c.moveTo(28.8,y-.9);c.lineTo(28.8,y-12);c.quadraticCurveTo(34.2,y-10,35.6,y-7);c.stroke();
 c.font='700 24px "Noto Sans CJK SC","PingFang SC","Microsoft YaHei",sans-serif';
 c.textAlign='center';c.textBaseline='middle';c.fillText(pitchText[pitch],53,30.5,26);
 const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;t.name=`paper.chime.${style}.${pitch+1}`;return t;
}
type Ring={at:number;pitch:Pitch;id:string;style:Style};

/** A single, world-occluded note for the most recent actual ring. An echo is only
 * an audible-style hint, not an extra press, stage change or button tutorial.
 * No audio state, wall clock, simulation writes, batch loop or per-frame textures. */
export function makeChimeNotes(){
 const decks=(['struck','echo'] as const).map(style=>([0,1,2] as const).map(pitch=>card(pitch,style)));
 const mat=new T.SpriteMaterial({name:'Purple · folded score scrap',map:decks[0][0],depthTest:true,depthWrite:false,alphaTest:.028,toneMapped:false,transparent:true});
 const sprite=new T.Sprite(mat);sprite.name='world.purple.chime-note';sprite.center.set(.262,.131);sprite.visible=false;
 sprite.renderOrder=4;
 let ring:Ring|null=null,alpha=0;
 // Like a caption painted over a real object, it exists only in the live view.
 // Do not mirror the interface scrap into the sea whilst mirroring actual bronze.
 sprite.onBeforeRender=r=>{mat.opacity=r.getRenderTarget()?0:alpha;};
 const clear=()=>{ring=null;sprite.visible=false;};
 return {sprite,clear,
   play(at:number,pitch:number,id:string,echo:boolean){
    if(pitch!==0&&pitch!==1&&pitch!==2)return;
    ring={at,pitch,id,style:echo?'echo':'struck'};mat.map=decks[echo?1:0][pitch];sprite.name='world.purple.chime-note.'+id;},
   frame(tick:number,boxes:readonly ChimeBodyBox[]){
    if(!ring)return;
    const echo=ring.style==='echo',age=tick-ring.at,life=echo?22:43;
    if(age<0){sprite.visible=false;return;}
    if(age>=life){clear();return;}
    const b=boxes[ring.pitch];if(!b){clear();return;}
    const pop=ease((age+.5)/6),n=age/life,drift=ease(n),fall=ease((n-.56)/.44);
    // Bottom of this tiny flag floats just over the actual suspended crown;
    // the mounted instrument follows its native hinge, terrain and camera.
    sprite.position.set((b.minX+b.maxX)/2,b.maxY+.17+.066*ring.pitch+(echo?.23:.36)*drift,(b.minZ+b.maxZ)/2);
    const width=(echo?.83:.93)*(.91+.09*pop-.047*fall);
    sprite.scale.set(width,width*NOTE_H/NOTE_W,1);
    alpha=(.82+.18*pop)*(1-fall)*(echo?.9:1);
    mat.opacity=alpha;sprite.visible=true;
   },dispose(){for(const deck of decks)for(const m of deck)m.dispose();mat.dispose();}
 };
}
