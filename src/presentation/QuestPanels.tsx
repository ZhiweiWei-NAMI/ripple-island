import type {ReactNode} from "react";
import { NAMES, OUTER, BOSS_NAMES, type Journey, type OuterId } from "../game/campaign-types";
import type {Goal, Side, WalkNotes} from "./quest";
import {visits} from "./quest";
import {Icon} from "./icons";
import type {Modality} from "./pointers";
import {useThumbTap} from "./two-thumb-menu";

type Sections={vitals:ReactNode;tools:ReactNode;chart:ReactNode;field:ReactNode;task:ReactNode;movement:ReactNode;actions:ReactNode};
/** Different interaction trees; the desktop toolbar and two thumb zones share only game commands. Neither layout starts a second world. */
export function DesktopField(p:Sections){return <section className="pf-overlay q-desktop" data-frontend="desktop" aria-label="桌面游戏操作"><header className="q-status">{p.vitals}{p.tools}</header><aside className="q-desk-log">{p.task}{p.chart}</aside>{p.field}<footer className="q-keyboard-deck" aria-label="操作快捷键">{p.movement}{p.actions}</footer></section>;}
export function TouchField(p:Sections){return <section className="pf-overlay q-touch" data-frontend="touch" aria-label="触屏游戏操作"><header className="q-pocket-head">{p.vitals}{p.tools}{p.chart}</header><aside className="q-pocket-task">{p.task}</aside>{p.field}<div className="q-left-thumb" aria-label="左手移动">{p.movement}</div><div className="q-right-thumb" aria-label="右手动作">{p.actions}</div></section>;}
/** Keep one pair of actual buttons for both the full card and the narrow
 * chime pocket. Collapsing therefore preserves focus and guide state. */
export function TaskCard({
  goal: g, input, on, compact, toggle, open, byPurpleChime,
}: {
  goal: Goal; input: Modality; on: boolean; compact: boolean; toggle: () => void; open: () => void;
  byPurpleChime?: boolean;
}) {
  const tap=useThumbTap(input);
  return (
    <div className={'q-task'+(g.combat?' q-fighting':'')} data-task-id={g.id}
      data-chime-pocket={byPurpleChime ? "" : undefined} data-player-compact={compact ? "" : undefined} data-avoid>
      <button type="button" className="q-task-switch" {...tap(toggle)} aria-pressed={on}
        aria-label={'当前任务：'+g.title+'，'+(on?'关闭引路':'开启引路')}>
        <span className="q-task-line">
          <span className="q-seed" aria-hidden="true">◈</span>
          <small>{g.combat?'迎战 · 路灯暂隐':g.optional?'支线任务':'当前任务'}</small>
          <span className={'q-toggle'+(!on?' q-off':'')}>{on?'关闭引路':'开启引路'}</span>
        </span>
        <strong>{g.title}</strong>
        <span className="q-task-instruction">{g.instruction}</span>
        <span className="q-task-pocket-label" aria-hidden="true"><b>引路</b><small>{on?'开':'关'}</small></span>
      </button>
      <button type="button" className="q-log-open" {...tap(open)} aria-label="打开任务手记" title="打开任务手记">
        <Icon name="compass"/><span>手记</span>
      </button>
    </div>
  );
}
export function QuestBook({j,goal,side,notes,choose,skip}:{j:Journey;goal:Goal;side:Side;notes:WalkNotes;choose:(s:Side)=>void;skip:()=>void}){const i=j.island as OuterId,rows=visits[i];return <div className="q-book"><p className="q-live"><small>眼下要做</small><strong>{goal.title}</strong>{goal.instruction}</p>{rows&&j.region==='land'&&<><h3>{NAMES[i]} · 岛上路线</h3><ol>{rows.map((r,k)=><li key={r.id} className={k<notes.at(j)?'q-past':''}>{r.label}<small>{k<notes.at(j)?'已走过或略过':'可绕过'}</small></li>)}<li>{BOSS_NAMES[OUTER.indexOf(i)]}<small>{j.clears.includes(i)?'已击败':'挑战试场'}</small></li><li>拾取钥印，回码头扬帆<small>{j.keys.includes(i)?'已拾取':'主线'}</small></li></ol><div className="pf-command-grid">{!j.keys.includes(i)&&<><button onClick={()=>choose('main')}>跟随主线</button>{notes.at(j)<rows.length&&<button onClick={skip}>绕过沿途停靠，直接去试场</button>}</>}{!j.flags.includes('field:'+i)&&<button aria-pressed={side==='field'} onClick={()=>choose('field')}>追踪练习旗（选做）</button>}{!j.flags.includes('chest:'+i)&&<button aria-pressed={side==='secret'} onClick={()=>choose('secret')}>追踪本岛机关（选做）</button>}{j.keys.includes(i)&&<button onClick={()=>choose('main')}>回到主线</button>}</div></>}<h3>海上行程 · {j.keys.length}/5 枚钥印</h3><div className="q-itinerary">{OUTER.map(k=><span key={k} className={j.keys.includes(k)?'q-sealed':''}>{j.keys.includes(k)?'✓ ':''}{NAMES[k]}</span>)}<span>中心灯塔</span></div><p className="pf-footnote">沿途推荐停靠并非通关条件。点画面上的任务可开关地面路灯；战斗中路灯暂隐，不会替你移动或开战。</p></div>;}
