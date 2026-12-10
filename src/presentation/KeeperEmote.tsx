import type {RefObject} from 'react';
import {STAMP_TICKS,type KeeperStamp} from './keeper-emote';
import type {KeeperEmotion} from '../game/keeper-stories';
import './keeper-emote.css';

// Die-cut silhouettes instead of system emoji. Hand-drawn highlights and the tiny
// side strokes belong to the same single impression, never separate particles.
const cuts:Record<KeeperEmotion,{fill:string;edge:string;shape:string;light:string}> = {
 hello:{fill:'#efb541',edge:'#864f2b',
  shape:'M12 4.8Q12 2.7 14.6 3L18.6 3.6Q20.3 3.9 19.7 6.2L17 18.8Q16.6 20.6 14.7 20.6Q13 20.6 12.8 18.5ZM12.2 24.8Q12.6 22.2 15.6 22.6Q18 22.9 17.6 25.5Q17.2 28.4 14.1 27.7Q11.8 27.2 12.2 24.8ZM22.2 9.9L25.6 6.9Q27 6.1 27.5 7.3Q28 8.2 26.5 9.1L23.3 11.1Z',light:'m14.5 6 .2 6'},
 request:{fill:'#a7a0d7',edge:'#57456e',
  shape:'M6.9 8.4Q8.7 2.9 15.5 3.2C22.7 3.5 25.6 9.9 21.2 15.1C19.6 17 16.4 17.8 16.6 20.4L12.4 20.7C10.8 15.5 14.8 14.5 16.8 12.3C19.8 8.7 14 6.2 11.5 10.6Q10.6 12 9.5 11.3L7.4 10.3Q6.4 9.8 6.9 8.4ZM12.1 25.2Q12 22.8 14.7 22.6Q17.5 22.4 17.8 25Q18.1 27.7 15.2 28Q12.4 28.3 12.1 25.2Z',light:'M9.6 8.6q1.8-3 4.7-3'},
 thanks:{fill:'#e78383',edge:'#8b4b4c',
  shape:'M16.1 26.1C13.5 23.7 3.5 17.3 3.8 10.8C4.2 4.4 11.7 3.2 15.5 8.5C19.9 1.6 28.4 4.2 27.7 11.8C27.2 17.2 21 23.4 17.8 26.1Q17 27 16.1 26.1Z',light:'M6.9 11.6q-.4-2.9 2.2-3.8'},
 chat:{fill:'#82b5ac',edge:'#346f6d',
  shape:'M14.1 5.1Q14 4 15.7 3.6L24.4 2.7Q26 2.6 25.9 4.4L25.3 9.1Q25.2 10.4 23.9 10.7L18.7 11.4L18.3 21.9C18 27.9 7.4 29.6 6.8 24C6.3 19.9 11.5 18.1 14.6 18.9ZM24.4 14.2Q25 13.6 25.7 14.2L27.1 15.8L25.9 17.6L24.4 16.5L23.5 15.5Z',light:'m16.6 6.3 5.5-.7'},
};
export function KeeperEmote({host}:{host:RefObject<HTMLSpanElement|null>}){
 return <span ref={host} className="ri-keeper-emote" aria-hidden="true" hidden>
  <svg viewBox="0 0 32 32" width="30" height="30" focusable="false">
   {Object.entries(cuts).map(([key,c])=><g key={key} data-cut={key} strokeLinejoin="round" strokeLinecap="round">
    <path d={c.shape} fill={c.edge} stroke={c.edge} strokeWidth="3.1" transform="translate(0 .7)"/>
    <path d={c.shape} fill={c.fill} stroke="#fff4d6" strokeWidth="1.7"/>
    <path d={c.light} fill="none" stroke="#fff5dc" strokeWidth="1.6"/>
   </g>)}
  </svg>
 </span>;
}
export function showKeeperStamp(el:HTMLSpanElement,p:KeeperStamp){
 const first=el.hidden||el.dataset.line!==String(p.line);
 if(first){el.dataset.line=String(p.line);el.dataset.emotion=p.emotion;el.hidden=false;}
 el.style.transform='translate3d('+p.x+'px,'+p.y+'px,0)';
 // Sample the existing opening's elapsed game steps. Changing pages cannot
 // start another animation; no timer, detached nodes or particle queue.
 const a=p.age,open=Math.min(1,a/9),finish=Math.max(0,(a-(STAMP_TICKS-18))/18);
 const scale=open<1?.80+.20*open+.14*Math.sin(Math.PI*open):1;
 el.style.setProperty('--stamp-scale',scale.toFixed(3));
 el.style.setProperty('--stamp-lift',(2*(1-open)-2*finish).toFixed(2)+'px');
 el.style.setProperty('--stamp-angle',(-11*(1-open)-4*finish).toFixed(2)+'deg');
 el.style.setProperty('--stamp-alpha',(1-finish).toFixed(3));
}
