import {EMBER_COLORS as C, EMBER_LEAF} from "../fx/ember-paper-colors";
import {emberLeaves,paperDaybook} from "../scene/daylight-palette";
import {keycap,padcap} from "./bindings";
import type {Face} from "./controls";
import type {Modality} from "./pointers";
import {TouchCrest} from "./TouchCrest";
import {InventoryGlyph} from "./item-symbol";
import {useThumbTap} from "./two-thumb-menu";
import "./ember-lesson.css";

const leafOutline=EMBER_LEAF.map(([x,y])=>x+","+-y).join(" ");
const maple=paperDaybook("red-maple");
const arrangements=[[[35,28,-9]],[[21,29,-14],[49,26,13]],[[16,23,-15],[53,23,15],[35,42,-3]]];
function Leaves({count}:{count:number}){
  const full=count===3;
  return <svg viewBox="0 0 70 60" aria-hidden="true" focusable="false">
    {arrangements[count-1].map(([x,y,angle],i)=><g key={i} data-lesson-leaf="" transform={`translate(${x} ${y}) rotate(${angle}) scale(12)`}>
      <path d="M-.18 .54 -.045 .5 .055 1 -.11 1.32 -.22 1.3Z" fill={C.seedStem}/>
      <polygon points={leafOutline} fill={C.seedEdge} transform={`translate(.012 .06) scale(${full?1.15:1.09})`}/>
      <polygon points={leafOutline} fill={full?C.seedRidge:C.seedRed} stroke={C.seedEdge} strokeWidth={full?".09":".07"} strokeLinejoin="round"/>
      <path d="M0 -1.13 .23 -.56 .54 -.75 .48 -.30 .94 -.38 .58 .01 .78 .30 .29 .45 -.07 1.02Z" fill={C.seedFold}/>
      <path d={full?"M-.16 .70 .02 -.84 .18 .42Z":"M-.10 .77 .035 -.70 .105 .38Z"} fill={C.seedSpine}/>
      <path d={full?"M0 .56 .15 .06 0 -.72 -.15 .06Z":"M-.035 .34 .022 -.44 .052 .20Z"} fill={C.seedCore}/>
    </g>)}
  </svg>;
}
// A diagram only. No feedback events, new combat inputs, simulated damage, or items.
function RingPlate(){
  return <svg viewBox="0 0 224 102" preserveAspectRatio="xMidYMid slice" role="img" aria-label="赤枫色的地面上，金红色火环从中间向外展开。">
    <path d="M0 0H224V102H0Z" fill={maple.paper[0]}/>
    <path d="M0 17 42 9 78 15 118 3 159 7 207 0 224 0V102H0Z" fill={emberLeaves[1]}/>
    <path d="M0 69 46 53 86 62 117 42 167 53 213 34 224 39V102H0Z" fill={emberLeaves[0]}/>
    <path d="m0 72 52-16 36 10 28-18 50 12 58-20m-206 46 27-8m134 10 23-7" fill="none" stroke={emberLeaves[2]} strokeWidth="1.6" opacity=".67"/>
    <g opacity=".78" fill={C.coal}><path d="m10 24 9 2 4 5-10-3zm14-5 4-4 5 3-7 5zm168 62 13-4-6 7-11 1z"/></g>
    <ellipse cx="113" cy="56" rx="72" ry="27" fill="none" stroke="#fff0bf" strokeWidth="1.2" strokeDasharray="3.2 4.5" opacity=".85"/>
    <ellipse cx="113" cy="57" rx="11" ry="3.2" fill={C.soot} opacity=".8"/>
    <path d="m106 56 7-11 7 11-7 3z" fill={C.seedCore} stroke={C.seedEdge} strokeWidth="1.35"/>
    <g className="ember-lesson-ring" data-lesson-ring="">
      <ellipse cx="113" cy="56" rx="71.8" ry="26.8" fill="none" stroke={C.soot} strokeWidth="8"/>
      <ellipse cx="113" cy="55.3" rx="71.2" ry="26" fill="none" stroke={C.red} strokeWidth="4.7"/>
      <ellipse cx="113" cy="54.8" rx="70.5" ry="25.4" fill="none" stroke={C.tip} strokeWidth="2.15" strokeDasharray="31 5 21 5"/>
      {[[43,59,-30],[68,76,-13],[111,82,7],[155,76,13],[181,57,29],[166,40,30],[122,31,10],[79,33,-11],[52,44,-27]].map(([x,y,d],i)=><g key={i} transform={`translate(${x} ${y}) rotate(${d})`}>
        <path d="m-7 0 4-5 2 2 6-11-1 11-4 4z" fill={C.soot}/>
        <path d="m-5 0 2-3 2 2 4-7-1 6-3 2z" fill={C.lick}/>
        <path d="m-3 -.25 1.8-1.3 1.6.1 1.9-4.3-1.2 4.7-2.5 1.25z" fill={C.tip}/>
      </g>)}
    </g>
  </svg>;
}

export function EmberLesson({input,attack,close}:{input:Modality;attack:Face;close:()=>void}){
  const thumb=useThumbTap(input);
  return <article className="ember-lesson">
    <header className="ember-heading">
      <i className="ember-seal"><InventoryGlyph item={{kind:"seal",island:"red-maple"}}/></i>
      <div><small>赤枫岛 · 第四枚钥印</small><h2 id="pf-menu-title">余烬回响</h2></div>
      <span className="ember-tab">招式手记<br/><b>肆</b></span>
    </header>
    <p className="ember-use">{input==="touch"?<>轻点 <span className="ember-touch-key"><TouchCrest face={attack}/>{attack.label}</span></>:
      <>轻按 <kbd>{input==="pad"?padcap("attack"):keycap("attack")}</kbd> 挥击</>}，每次挥中对手，身边就添一片枫叶。空挥不算。</p>
    <div className="ember-spread">
      <ol className="ember-leaf-row" aria-label="命中三次的枫叶变化">{["一片火种","再添一片","三片点燃"].map((name,i)=>
        <li key={name} data-leaf-step={i+1}><span>第 {i+1} 击</span><Leaves count={i+1}/><strong>{name}</strong></li>)}</ol>
      <figure className="ember-swatch"><figcaption>火环示意</figcaption><RingPlate/></figure>
    </div>
    <div className="ember-footer"><p><strong>在红枫地上认火种</strong><br/>找深墨外沿与炽白金叶心。第三片满点时，火种齐亮，脚下火环绽开。</p>
      <button className="pf-primary" type="button" {...thumb(close)}>收起手记 <span aria-hidden="true">↗</span></button></div>
  </article>;
}
