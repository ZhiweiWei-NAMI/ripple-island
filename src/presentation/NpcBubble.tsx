import {bellPerformance} from '../game/bell-parcel.ts';
import {dockBellPaper,type BellPaperDock,type BellBadge} from './bell-parcel-paper.ts';
import {reserveFrogPaper} from './frog-catch-paper.ts';
import {BUBBLE_SAFE_GAP,resolvePageIndicator,resolveSpeakerBadge} from './npc-bubble-model.ts';
import {useLayoutEffect,useRef,type PointerEvent} from 'react';
import type {GameState} from '../game/contract';
import {closeKeeperSpeech,keeperGlyphCount,keeperSpeech,requestKeeperPage,resolveBubbleTapAction,KEEPER_RECOVERY_TICKS} from '../game/npc-dialogue';
import {watchSpeaker,type ScreenSpeaker} from './npc-sight';
import {KeeperEmote,showKeeperStamp} from './KeeperEmote';
import {keeperStampTrack} from './keeper-emote';
import {useThumbTap} from './two-thumb-menu';
import type {Modality} from './pointers';
import {keycap,padcap} from './bindings';
import './npc-bubble.css';
import {fieldPaperRevision} from './field-capacity';
import {canHoldExitPaint,releaseNpcInk,type ExitPaint} from './npc-exit-ink.ts';

type Box={l:number;r:number;t:number;b:number};
type Size={w:number;h:number;badge?:BellBadge;folio?:{w:number;h:number}};
type ScreenHead={x:number;y:number;w:number;h:number};
type Place={x:number;y:number;below:boolean;fit:boolean;bellRail?:boolean;headX:number;headY:number;rx?:number;ry?:number;catchSide?:'left'|'right';tipY?:number;insetTag?:boolean;tipX?:number;nameX?:number;nameLift?:number;folioSlot?:'left'|'right';noTail?:boolean;workFallback?:boolean};
type SpeakerToken=Pick<ScreenSpeaker,'anchor'|'epoch'>;
const sat=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
const overlap=(l:number,t:number,r:number,b:number,q:Box,pad:number)=>
 Math.max(0,Math.min(q.r+pad,r)-Math.max(q.l-pad,l))*Math.max(0,Math.min(q.b+pad,b)-Math.max(q.t-pad,t));
/** A clear overhead slot includes the paper pointer, not just the white
 * rectangle. Keep that pointer aligned to the speaker even when sliding. */
function clearAbove(e:ScreenHead,{w,h}:Size,blocks:Box[]){
 const gap=BUBBLE_SAFE_GAP,pad=5,lo=Math.ceil(Math.max(gap,e.x-w+19)),hi=Math.floor(Math.min(e.w-w-gap,e.x-15));
 const top=gap,bottom=Math.floor(Math.min(e.h-h-gap,e.y-h-11));
 if(lo>hi||top>bottom)return null;
 const idealX=sat(Math.round(e.x-w*.38),lo,hi),idealY=sat(Math.round(e.y-h-12),top,bottom);
 const xs=[idealX,lo,hi],ys=[idealY,top];
 for(const a of blocks){
  xs.push(sat(Math.floor(a.l-w-pad),lo,hi),sat(Math.ceil(a.r+pad),lo,hi));
  if(a.l<=e.x+12&&a.r>=e.x-12)ys.push(sat(Math.floor(a.t-h-10-pad),top,bottom));
  ys.push(sat(Math.floor(a.t-h-pad),top,bottom),sat(Math.ceil(a.b+pad),top,bottom));
 }
 const xOptions=new Set(xs);
 let best:{x:number;y:number;below:false;cost:number;cover:number}|null=null;
 for(const y of new Set(ys)){
  if(blocks.some(a=>overlap(e.x-12,y+h-4,e.x+12,y+h+10,a,pad)>0))continue;
  for(const x of xOptions){
   const cost=Math.abs(x-idealX)*.27+Math.abs(y-idealY)*3;
   if((!best||cost<best.cost)&&!blocks.some(a=>overlap(x,y,x+w,y+h,a,pad)>0))best={x,y,below:false,cost,cover:0};
  }
 }
 return best;
}
/** During the short exit, keep the last side and size. Move with the live
 * head, or skim the nearest safe edge without snapping across the screen. */
function followExit(e:ScreenHead,old:Place,{w,h}:Size,blocks:Box[],pad:number):Place|null{
 const {below,fit}=old,gap=BUBBLE_SAFE_GAP,slip=14;
 const wx=old.x+e.x-old.headX+(old.rx??0),wy=old.y+e.y-old.headY+(old.ry??0);
 const loX=Math.ceil(Math.max(gap,e.x-w+19)),hiX=Math.floor(Math.min(e.w-w-gap,e.x-15));
 const loY=below?Math.max(gap,Math.ceil(e.y+6)):gap;
 const hiY=Math.floor(Math.min(e.h-h-gap,below?Infinity:e.y-h-10));
 if(loX>hiX||loY>hiY)return null;
 const x0=sat(Math.round(wx),loX,hiX),y0=sat(Math.round(wy),loY,hiY);
 const near=(x:number,y:number)=>Math.hypot(x-wx,y-wy)<=slip;
 const safe=(x:number,y:number)=>{const t=below?y:y+h-4;
  return near(x,y)&&!blocks.some(b=>overlap(x,y-(below?0:3),x+w,y+h,b,pad)>0||
   overlap(e.x-12,t,e.x+12,t+14,b,pad)>0);
 };
 // Carry subpixel drift unless a real clamp changed the proposed placement.
 const at=(x:number,y:number):Place=>({x,y,below,fit,headX:e.x,headY:e.y,
  rx:x===Math.round(wx)?wx-x:0,ry:y===Math.round(wy)?wy-y:0});
 if(safe(x0,y0))return at(x0,y0);
 const xs=new Set([x0]),ys=new Set([y0]);
 for(const b of blocks){
  xs.add(sat(Math.floor(b.l-w-pad),loX,hiX));xs.add(sat(Math.ceil(b.r+pad),loX,hiX));
  ys.add(sat(Math.floor(b.t-h-(below?0:10)-pad),loY,hiY));ys.add(sat(Math.ceil(b.b+pad+(below?0:3)),loY,hiY));
 }
 let best:Place|null=null,d=Infinity;
 for(const x of xs)for(const y of ys){
  const cost=Math.hypot(x-wx,y-wy);if(cost<d&&safe(x,y)){best=at(x,y);d=cost;}
 }
 return best;
}
type InkNotice=(s:GameState,line:NonNullable<ReturnType<typeof keeperSpeech>>,shown:number)=>void;
export function NpcBubble({s,interact,input,onInk}:{s:GameState;interact:()=>void;input:Modality;onInk?:InkNotice}){
 const ref=useRef<HTMLElement>(null),ready=useRef<HTMLButtonElement>(null),turn=useRef<HTMLButtonElement>(null),close=useRef<HTMLButtonElement>(null);
 const emote=useRef<HTMLSpanElement>(null);
 const tap=useThumbTap(input);
 // The ink, × and arrow are three disjoint regions of the printed sheet.
 // Mobile browsers can nominate a nearby button even on pointerdown and
 // move the following click inside it. Route a physical press by its real
 // down/up points; leave semantic activation (keyboard/AT) on the buttons.
 type Region='paper'|'exit'|'turn';
 type Press={region:Region;line:number;page:number;x:number;y:number;at:number;typing:boolean};
 const presses=useRef(new Map<number,Press>());
 const pageOnce=()=>{if(!ref.current?.inert&&requestKeeperPage(s))interact();};
 const regionAt=(e:PointerEvent<HTMLDivElement>):Region|null=>{
  const actual=document.elementFromPoint(e.clientX,e.clientY);
  if(!actual||!e.currentTarget.contains(actual))return null;
  if(close.current?.contains(actual))return 'exit';
  return turn.current?.contains(actual)?'turn':'paper';
 };
 // Observe accepted ink-button presses without changing the real region owner.
 const pressButton=(region:Region)=>region==='exit'?close.current:region==='turn'?turn.current:null;
 const clearPressInk=(button:HTMLButtonElement|null,pointerId?:number)=>{
  if(button&&(pointerId===undefined||button.dataset.paperHeld===String(pointerId)))delete button.dataset.paperHeld;
 };
 const surrender=()=>{
  const el=ref.current,card=el?.querySelector('.ri-npc-card');if(!el||!card||el.inert)return;
  releaseNpcInk(el,card,presses.current);
  clearPressInk(close.current);clearPressInk(turn.current);
 };
 const dismiss=()=>{if(!ref.current?.inert&&keeperSpeech(s)){closeKeeperSpeech(s);surrender();}};
 const paperDown=(e:PointerEvent<HTMLDivElement>)=>{
  if(e.button!==0)return;
  const region=regionAt(e),el=ref.current,l=keeperSpeech(s);
  if(!region||!l||el?.dataset.phase!=='present'||el.dataset.line!==String(l.id)||el.dataset.page!==String(l.page+1))return;
  for(const p of presses.current.values())if(p.region===region)return; // a second thumb cannot claim the same surface
  presses.current.set(e.pointerId,{region,line:l.id,page:l.page,x:e.clientX,y:e.clientY,at:e.timeStamp,typing:el.dataset.inkComplete==='false'});
  e.currentTarget.setPointerCapture(e.pointerId);
  const button=pressButton(region);
  if(button&&!button.disabled)button.dataset.paperHeld=String(e.pointerId);
  if(region==='paper')e.preventDefault(); // a neighboring adjusted button must not steal focus
 };
 const paperCancel=(e:PointerEvent<HTMLDivElement>)=>{
  clearPressInk(close.current,e.pointerId);clearPressInk(turn.current,e.pointerId);
  presses.current.delete(e.pointerId);
 };
 const paperMove=(e:PointerEvent<HTMLDivElement>)=>{
  const p=presses.current.get(e.pointerId);
  if(p&&Math.hypot(e.clientX-p.x,e.clientY-p.y)>14)paperCancel(e);
 };
 const paperUp=(e:PointerEvent<HTMLDivElement>)=>{
  const p=presses.current.get(e.pointerId);if(!p)return;
  paperCancel(e);
  const el=ref.current,l=keeperSpeech(s);
  if(!l||l.id!==p.line||l.page!==p.page||el?.dataset.phase!=='present'||el.dataset.page!==String(l.page+1)||
     regionAt(e)!==p.region||Math.hypot(e.clientX-p.x,e.clientY-p.y)>14)return;
  if(p.region==='exit'){dismiss();return;}
  if(p.region==='paper'&&e.timeStamp-p.at>450)return;
  // Revealing a line and turning/closing it must always be separate gestures.
  if(resolveBubbleTapAction(l,s.tick,p.typing,p.region)==='ignore')return;
  pageOnce();
 };
 useLayoutEffect(()=>{
  const el=ref.current,mark=ready.current,advance=turn.current,exit=close.current;if(!el||!mark||!advance||!exit)return;
  const stamp=emote.current;if(!stamp)return;
  const cue=keeperStampTrack(),stopCue=(line?:ScreenSpeaker['line'])=>{cue.stop(line);if(!stamp.hidden)stamp.hidden=true;};
  const name=el.querySelector('.ri-npc-name')!,line=el.querySelector('.ri-npc-ink')!,rest=el.querySelector('.ri-npc-veiled')!,ann=el.querySelector('.ri-npc-announcement')!,count=el.querySelector<HTMLElement>('.ri-npc-step')!,verb=el.querySelector('.ri-npc-turn-label')!;
  let id=-1,pg=-1,glyphs=-1,full:Size={w:0,h:0},compact:Size|null=null,bellRail:Size|null=null,blocks:Box[]=[],last=-99,lastW=0,lastH=0,layout='',fadingAt=-1,wasTouch=false,rewardPhase='';
  let speaker:SpeakerToken|null=null,pose:Place|null=null,exitPaint:ExitPaint|null=null,holdingExit=false;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  let bellDock:BellPaperDock|null=null,bellSpace:{box:Box;x:number;y:number}|null=null;
  const shape=()=>{const r=el.getBoundingClientRect();return {w:r.width||el.offsetWidth,h:r.height||el.offsetHeight};};
  const stage=el.closest('.pf-stage'),overlay=el.closest('.pf-overlay');
  let footprint=-1;
  const label=el.querySelector<HTMLElement>('.ri-npc-label')!;
  const print=[el.querySelector('.ri-npc-card')!,label,advance,exit],tail=el.querySelector<HTMLElement>('.ri-npc-tail')!;
  const dockShape=(z:Size):Size=>bellSpace?{...z,
   badge:{w:label.offsetWidth,h:label.offsetHeight,angle:Number.parseFloat(el.style.getPropertyValue('--badge-tilt'))||0},
   folio:el.hasAttribute('data-bell-rail')&&count.textContent?
    {w:count.offsetWidth+.5,h:count.offsetHeight+.5}:undefined}:z;
  // The printed sheet can be partway through its entrance, not at the wrapper's
  // ideal bounds. Only the short live gesture reads these physical rectangles.
  const stampObstacles=():[Box,Box]=>{
   const origin=stage?.getBoundingClientRect(),dx=origin?.left??0,dy=origin?.top??0;
   const read=(n:Element)=>{const b=n.getBoundingClientRect();return {l:b.left-dx,r:b.right-dx,t:b.top-dy,b:b.bottom-dy};};
   const bs=print.map(read);return [{l:Math.min(...bs.map(b=>b.l)),r:Math.max(...bs.map(b=>b.r)),
    t:Math.min(...bs.map(b=>b.t)),b:Math.max(...bs.map(b=>b.b))},read(tail)];
  };
  const hide=()=>{stopCue();if(!el.hidden)surrender();exitPaint=null;holdingExit=false;el.hidden=true;el.dataset.indicator='hidden';el.removeAttribute('data-bell-work-fallback');el.removeAttribute('data-bell-award-measure');presses.current.clear();clearPressInk(exit);clearPressInk(advance);id=-1;pg=-1;glyphs=-1;fadingAt=-1;layout='';speaker=pose=null;bellDock=bellSpace=null;};
  const fade=()=>{if(el.hidden)return;if(s.paused||s.hero.hp<=0||!s.playing||s.journey?.region!=='land'){hide();return;}
   if(reduced.matches){hide();return;}
   if(fadingAt<0){
    if(pose){const [sheet,tail]=stampObstacles();exitPaint={head:{x:pose.headX,y:pose.headY,w:lastW,h:lastH},sheet,tail};}
    fadingAt=s.tick;surrender();el.dataset.phase='leaving';exit.disabled=advance.disabled=true;
   }
   if(s.tick-fadingAt>=KEEPER_RECOVERY_TICKS)hide();
  };
  const place=(p:Place,w:number)=>{
   const {x,y,below,fit}=p,tip=p.tipX??Math.round(sat(p.headX-x,15,w-19)),key=x+'/'+y+'/'+below+'/'+tip+'/'+fit+'/'+(p.catchSide??'')+'/'+(p.tipY??'')+'/'+(p.insetTag??false)+'/'+(p.bellRail??false)+'/'+(p.nameX??'')+'/'+(p.nameLift??'')+'/'+(p.folioSlot??'')+'/'+(p.noTail??false)+'/'+(p.workFallback??false);
   pose=p;
   if(layout===key)return;
   layout=key;el.toggleAttribute('data-overhead-fit',fit);el.toggleAttribute('data-catch-inset',!!p.insetTag);el.toggleAttribute('data-bell-rail',!!p.bellRail);
   el.toggleAttribute('data-bell-award-name',p.nameX!==undefined);
   if(p.folioSlot)el.dataset.bellAwardFolio=p.folioSlot;else el.removeAttribute('data-bell-award-folio');
   el.toggleAttribute('data-bell-work-fallback',!!p.workFallback);
   if(p.nameX!==undefined){el.style.setProperty('--bell-award-name-x',p.nameX+'px');el.style.setProperty('--bell-award-name-lift',p.nameLift+'px');}
   tail.hidden=!!p.noTail;
   if(p.catchSide){el.dataset.catchSide=p.catchSide;el.style.setProperty('--catch-tip-y',p.tipY+'px');}
   else if(el.dataset.catchSide){delete el.dataset.catchSide;el.style.removeProperty('--catch-tip-y');}
   el.style.transform='translate3d('+x+'px,'+y+'px,0)';el.style.setProperty('--tip',tip+'px');el.dataset.side=below?'below':'above';
  };
  const matches=(anchor:ScreenSpeaker['anchor'],epoch:number)=>speaker!==null&&speaker.anchor===anchor&&speaker.epoch===epoch&&!el.hidden;
  const stop=watchSpeaker(s,e=>{
   // Don't freeze a ghost paper when the rig, scene or unobstructed anchor vanishes.
   if(!e){stopCue(keeperSpeech(s));hide();mark.hidden=true;return;}
   const l=e.line;
   let newPage=false;
   if(!l){
    stopCue();
    if(matches(e.anchor,e.epoch))fade();else hide();
    mark.hidden=!e.prompt;
    if(!mark.hidden){mark.style.transform='translate3d('+Math.round(e.x-22)+'px,'+Math.round(e.y-48)+'px,0)';
     const reachable=String(e.reachable);if(mark.dataset.speaker!==e.asset||mark.dataset.reachable!==reachable){
      mark.dataset.speaker=e.asset;mark.dataset.reachable=reachable;mark.disabled=!e.reachable;
      mark.setAttribute('aria-label',(e.reachable?'与':'靠近')+e.name+'交谈');mark.title=e.reachable?'与'+e.name+'交谈':'靠近后可以交谈';
     }}
    if(el.hidden)return;
   }else{
    const fresh=id!==l.id;newPage=fresh||pg!==l.page;
    mark.hidden=true;exit.disabled=advance.disabled=false;
    if(fresh){
     const badge=resolveSpeakerBadge(l.asset,l.mark);
     bellDock=bellSpace=null;id=l.id;speaker={anchor:e.anchor,epoch:e.epoch};
     name.textContent=l.name;exitPaint=null;holdingExit=false;el.inert=false;el.dataset.phase='present';el.hidden=false;
     el.style.setProperty('--speaker-ink',l.tint);
     el.style.setProperty('--badge-bg',badge.bg);
     el.style.setProperty('--badge-ink',badge.ink);
     el.style.setProperty('--badge-border',badge.border);
     el.style.setProperty('--badge-shadow',badge.shadow);
     el.style.setProperty('--badge-tilt',`${badge.tiltDeg}deg`);
     el.dataset.mark=l.mark;el.dataset.speaker=l.asset;el.dataset.line=String(l.id);fadingAt=-1;
    }
    if(newPage){pg=l.page;glyphs=-1;ann.textContent=l.pages[pg].text;el.dataset.page=String(pg+1);el.toggleAttribute('data-next-page',pg+1<l.pages.length);
     count.textContent=l.pages.length>1?(pg+1)+' / '+l.pages.length:'';}
    const visible=keeperGlyphCount(l,s.tick);
    if(visible!==glyphs){
     glyphs=visible;const chars=l.pages[pg].glyphs;line.textContent=chars.slice(0,visible).join('');rest.textContent=chars.slice(visible).join('');
     const indicator=resolvePageIndicator(visible,chars.length,pg,l.pages.length);
     const next=indicator==='hidden'?'读完':indicator==='next'?'下一句':'收起';
     if(verb.textContent!==next){verb.textContent=next;advance.setAttribute('aria-label',next==='收起'?'合上对话':next==='读完'?'显示本页全文':'下一句');}
     el.dataset.inkComplete=String(indicator!=='hidden');
     el.dataset.indicator=indicator;
     onInk?.(s,l,visible);
    }
   }
   const stageStarted=!!e.bellStage&&!bellSpace;
   const stageEnded=!!bellSpace&&!e.bellStage&&!!l&&!bellPerformance(s,l.id);
   if(e.bellStage)bellSpace={box:e.bellStage,x:e.x,y:e.y};
   else if(stageEnded)bellDock=bellSpace=null;
   el.toggleAttribute('data-bell-award-measure',!!bellSpace);
   const touch=!!stage?.classList.contains('pf-touch');
   const reflow=stageStarted||stageEnded||newPage||e.w!==lastW||e.h!==lastH||touch!==wasTouch;
   const reward=stage?.querySelector<HTMLElement>('[data-ripple-pickup]');
   const nextReward=reward?reward.dataset.pickupId+':'+reward.dataset.pickupPhase:'';
   const revision=fieldPaperRevision(overlay);
   if(reflow||(!l&&(s.tick===fadingAt||holdingExit))||s.tick-last>=14||nextReward!==rewardPhase||footprint!==revision){
    footprint=revision;
    if(reflow){
     const fitted=el.hasAttribute('data-overhead-fit'),railed=el.hasAttribute('data-bell-rail');
     el.removeAttribute('data-overhead-fit');el.removeAttribute('data-bell-rail');
     full=dockShape(touch?shape():{w:el.offsetWidth,h:el.offsetHeight});
     compact=null;
     if(touch){
      el.setAttribute('data-overhead-fit','');
      compact=dockShape(shape());
     }
     bellRail=null;
     if(touch&&bellSpace){
      el.removeAttribute('data-overhead-fit');el.setAttribute('data-bell-rail','');bellRail=dockShape(shape());
     }
     el.toggleAttribute('data-overhead-fit',fitted);el.toggleAttribute('data-bell-rail',railed);
    }else if(el.hasAttribute('data-bell-rail')&&touch)bellRail=dockShape(shape());
    else if(el.hasAttribute('data-overhead-fit')&&touch)compact=dockShape(shape());
    else full=dockShape(touch?shape():{w:el.offsetWidth,h:el.offsetHeight});
    lastW=e.w;lastH=e.h;last=s.tick;wasTouch=touch;rewardPhase=nextReward;
    const p=stage?.getBoundingClientRect();
    const guards='[data-avoid],.pf-vitals,.pf-task,.pf-task-card,.pf-mini,.pf-pause,.pf-right,.pf-action-rail,.lf-journal';
    blocks=Array.from(stage?.querySelectorAll<HTMLElement>(guards+(touch&&bellSpace?',.pf-face':''))||[])
     .filter(t=>t!==el&&!t.contains(el)&&!!t.offsetWidth&&!t.hasAttribute('data-capacity-wait')&&t.getAttribute('data-pickup-phase')!=='flight'&&getComputedStyle(t).visibility!=='hidden')
     .map(t=>{const b=t.getBoundingClientRect();return{l:b.left-(p?.left??0),r:b.right-(p?.left??0),t:b.top-(p?.top??0),b:b.bottom-(p?.top??0)};});
   }
   if(!l){
    if(bellDock&&pose){place({...pose,headX:e.x,headY:e.y},bellDock.bellRail&&bellRail?bellRail.w:bellDock.fit&&compact?compact.w:full.w);return;}
    const size=pose?.fit?compact:full;
    // The same confirmed speaker keeps the same lateral sheet for its existing short fade.
    if((pose?.catchSide||pose?.insetTag)&&size){place({...pose,headX:e.x,headY:e.y},size.w);return;}
    const next=!holdingExit&&pose&&size&&followExit(e,pose,size,blocks,touch?5:2);
    if(!next||!size){
     // The top-clamped 844px Ake page was genuinely printed with less
     // clearance than a brand-new exit slot requires. Fade those same
     // pixels while clear; don't teleport the card or hold an input layer.
     if(exitPaint&&canHoldExitPaint(exitPaint,e,blocks)){holdingExit=true;return;}
     hide();return;
    }
    exitPaint=null;place(next,size.w);return;
   }
   if(bellSpace){
    const {box,x,y}=bellSpace,dx=e.x-x,dy=e.y-y,b={l:box.l+dx,r:box.r+dx,t:box.t+dy,b:box.b+dy};
    bellDock=dockBellPaper(e,b,blocks,full,compact,bellDock,bellRail);
    if(bellDock){
     place({...bellDock,headX:e.x,headY:e.y},bellDock.bellRail&&bellRail?bellRail.w:bellDock.fit&&compact?compact.w:full.w);
     const p=cue.sample(s,e,[...blocks,b],stampObstacles);
     if(p)showKeeperStamp(stamp,p);else if(!stamp.hidden)stamp.hidden=true;
     return;
    }
    // No safe award dock at this particular size: keep existing controls and
    // reading in the generic placement below, without inventing a pointer.
   }
   // Prefer a full above-head card, then use the more tightly packed
   // action row if it genuinely opens a clean overhead corridor. No
   // control shrinks. Reward/vitals still take priority over fake overhead.
   // Only the workshop handoff publishes physical props. Keep ink, its
   // label and the short paper pointer out of that work area in either layout.
   const work=e.work??(bellSpace?.box),avoid=work?[...blocks,{l:work.l-3,r:work.r+3,t:work.t-5,b:work.b+18}]:blocks;
   const overhead=touch?clearAbove(e,full,avoid):null;
   const reduced=touch&&!overhead&&compact?clearAbove(e,compact,avoid):null;
   const fit=!!reduced,{w,h}=fit?compact!:full;
   const gap=BUBBLE_SAFE_GAP,right=e.w-w-gap,bottom=e.h-h-gap,clearance=touch?5:2;
   const ideal=(below:boolean)=>below?Math.max(e.y+15,work?work.b+24:-Infinity):Math.min(e.y-h-12,work?work.t-h-15:Infinity);
   let best:{cost:number;cover:number;x:number;y:number;below:boolean}=overhead??reduced??{cost:Infinity,cover:Infinity,x:0,y:0,below:false};
   const tryPlace=(left:number,top:number,below:boolean,offset:number)=>{
    const lx=sat(left,gap,right),ty=sat(top,gap,bottom),x=touch?Math.round(lx):lx,y=touch?Math.round(ty):ty;
    let cover=0;
    for(const b of avoid)cover+=Math.max(0,Math.min(b.r+clearance,x+w)-Math.max(b.l-clearance,x))*Math.max(0,Math.min(b.b+clearance,y+h)-Math.max(b.t-clearance,y));
    const cost=(below?100:0)+offset+Math.abs(y-ideal(below))*3+cover*(touch?32:1);
    if(cost<best.cost)best={cost,cover,x,y,below};
   };
   if(!overhead&&!reduced)for(const below of [false,true])for(const shift of [.38,.57,.22,.71,.05]){
    tryPlace(e.x-w*shift,ideal(below),below,Math.abs(shift-.38)*25);
   }
   // A genuine conflict can still use the original safe lower route.
   if(touch&&!overhead&&!reduced&&best.cover>0){
    const xs=avoid.flatMap(b=>[Math.floor(b.l-w-clearance),Math.ceil(b.r+clearance)]);
    for(const below of [false,true])for(const x of xs){
     tryPlace(x,ideal(below),below,Math.abs(e.x-w*.38-x)*.27);
    }
    // Last resort: slide out from under an obstruction and keep the tail
    // facing the same speaker. Don't move any of the controls themselves.
    if(best.cover>0)for(const below of [false,true])for(const b of avoid){
      const y=below?Math.ceil(b.b+clearance):Math.floor(b.t-h-clearance);
      if(below?y<e.y+6:y+h>e.y-4)continue;
      for(const x of [e.x-w*.38,...xs])tryPlace(x,y,below,Math.abs(e.x-w*.38-x)*.27);
    }
   }
   const normal={x:Math.round(best.x),y:Math.round(best.y),below:best.below,fit};
   const previous=e.frogCatch&&!reflow&&pose&&(pose.catchSide||pose.below)&&Math.abs(e.x-pose.headX)<6&&Math.abs(e.y-pose.headY)<6?pose:normal;
   const picked=reserveFrogPaper(e,e.frogCatch,blocks,previous,full,compact);
   place({...picked,headX:e.x,headY:e.y,noTail:!!bellSpace,workFallback:!!bellSpace},picked.fit&&compact?compact.w:full.w);
   const p=cue.sample(s,e,avoid,stampObstacles);
   if(p)showKeeperStamp(stamp,p);else if(!stamp.hidden)stamp.hidden=true;
  },matches);
  return()=>{stop();closeKeeperSpeech(s);};
 },[s,onInk]);
 const onTalk=()=>{if(ready.current&&!ready.current.hidden&&!ready.current.disabled&&s.context?.id==='trade')interact();};
 return <>
  <button ref={ready} hidden type="button" className="ri-npc-ready" aria-label="岛民可交谈" {...tap(onTalk)}><span aria-hidden="true">!</span>{input!=="touch"&&<kbd aria-hidden="true">{input==="pad"?padcap("interact"):keycap("interact")}</kbd>}</button>
  <aside ref={ref} hidden className="ri-npc-talk ri-npc-cloud" aria-label="岛民对话" data-indicator="hidden">
   <div className="ri-npc-card" onPointerDown={paperDown} onPointerMove={paperMove} onPointerUp={paperUp}
    onPointerCancel={paperCancel} onLostPointerCapture={paperCancel}><span className="ri-npc-label">
    <svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round">
    <g className="mk-shell"><path d="M5 15c-2-5 2-10 7-10 6 0 9 7 6 11l-5 2H9z"/><path d="M7 11l4 4m0-8 1 7m4-5-3 6"/></g>
    <g className="mk-reed"><path d="M4 16q3 3 6 0t6 0 5 0M8 14l2-7m3 8 2-8"/><ellipse cx="10.6" cy="6.5" rx="1.5" ry="2.8"/><ellipse cx="16" cy="6" rx="1.5" ry="2.8"/></g>
    <g className="mk-bell"><path d="M5 15.5c3-1.5 2-5.5 4-8 2-2 6-2 8 1 1.1 2.2.3 5 2.3 7.2zM10 18q2 2 4 0M12 4v2"/></g>
    <g className="mk-leaf"><path d="M3 15c3-7 8-4 15-10 1 8-3 14-11 13zM5 19l10-8"/></g>
    <g className="mk-lamp"><path d="M8 6h8l2 3-1 9H7L6 9zM9 5q3-5 6 0m-8 5h10m-7 4 2-3 2 3-2 2z"/></g></svg><b className="ri-npc-name"/></span>
    <span className="ri-npc-line" aria-hidden="true"><span className="ri-npc-ink"/><span className="ri-npc-veiled"/></span>
    <span className="ri-npc-announcement" role="status" aria-live="polite" aria-atomic="true"/>
    <footer className="ri-npc-page"><span className="ri-npc-step" aria-hidden="true"/>
     <button ref={close} type="button" className="ri-npc-exit" title="收起对话" aria-label="收起岛民对话" onClick={e=>{if(e.detail===0)dismiss();}}><span className="pf-npc-exit-ink" aria-hidden="true">×</span></button>
     <button ref={turn} type="button" className="ri-npc-turn" aria-label="显示本页全文" onClick={e=>{if(e.detail===0)pageOnce();}}>
     <span className="ri-npc-turn-label">读完</span>
     <svg className="ri-npc-page-pip" aria-hidden="true" focusable="false" viewBox="0 0 20 18" width="16" height="15">
      <g className="ri-pip-next">
       <circle cx="5.2" cy="4.2" r="1.45" fill="currentColor" opacity="0.88"/>
       <circle cx="10" cy="2.9" r="1.6" fill="currentColor" opacity="0.88"/>
       <circle cx="14.8" cy="4.2" r="1.45" fill="currentColor" opacity="0.88"/>
       <path d="M4.6 7.4h10.8c.98 0 1.44.92.84 1.69l-5.4 6.86c-.44.56-1.24.56-1.68 0L3.76 9.09c-.6-.77-.14-1.69.84-1.69Z" fill="currentColor"/>
      </g>
      <g className="ri-pip-done">
       <rect x="3" y="2.5" width="14" height="13" rx="6.5" fill="currentColor" opacity="0.16"/>
       <path d="M6.3 9.2 8.9 11.8 14 6.5" fill="none" stroke="currentColor" strokeWidth="2.15" strokeLinecap="round" strokeLinejoin="round"/>
      </g>
     </svg>
    </button></footer>
   </div><i className="ri-npc-tail" aria-hidden="true"/>
  </aside>
  <KeeperEmote host={emote}/>
 </>;
}
