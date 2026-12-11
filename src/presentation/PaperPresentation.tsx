import {tactilePage,tactilePageEdge} from './ui-tactile-edges';
import {EmberLesson} from "./EmberLesson";
import {GlideLesson} from "./GlideLesson";
import {createSealLessonReader} from "./ember-lesson-gate";
import {PackPickupMark,PickupReceipt} from "./PickupReceipt";
import {createPickupInbox} from "./pickup-flow";
import {StaminaDenial} from "./StaminaDenial";
import {LandfallBanner} from "./LandfallBanner";
import {NpcBubble} from "./NpcBubble";
import {TeaBloom} from "./TeaBloom";
import {equipmentAfter} from "./pack-success-model";
import { setActorVisualChoices } from "../actors/visualChoices";
import {
  AppearancePrefs,
  appearanceSurface,
  outerSealCount,
} from "./asset-preferences";
import { AssetBook } from "./AssetBook";
import { OpeningCover } from "./OpeningCover";
import { CLIFF_LAUNCH_FACE, cliffLaunchReady, cliffLaunchText, fieldFaceLabel, learnedAction } from "./learned-action";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useStore } from "zustand";
import { useShallow } from "zustand/react/shallow";
import { hud, type HUD, type Panel } from "../game/ui-store";
import { listenSimulationBatch } from "../game/scheduler";
import { createLiveHud } from "./live-hud";
import { FieldCoins, FieldMeters, FieldTea } from "./FieldHud";
import {
  ITEMS,
  NAMES,
  OUTER,
  SKILLS,
  SKILL_NAMES,
  type CampaignCommand,
  type ItemSlot,
  type Journey,
} from "../game/campaign-types";
import { useThumbTap } from "./two-thumb-menu";
import { useDeviceInput } from "./use-device-input";
import { MAPLE_VINE_NOTICE } from "./maple-vine-notice";
import { ActionRail, NearAction, Stick, type Face } from "./controls";
import {
  FACE_SLOTS,
  bindOf,
  keycap,
  moveCaps,
  padcap,
  shellBindOf,
  shortcut,
} from "./bindings";
import { Chart, VoyageScroll, portBearing, CourseCaption } from "./Chart";
import { VoyagePostcard } from "./VoyagePostcard";
import { voyageEdge,voyageSurface } from "./voyage-surfaces";
import { livePostcardOpening } from "../game/postcard-opening";
import { BossBand } from "./BossBand";
import { FieldOpponents } from "./FieldFoes";
import { FieldNote, charterText } from "./FieldNote";
import { HintLedger } from "./hint-ledger";
import { touchVerb } from "./course";
import type { IslandId } from "../islands/contract";
import { ARCHIPELAGO, ISLAND_ORDER, islandAt } from "../islands/world";
import { Icon } from "./icons";
import { SaveJournal } from "./Journal";
import { PackInventory } from "./PackInventory";
import { PointerSlots, type Modality } from "./pointers";
import { tuneName, type PresentationMachine } from "./models";
import "./field.css";
import "./quest-layout.css";
import "./thumb-deck.css";
import "./island-paper-ui.css";
import "./contrast-floors.css";
import "./voyage-paper.css";
import "./desktop-key-deck.css";
import "./paper-reading.css";
import {QuestBook,TaskCard,FieldSurface,PostcardCompletionCard} from "./QuestPanels";
import {taskProof,provenPostcardSend,type TaskCompletion} from "./task-completion";
import {bellParcelSide,declineAutomaticBellGuide,leaveBellParcelRoute} from '../game/bell-parcel.ts';
import {WalkNotes,objective,selectedSide,type Side} from "./quest";
import {clearTrail,setTrail} from "./trail-link";
import { QuestPreference, questPreferenceStorage } from "./quest-preferences";
import { PurpleHeavyLesson } from "./PurpleHeavyLesson";

const selectShell = ({ panel, room, phase, input, loading, resumed, feedback, error }: HUD) =>
  ({ panel, room, phase, input, loading, resumed, feedback, error });
const nothing = () => {};
type Leaf = "glide" | "ember" | "home" | "chart" | "gear" | "settings" | "quests" | "postcard";
const pausePages: Record<Leaf, string> = {
  glide: "滑翔",
  ember: "余烬回响",
  home: "海岸手记",
  quests: "任务手记",
  chart: "群岛海图",
  postcard: "写张明信片",
  gear: "行囊与配装",
  settings: "声音与画面",
};
function Guide({ j, input }: { j?: Journey; input: Modality }) {
  if(input==="touch")return <><p className="pf-intro-text">左手掌方向，右手做动作。推着摇杆时，另一指仍可挥击或闪避。</p><dl className="pf-guide">{[
 ["左侧摇杆","推向行进方向，推满会快跑。掌舵时上下给帆、左右转向。"],["挥击","点右侧武器挥击，学会破壳重击后按住蓄力，松开出招。"],["闪避 / 滑翔","轻点闪避。集齐五印后，在起飞处或船上长按起飞。"],["潮盾","月贝钥印解锁后，面向来招按住。"],["互动","靠近可互动的对象，点右侧对应的图案和动作，例如「交谈」。无对象不会喝茶。"],["补给 / 手记","受伤时点茶壶。点暂停查看海图、行囊或游记；旋转屏幕不会重开。"],["任务引路","点当前任务开关路灯；点它旁边的手记能选支线。"]].map(([title,detail])=><div key={title}><dt>{title}</dt><dd>{detail}</dd></div>)}</dl>{j&&j.skills.length>0&&<details className="pf-skill-guide"><summary>已学会的招式（{j.skills.length}）</summary>{j.skills.map(k=><p key={k}>{SKILL_NAMES[SKILLS.indexOf(k)]}：{learnedAction(k,input,j)}</p>)}</details>}</>;
  const rows = [
    ["移动", moveCaps(), "两套方向键均可移动；海上前后给帆，左右掌舵。"],
    ["快跑 / 快航", keycap("run"), "步行或掌舵时按住。"],
    [
      "挥击",
      keycap("attack"),
      j?.skills.includes("break")
        ? "轻点挥击，长按蓄力后松开。"
        : "轻点挥击。破壳重击解锁后可长按蓄力。",
    ],
    [
      "闪避 / 滑翔",
      keycap("dodge"),
      "短按闪避。取得五枚钥印后，在起飞处或船上长按起飞；气流可回体力。",
    ],
    ["潮盾", keycap("guard"), "取得月贝岛钥印后，面向来招按住防守。"],
    [
      "互动",
      keycap("interact"),
      "只对身边出现名称的对象生效。没有对象时不会喝茶。",
    ],
    ["海盐柠檬茶", keycap("tea"), "受伤时按键或点右上茶杯。休息处可补给。"],
    ["行囊与配装", keycap("pack"), "随时查看特产材料、打造装备或试戴纸帽。"],
    ["群岛海图", keycap("chart"), "展开六岛海图查看泊位方位，不会直接传送。"],
    ["暂停", keycap("pause"), "可查看海图、换装、调整护佑，或备份游记。"],
  ];
  return (
    <>
      <p className="pf-intro-text">
        方向键移动，动作键使用招式。点当前任务开关路灯。
      </p>
      <dl className="pf-guide">
        {rows.map(([a, b, c]) => (
          <div key={a}>
            <dt>
              {a} <kbd className="keycap">{b}</kbd>
            </dt>
            <dd>{c}</dd>
          </div>
        ))}
      </dl>
      {j && j.skills.length > 0 && (
        <details className="pf-skill-guide">
          <summary>已学会的招式（{j.skills.length}）</summary>
          <dl>
            {j.skills.map((k) => (
              <div key={k}>
                <dt>{SKILL_NAMES[SKILLS.indexOf(k)]}</dt>
                <dd>{learnedAction(k, input, j)}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
      <p className="pf-footnote">
        手柄：左摇杆移动，{padcap("run")} 快跑；
        {FACE_SLOTS.map(
          (a, i) => padcap(a) + " " + ["挥击", "闪避", "防守", "互动"][i],
        ).join("，")}
        ；{padcap("tea")} 暖茶，{padcap("pause")} 暂停。菜单中用 Tab
        移动焦点，Enter 确认。
      </p>
    </>
  );
}
function useDeckFocus(active: boolean, token: string) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!active || !ref.current) return;
    const el = ref.current;
    const focusable = () =>
      Array.from(
        el.querySelectorAll<HTMLElement>(
          'button:not([disabled]),input:not([disabled]):not([hidden]),textarea:not([disabled]),select:not([disabled]),summary,[tabindex="0"]',
        ),
      ).filter((n) =>
        n.getClientRects().length !== 0 &&
        (!(n instanceof HTMLInputElement) || n.type !== "radio" || n.checked),
      );
    const handle = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const all = focusable(),
        a = all.at(0),
        z = all.at(-1);
      if (!a || !z) {
        e.preventDefault();
        el.focus();
        return;
      }
      if (
        e.shiftKey &&
        (document.activeElement === a || document.activeElement === el)
      ) {
        e.preventDefault();
        z.focus();
      } else if (
        !e.shiftKey &&
        (document.activeElement === z || document.activeElement === el)
      ) {
        e.preventDefault();
        a.focus();
      }
    };
    const f = requestAnimationFrame(() => {
      if (!el.contains(document.activeElement))
        el.focus({ preventScroll: true });
    });
    el.addEventListener("keydown", handle);
    return () => {
      cancelAnimationFrame(f);
      el.removeEventListener("keydown", handle);
    };
  }, [active, token]);
  return ref;
}
/** Campaign progress and action capabilities belong to the live game. Only user-selected visual preferences are kept apart; there is no second renderer or game clock. */
export function PaperPresentation({
  machine: m,
  view,
}: {
  machine: PresentationMachine | null;
  view: ReactNode;
}) {
  const v = useStore(hud, useShallow(selectShell)),
    s = m?.game.state,
    j = s?.journey,
    h = s?.hero,
    ctx = s?.context,
    playing = !!m && v.panel === "playing";
  const [page, setPage] = useState<Leaf>("home"),
    [port, setPort] = useState<IslandId | null>(null),
    [, paint] = useState(0),
    guideBack = useRef<Panel>("title");
  const [art] = useState(() => new AppearancePrefs(appearanceSurface()));
  const sealCount = outerSealCount(j?.keys);
  useLayoutEffect(() => {
    if (art.recognize(j?.keys)) paint((n) => n + 1);
  }, [art, sealCount, j]);
  const ledger = useMemo(() => new HintLedger(), [m]);
  const worldRef = useRef<HTMLDivElement>(null),
    slots = useMemo(() => m ? new PointerSlots(m.keys, () => m.game.cancelAttackContactIntent?.()) : null, [m]);
  const cancelLayoutContacts=useCallback(()=>{
    m?.game.cancelContactIntents?.();
    slots?.clear();
    m?.keys.clear();
  },[m,slots]);
  const resetDesktopModality=useCallback(()=>{
    if(m && m.keys.modality !== "keys") m.keys.modality = "keys";
    if(hud.getState().input !== "keys") hud.setState({ input: "keys" });
  },[m]);
  const {input,lastInput,contactGeneration}=useDeviceInput(v.input,playing,cancelLayoutContacts,resetDesktopModality);
  const panel = (p: Panel) => hud.setState({ panel: p, feedback: "" }),
    feedback = (t: string) => hud.setState({ feedback: t });
  const packFromField=useRef(false);
  const chartFromField=useRef(false);
  const packEntry=useRef<HTMLButtonElement>(null);
  const pickupInbox=useMemo(createPickupInbox,[s]);
  const readSealLesson=useMemo(()=>s?createSealLessonReader(s):null,[s]);
  const start = () => {
    setPage("home");
    if (m) {
      art.recognize(m.game.state.journey?.keys);
      setActorVisualChoices(m.game, art.choices, { unlocked: art.unlocked });
      m.start();
    }
    requestAnimationFrame(() =>
      worldRef.current?.focus({ preventScroll: true }),
    );
  };
  const guide = () => {
    guideBack.current = v.panel;
    panel("guide");
  };
  const back = () => {
    if (v.panel === "guide") {
      panel(guideBack.current);
      return;
    }
    if (v.panel === "diary") {
      panel("pause");
      setPage("home");
      return;
    }
    if (v.panel === "pause") {
      if(page==="gear" && packFromField.current){packFromField.current=false;start();return;}
      if(page==="chart" && chartFromField.current){chartFromField.current=false;start();return;}
      if(page==="postcard"||page==="ember"||page==="glide"){start();return;}
      if (page !== "home") {
        setPage("home");
        feedback("");
      } else start();
    }
  };
  const openCover = () => {
    // Called from the already-paused notebook. Keep this exact journey and
    // position, including when IndexedDB is unavailable. Do not create/reset a game.
    setPage("home");
    hud.setState({ panel: "title", resumed: true, feedback: "" });
  };
  const pausePage = (q: Leaf) => {
    setPage(q);
    m?.pause();
  };
  const openPack=()=>{packFromField.current=true;pausePage("gear");};
  const openChart=()=>{chartFromField.current=true;pausePage("chart");};
  const illustratedOpening = v.panel === "title" && !art.unlocked;
  const dialog = useDeckFocus(!playing, [v.panel, page].join("/"));
  const travelSurface=voyageSurface(v.panel,page);
  const priorSurface=useRef<typeof travelSurface>(travelSurface);
  const uiPaper=tactilePage(v.panel,page),oldUiPaper=useRef(uiPaper);
  useLayoutEffect(()=>{
    const edge=tactilePageEdge(oldUiPaper.current,uiPaper);
    oldUiPaper.current=uiPaper;
    if(edge&&m)m.audio.playUiSfx?.(edge.kind,{tick:m.game.state.tick,volume:m.game.state.journey?.volume,face:edge.face});
  },[uiPaper,m]);

  useLayoutEffect(()=>{
    const edge=voyageEdge(priorSurface.current,travelSurface);
    priorSurface.current=travelSurface;
    if(edge&&m)m.audio.playVoyagePaper(edge,m.game.state);
  },[travelSurface,m]);
  useLayoutEffect(()=>{
    if(!m||!playing)return;
    const state=m.game.state;
    // Do not replay a restored flag or an old notification. The live world supplies
    // a new opening for a real walk-in or an explicit E/tap at the bottle.
    let seen=livePostcardOpening(state)?.id??0;
    return listenSimulationBatch(()=>{
      if(hud.getState().panel!=="playing")return;
      const lesson=readSealLesson?.();
      if(lesson){setPage(lesson);m.pause();return;}
      const e=livePostcardOpening(state);
      if(!e||e.id===seen)return;
      seen=e.id;
      setPage("postcard");
      m.pause();
    });
  },[m,playing,readSealLesson]);
  useLayoutEffect(()=>{
    if(travelSurface==="chart"||travelSurface==="postcard"){
      if(dialog.current)dialog.current.scrollTop=0;
    }
  },[travelSurface,dialog]);
  const liveHud = useMemo(() => createLiveHud(m?.game, listenSimulationBatch, () => performance.now()), [m]);
  const subscribeShell = useCallback((notify: () => void) =>
    playing ? liveHud.subscribe(notify) : nothing, [playing, liveHud]);
  useSyncExternalStore(subscribeShell, liveHud.shell, liveHud.shell);
  // Native pointer captures and retained actions are both dropped when the surface disappears.
  useEffect(() => {
    if (!playing) slots?.clear();
    return () => slots?.clear();
  }, [playing, slots]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const shell = shellBindOf(e.code);
      if(shell&&!e.repeat&&!e.isComposing&&!e.altKey&&!e.metaKey&&!e.ctrlKey&&!e.defaultPrevented&&!((e.target as HTMLElement|null)?.closest?.("input,textarea,select,[contenteditable]:not([contenteditable=false])"))){
        const cur = hud.getState().panel;
        if(shell==="pack"&&j){
          if(cur==="playing"){e.preventDefault();openPack();return;}
          if(cur==="pause"&&page==="gear"){e.preventDefault();packFromField.current=false;start();return;}
        }
        if(shell==="chart"&&j){
          if(cur==="playing"){e.preventDefault();openChart();return;}
          if(cur==="pause"&&page==="chart"){e.preventDefault();chartFromField.current=false;start();return;}
        }
      }
      if (bindOf(e.code) && !e.metaKey && !e.ctrlKey && playing)
        lastInput.current = "keys";
      if (
        e.code === "Escape" &&
        !e.repeat &&
        !e.defaultPrevented &&
        hud.getState().panel !== "playing"
      ) {
        e.preventDefault();
        back();
      }
    };
    const touch = (e: globalThis.PointerEvent) => {
      if (e.pointerType === "touch" || e.pointerType === "pen")
        lastInput.current = "touch";
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", touch, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", touch, true);
    };
  }, [v.panel, page, m, playing]);
  const thumbTap=useThumbTap(input);
  const notes=useMemo(()=>new WalkNotes(),[m]);
  const [questPreference]=useState(()=>new QuestPreference(questPreferenceStorage()));
  const [questView,setQuestView]=useState(()=>questPreference.value);
  const [postcardReceipt,setPostcardReceipt]=useState<TaskCompletion|null>(null);
  const [side,setSide]=useState<Side>("main");
  useEffect(()=>{
    if(!postcardReceipt)return;
    if(v.panel!=="pause"||(page!=="home"&&page!=="postcard")||postcardReceipt.epoch!==s?.epoch){setPostcardReceipt(null);return;}
    const timer=window.setTimeout(()=>setPostcardReceipt(null),900);
    return ()=>window.clearTimeout(timer);
  },[postcardReceipt,v.panel,page,s?.epoch]);
  const toggleGuide=()=>{
    const next=questPreference.toggleGuide(performance.now());
    if(next){setQuestView(next);if(s&&m)m.audio.playQuestPing(s,next.lights?"on":"off");}
  };
  const toggleQuestDetails=()=>setQuestView(questPreference.toggleCompact());
  if(s&&playing)notes.observe(s);
  const [sideIsland,setSideIsland]=useState<IslandId|null>(null);
  const sideOwner=useRef<Journey|undefined>(undefined);
  const chosenSide=selectedSide(side,sideIsland,sideOwner.current,j);
  const activeSide=bellParcelSide(j,chosenSide,questView.lights);
  const saveBellChoice=(changed:boolean)=>{
    if(changed&&m)void m.store();
  };
  useLayoutEffect(()=>{
    // Receiving the gift with guide lights already off, or turning them off during
    // auto-follow, is a decline. Don't re-arm it upon import on another computer.
    saveBellChoice(declineAutomaticBellGuide(j,chosenSide,questView.lights));
  },[j,j?.bellParcelGuide,questView.lights,chosenSide]);
  const currentGoal=s?objective(s,input,notes,activeSide):null;
  const sceneKey=currentGoal?.id;
  useLayoutEffect(()=>{if(!s)return;setTrail(s,playing&&questView.lights,currentGoal);return()=>clearTrail(s);},[s,playing,questView.lights,sceneKey]);
  const selectRoute=(kind:Side)=>{
    const before=currentGoal?.id,after=s?objective(s,input,notes,kind)?.id:undefined;
    saveBellChoice(leaveBellParcelRoute(j,kind));sideOwner.current=j;setSide(kind);setSideIsland(j?.island??null);start();
    if(s&&m&&before&&after&&before!==after)m.audio.playQuestPing(s,"route");
  };
  const command = (
    op: CampaignCommand,
    id?: string | number,
    slot?: ItemSlot,
  ) => {
    if (!m?.game.command) {
      feedback("此处暂不能使用。");
      return false;
    }
    const state=m.game.state;
    const before=state.events.at(-1)?.id ?? -1;
    const ok = m.game.command(op, id, slot);
    if (!ok && (op==="craft" || op==="equip" || op==="hat" || op==="awaken" || op==="postcard"))
      m.audio.playUiDeny(state);
    const gearOp=op==="equip"||op==="hat";
    const changed=ok&&gearOp&&!!equipmentAfter(state,before);
    paint((n) => n + 1);
    const jj = m.game.state.journey;
    let msg = "";
    if (jj && ok) {
      if (op === "tone") msg = "已切换为" + tuneName(jj.tone) + "。";
      else if (op === "assist")
        msg =
          "顺风微澜已" +
          (jj.assist ? "开启。落败时可积攒护佑。" : "关闭，护佑层数已清零。");
      else if (
        op === "craft" && slot && typeof id === "number"
      )
        msg = "已制成「" + ITEMS[slot][id] + "」。";
      else if (gearOp && !changed) msg = "当前装备没有变化。";
      else if (op === "awaken")
        msg = "茶壶已经觉醒，暖茶补至 " + m.game.tea + "/" + jj.teaMax + "。";
      else if (op === "postcard") msg = "明信片写好了。可以继续航行。";
      else if (op === "volume")
        msg = "音量 " + Math.round(jj.volume * 100) + "%。";
    }
    feedback(changed ? "" : msg || (ok ? "已记入游记。" : "材料或条件不足，未消耗物品。"));
    if (ok) void m.store();
    return ok;
  };
  const sendPostcard=(choice:"boat"|"moss")=>{
    if(!m||!m.game.state.paused||hud.getState().panel!=="pause"||(page!=="home"&&page!=="postcard"))return;
    const read=(live:typeof m.game.state)=>{
      const j=live.journey,goal=objective(live,input,notes,"main");
      return j&&goal?taskProof(live,goal,"main",notes.at(j)):null;
    };
    const before=read(m.game.state);
    const ok=command("postcard",choice);
    if(!ok)return;
    const live=m.game.state;
    const receipt=provenPostcardSend(before,read(live),ok,choice);
    if(!receipt)return;
    setPostcardReceipt(receipt);
    feedback(""); // The committed paper card is the success receipt.
    m.audio.playQuestDone(receipt,live);
  };
  const menuDetail = (q: Leaf) => {
    if(q==="gear")packFromField.current=false;
    if(q==="chart")chartFromField.current=false;
    setPage(q);
    feedback("");
  };
  const sea = j?.travel === "boat",
    glide = j?.travel === "glide",
    shield = !j || j.skills.includes("tide"),
    charge = j?.skills.includes("break") ?? false,
    wing = j?.skills.includes("glide") ?? false;
  const underWing = glide && h ? islandAt(h) : null;
  // Journey.island remains the last landed port at sea; it is not a GPS label.
  const title = j
      ? glide
        ? underWing
          ? NAMES[underWing] + "上空"
          : "群岛海域"
        : sea
          ? "群岛海域"
          : NAMES[j.island]
      : "晨苔岛",
    room = j?.room || v.room;
  const launch = !!s&&cliffLaunchReady(s);
  const faces: Face[] = [
    {
      id: "attack",
      weapon: j?.equipment.weapon,
      label: fieldFaceLabel("attack", j?.skills || [], j?.travel),
      description: sea
        ? "掌舵时不能挥击"
        : glide
          ? "滑翔时不能挥击"
          : (charge ? "轻按挥击，长按蓄力后松开重击" : "朝面前挥击") +
            (j ? " · " + ITEMS.weapon[j.equipment.weapon] : ""),
      active: !sea && !glide,
      note: sea ? "掌舵中" : glide ? "滑翔中" : charge ? "长按蓄力" : undefined,
      commit:
        charge && !sea && !glide
          ? {
              phase: "charge",
              label: "松开重击",
              note: "已蓄力",
              description: "已蓄力，松开向面前重击",
            }
          : undefined,
    },
    {
      id: "dodge",
      label: launch ? CLIFF_LAUNCH_FACE : fieldFaceLabel("dodge", j?.skills || [], j?.travel),
      launch,
      description: launch ? cliffLaunchText(input) : sea
        ? wing
          ? "长按，从船上起飞"
          : "五枚钥印后可从船上起飞"
        : glide
          ? "短按收伞，陆地落脚，海上回船"
          : "短按闪避" + (wing ? "；在起飞处长按滑翔" : ""),
      active: sea ? wing : true,
      icon: launch || glide || (sea && wing) ? "glide" : "dodge",
      note: launch ? "长按" : sea ? (wing ? "长按起飞" : "掌舵中") : glide ? "短按" : undefined,
    },
    {
      id: "guard",
      label: fieldFaceLabel("guard", j?.skills || [], j?.travel),
      locked: !shield,
      commit:
        shield && !sea && !glide
          ? { phase: "guard", label: "举盾中", description: "正在面朝来招举盾" }
          : undefined,
      description: !shield
        ? "月贝岛钥印解锁"
        : sea
          ? "掌舵时不能举盾"
          : glide
            ? "滑翔时不能举盾"
            : "面向来招按住防守",
      active: shield && !sea && !glide,
      note: !shield
        ? "月贝印解锁"
        : sea
          ? "掌舵中"
          : glide
            ? "滑翔中"
            : undefined,
    },
    {
      id: "interact",
      contextId: ctx?.id,
      label: ctx?.label || "互动",
      touchLabel: ctx ? touchVerb(ctx.label) : undefined,
      description: ctx?.detail || "靠近可互动的对象才会生效",
      active: !!ctx,
      note: ctx ? undefined : "无对象",
    },
  ];
  const settings = () => {
    if (!m) return null;
    return (
      <>
        <p className="pf-facts">
          <span>声音 {m.game.muted ? "关" : "开"}</span>
          <span>画质 {m.game.quality === "high" ? "精细" : "轻量"}</span>
        </p>
        <div className="pf-command-grid">
          <button
            onClick={() => {
              m.game.setMuted(!m.game.muted);
              m.audio.setMuted(m.game.muted);
              hud.setState({ muted: m.game.muted });
              void m.store();
            }}
          >
            切换声音
          </button>
          <button
            onClick={() => {
              m.game.setQuality(m.game.quality === "high" ? "low" : "high");
              hud.setState({ quality: m.game.quality });
              void m.store();
            }}
          >
            切换画质
          </button>
        </div>
        {j && (
          <label className="pf-volume">
            音量{" "}
            <input
              aria-label="音量"
              type="range"
              min="0"
              max="100"
              step="5"
              value={Math.round(j.volume * 100)}
              onChange={(e) => command("volume", Number(e.target.value) / 100)}
            />
            <output>{Math.round(j.volume * 100)}%</output>
          </label>
        )}
      </>
    );
  };
  const hasLivingFoe = !!s?.boss && s.boss.hp > 0 || !!s?.adds?.some(p => p.hp > 0);
  const tea = m?.game.tea ?? 2;
  const supply = !!h && h.hp > 0 && h.hp < h.maxHp && tea > 0;
  const packPage = v.panel==="pause" && page==="gear" && !!(j&&s&&m);
  return (
    <main
      className={"pf-stage " + (input === "touch" ? "pf-touch" : "pf-fine")}
      data-panel={v.panel}
      data-input={input}
      onContextMenu={e=>{if(playing&&input==="touch")e.preventDefault();}}
    >
      {playing && s && <PurpleHeavyLesson state={s} input={input}/>}
      <div
        className="pf-world"
        aria-label="群岛游戏画面"
        tabIndex={-1}
        ref={worldRef}
      >
        {view}
        {s && <TeaBloom state={s} playing={playing}/>}
      </div>
      {s && <PickupReceipt state={s} inbox={pickupInbox} playing={playing} reading={v.panel==="pause"&&page==="gear"} entry={packEntry}/>}
      {playing && s && <StaminaDenial state={s}/>}
      {playing && s && <LandfallBanner state={s}/>}
      {playing && s && h && m && slots && (
        <FieldSurface touch={input==="touch"}
vitals={<>
          <div className="pf-vitals" data-avoid>
            <div className="pf-place">
              <Icon name={glide ? "glide" : sea ? "boat" : "compass"} />
              <div>
                <strong id="room">{title}</strong>
                <span>{room}</span>
              </div>
            </div>
            <FieldMeters feed={liveHud}/>
            {input!=="touch"&&<FieldTea feed={liveHud} input={input} machine={m}/>}
          </div>
          {input==="touch"&&<div className="pf-provision-shelf">
            <FieldTea feed={liveHud} input={input} machine={m}/>
            <FieldCoins feed={liveHud} input={input}/>
          </div>}
        </>}
tools={<>
          <div className="pf-tools" data-avoid={input === "touch" ? undefined : ""}>
            {input!=="touch"&&<FieldCoins feed={liveHud} input={input}/>}
            {j && <button type="button" className="pf-pack-shortcut" ref={packEntry} data-avoid={input==="touch"?"":undefined} data-pack-entry aria-label="打开行囊" aria-keyshortcuts={input==="keys"?shortcut("pack"):undefined} title={input==="keys"?"打开行囊 · "+keycap("pack"):"打开行囊"} {...thumbTap(openPack)}><PackPickupMark inbox={pickupInbox}/><b>行囊</b>{input==="keys"&&<kbd className="keycap">{keycap("pack")}</kbd>}</button>}
            <button
              className="pf-pause" data-avoid={input === "touch" ? "" : undefined}
              aria-label="暂停并打开手记"
              title={input === "touch" ? "暂停 · 操作说明" : "暂停 · " + (input === "pad" ? padcap("pause") : keycap("pause"))}
              aria-keyshortcuts={input==="touch"?undefined:shortcut("pause")}
              {...thumbTap(() => pausePage("home"))}
            >
              <Icon name="pause" />
              {input!=="touch"&&<kbd className="keycap">{input === "pad" ? padcap("pause") : keycap("pause")}</kbd>}
            </button>
          </div>
        </>}
chart={<>
          {j && (
            <button
              className="pf-mini"
              data-avoid
              aria-label="暂停并查看海图"
              aria-describedby={
                port && j.region === "sea" && !j.transition
                  ? "pf-marked-berth"
                  : undefined
              }
              aria-keyshortcuts={input === "keys" ? shortcut("chart") : undefined}
              title={input === "keys" ? "海图 · " + keycap("chart") : "海图"}
              {...thumbTap(openChart)}
            >
              <Chart
                journey={j}
                pilot={j.region === "sea" && !j.transition ? h : null}
                marked={port}
                at={j.region === "arena" ? ARCHIPELAGO[j.island].center : h}
              />
              {input === "keys" && <kbd className="keycap pf-mini-keycap" aria-hidden="true">{keycap("chart")}</kbd>}
              {port && j.region === "sea" && !j.transition && (
                <CourseCaption port={port} at={h} />
              )}
            </button>
          )}
        </>}
encounter={j?.encounter === "field" ? (
            <FieldOpponents machine={m} soloPhase={v.phase} />
          ) : (j?.encounter === "boss" || (!j && s.mode === "arena")) && (
            <BossBand game={m.game} phase={v.phase}/>
          )}
speaker={<NpcBubble s={m.game.state} input={input} onInk={m.audio.playNpcInk} interact={()=>{m.audio.unlock();m.keys.press("interact",input==="touch"?"touch":"keys");m.keys.release("interact");}}/>}
notices={<>
          {ctx && <NearAction id={ctx.id} label={ctx.label} input={input} launch={launch}
            paper={ctx.paper==="open"||ctx.paper==="auto" ? ctx.detail : undefined}
            dismiss={()=>m.game.dismissTrailNotice?.()}/>}
          {!ctx && j?.island==="red-maple" && j.region==="land" && !j.skills.includes("ember") &&
            <NearAction id={MAPLE_VINE_NOTICE.id} input={input} label={MAPLE_VINE_NOTICE.title}
              noticeTitle={MAPLE_VINE_NOTICE.title} paper={MAPLE_VINE_NOTICE.copy}/>}
          <FieldNote machine={m} ledger={ledger} input={input} />
        </>}
movement={<>
          <div
            className="pf-left"
            data-avoid={input === "touch" ? undefined : ""}
          >
            {input === "touch" ? (
              <Stick
                slots={slots}
                input={input}
                mode={j?.travel || "foot"}
                unlock={() => {
                  m.audio.unlock();
                }}
              />
            ) : (
              <div className="pf-walk">
                <span>
                  <kbd className="keycap">{input === "pad" ? "左摇杆" : moveCaps()}</kbd>{" "}
                  {sea ? "掌舵" : glide ? "控制滑翔" : "移动"}
                </span>
                {!glide && (
                  <span>
                    <kbd className="keycap">{input === "pad" ? padcap("run") : keycap("run")}</kbd>{" "}
                    {sea ? "快航" : "快跑"}
                  </span>
                )}
              </div>
            )}
          </div>
        </>}
actions={<>
          <ActionRail
            key={contactGeneration}
            faces={faces}
            input={input}
            slots={slots}
            port={m.keys}
            state={s}
            chargeSource={m.game}
          />
        </>}
task={currentGoal&&<TaskCard goal={currentGoal} input={input} on={questView.lights} compact={questView.compact} toggle={toggleGuide}
          proof={j?taskProof(s,currentGoal,activeSide,notes.at(j)):null}
          onComplete={receipt=>m.audio.playQuestDone(receipt,s)}
          open={()=>pausePage("quests")}
          liveBoss={j?.region==="arena" && j.encounter==="boss" && !!currentGoal.combat && hasLivingFoe}
          byPurpleChime={j?.island==="purple-bell" && j.region==="land" &&
            (ctx?.id==="puzzle-1" || ctx?.id==="puzzle-2" || ctx?.id==="puzzle-3")}/>} />
      )}
      {!playing && (
        <div className={illustratedOpening ? "pf-veil ripple-launch-veil" : "pf-veil"}>
          <section
            ref={dialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="pf-menu-title"
            tabIndex={-1}
            data-ember-slip={v.panel==="pause"&&page==="ember"?"":undefined}
            data-voyage-sheet={travelSurface==="field"||travelSurface==="other"?undefined:travelSurface}
            className={
              illustratedOpening ? "ripple-launch" :
              "pf-sheet " + (v.panel==="pause"&&page==="gear"?"pack-sheet ":"") +
              (v.panel === "title"
                ? "pf-cover" + (art.unlocked ? " pf-cover-gallery" : "")
                : "")
            }
          >
            {!illustratedOpening && !(v.panel==="pause"&&page==="ember") && <div className="pf-stamp">
              <span />
              <Icon name={v.panel==="pause"&&page==="glide"?"glide":"compass"} />
              <span />
            </div>}
            {illustratedOpening && (
              <OpeningCover
                ready={!!m && !v.loading}
                label={v.loading ? "海风将至…" : v.resumed ? "继续游记" : "踏上旅途"}
                stopover={v.resumed && j ? { island: title, room, seals: sealCount, total: OUTER.length } : undefined}
                depart={start}
                guide={guide}
              />
            )}
            {v.panel === "title" && !illustratedOpening && (
              <>
                <div className="pf-cover-layout">
                  <div className="pf-cover-lead">
                    <div className="pf-eyebrow">纸岛航海手记</div>
                    <h1 id="pf-menu-title">涟漪群岛</h1>
                    <p className="pf-intro-text">
                      {v.resumed && j ? (
                        <>
                          游记停在{title} · {room}。<br />
                          已收集 {sealCount}/{OUTER.length} 枚外岛钥印。
                        </>
                      ) : (
                        <>
                          先去晨苔码头的针线摊，找阿壳交谈。
                          <br />
                          集齐五枚外岛钥印，再去点亮中心灯塔。
                        </>
                      )}
                    </p>
                    <button
                      className="pf-primary"
                      disabled={!m || v.loading}
                      onClick={start}
                    >
                      {v.loading
                        ? "海风将至…"
                        : v.resumed
                          ? "继续游记"
                          : "踏上旅途"}{" "}
                      <span>↗</span>
                    </button>
                    <button className="pf-small-link" onClick={guide}>
                      查看操作
                    </button>
                  </div>
                  {m && (
                    <AssetBook
                      prefs={art}
                      seals={sealCount}
                      select={(key, id) => {
                        if (art.choose(key, id)) paint((n) => n + 1);
                      }}
                    />
                  )}
                </div>
                <small className="pf-folio">群岛纪行 · 01</small>
              </>
            )}
            {v.panel === "error" && (
              <>
                <div className="pf-eyebrow">航行条件</div>
                <h2 id="pf-menu-title">暂时无法启程</h2>
                <p>{v.error}</p>
                <small>
                  本文件可离线打开；请使用支持 WebGL 2 且启用硬件加速的浏览器。
                </small>
              </>
            )}
            {v.panel === "guide" && (
              <>
                <div className="pf-eyebrow">行旅便笺</div>
                <h2 id="pf-menu-title">操作说明</h2>
                <div className="paper-menu-reading" role="region" aria-label="操作说明正文" tabIndex={0}><Guide j={j} input={input} /></div>
                <button className="pf-primary" {...thumbTap(back)}>
                  知道了
                </button>
              </>
            )}
            {v.panel === "diary" && m && (
              <>
                <div className="pf-eyebrow">航海手记</div>
                <h2 id="pf-menu-title">管理游记</h2>
                <div className="paper-menu-reading" role="region" aria-label="游记管理内容" tabIndex={0}><SaveJournal m={m} feedback={feedback} /></div>
                <button className="pf-back" {...thumbTap(back)}>
                  返回手记
                </button>
              </>
            )}
            {v.panel === "pause" && m && (
              <>
                {page==="ember"&&j ? <EmberLesson input={input} attack={faces[0]} close={start}/> : page==="glide"&&j ? <GlideLesson input={input} journey={j} close={start}/> : !packPage && <>
                <div className="pf-eyebrow">
                  {title} / {room}
                </div>
                <h2 id="pf-menu-title">{page==="postcard"&&j?.ending==="postcard"?"明信片寄出了":pausePages[page]}</h2></>}
                {page === "home" && (
                  <>
                    <button className="pf-primary" {...thumbTap(start)}>
                      继续前行 <span>↗</span>
                    </button>
                    {j && <p className="pf-current-course">{charterText(j)}</p>}
                    <div className="pf-command-grid">
                      <button onClick={()=>menuDetail("quests")}>任务手记</button>
                      <button onClick={guide}>操作说明</button>
                      <button onClick={() => menuDetail("chart")}>
                        查看海图
                      </button>
                      <button onClick={() => menuDetail("gear")}>
                        行囊与配装
                      </button>
                      <button onClick={() => panel("diary")}>管理游记</button>
                    </div>
                    {j && (
                      <div className="pf-tunings">
                        <div>
                          <strong>武器双调</strong>
                          <small>
                            {j.tone === "wind"
                              ? "疾风：挥击更强，快跑省力"
                              : "沉潮：防守与回气更稳"}
                          </small>
                          <div className="pf-tabs">
                            {(["wind", "tide"] as const).map((t) => (
                              <button
                                key={t}
                                aria-pressed={j.tone === t}
                                onClick={() => {
                                  if (j.tone !== t && command("tone"))
                                    m?.audio.playUiSfx?.("ui_tab",{tick:s?.tick,volume:j?.volume});
                                }}
                              >
                                {tuneName(t)}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div>
                          <strong>顺风微澜</strong>
                          <small>
                            护佑 {j.blessing} / 3 层
                            {j.assist && j.blessing > 0 ? " · 关闭会清零" : ""}
                          </small>
                          <button
                            className="pf-switch"
                            role="switch"
                            aria-checked={j.assist}
                            aria-label="顺风微澜护佑"
                            onClick={() => command("assist")}
                          >
                            {j.assist ? "已开启" : "未开启"}
                          </button>
                        </div>
                      </div>
                    )}
                    {j?.ending==="lit"&&j.flags.includes("postcard-open")&&
                      <VoyagePostcard pattern={null} receipt={null} input={input} submit={sendPostcard}/>}
                    {j?.ending==="postcard"&&<VoyagePostcard pattern={j.postcard}
                      receipt={postcardReceipt?.epoch===s?.epoch?postcardReceipt:null} input={input} submit={sendPostcard}>
                      <PostcardCompletionCard choice={j.postcard} receipt={postcardReceipt?.epoch===s?.epoch?postcardReceipt:null}/>
                    </VoyagePostcard>}
                    <button
                      className="pf-small-link"
                      onClick={() => menuDetail("settings")}
                    >
                      声音与画面
                    </button>
                    <button className="pf-small-link" onClick={openCover}>
                      返回首页
                    </button>
                  </>
                )}
                {page === "chart" && j && h && (
                  <>
                  <div className="voyage-chart paper-menu-reading" role="region" aria-label="海图及说明" tabIndex={0}>
                    <VoyageScroll><Chart
                      journey={j}
                      pilot={j.region === "sea" && !j.transition ? h : null}
                      marked={port}
                      at={
                        j.region === "arena" ? ARCHIPELAGO[j.island].center : h
                      }
                      large
                    /></VoyageScroll>
                    <div className="voyage-chart-notes">
                    <label className="pf-course">
                      标注泊位{" "}
                      <select
                        aria-label="标注泊位（只作航向指引）"
                        value={port || ""}
                        onChange={(e) =>
                          setPort((e.target.value || null) as IslandId | null)
                        }
                      >
                        <option value="">不标注</option>
                        {ISLAND_ORDER.map((id) => (
                          <option key={id} value={id}>
                            {NAMES[id]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <ul className="voyage-chart-symbols" aria-label="海图图例">
                      <li><i data-kind="berth"/>实际泊位</li>
                      <li><i/>当前位置</li>
                      <li><i data-kind="arrow"/>航行朝向</li>
                    </ul>
                    <p>
                      {port
                        ? portBearing(
                            j.region === "arena"
                              ? ARCHIPELAGO[j.island].center
                              : h,
                            port,
                          )
                        : charterText(j)}
                      <br />
                      <small>
                        {j.region === "arena"
                          ? "当前在试场，亮点标出所在的岛。"
                          : j.region === "sea"
                            ? "金色箭尖表示船首或滑翔方向。"
                            : "亮点表示当前位置。"}{" "}
                        空心圆是泊位。绕岸驶入木栈外端的双浮标之间，再互动上岸。虚线只标方向，不是航道。
                      </small>
                    </p>
                    </div>
                  </div>
                  <button type="button" className="pf-back voyage-chart-return" {...thumbTap(back)}>返回手记</button>
                  </>
                )}
                {page==="postcard"&&j&&<VoyagePostcard pattern={j.postcard}
                  receipt={postcardReceipt?.epoch===s?.epoch?postcardReceipt:null} input={input} submit={sendPostcard} close={start}>
                  {j.ending==="postcard"&&<PostcardCompletionCard choice={j.postcard}
                    receipt={postcardReceipt?.epoch===s?.epoch?postcardReceipt:null}/>}
                </VoyagePostcard>}
                {page==="quests"&&j&&currentGoal&&<>
                  <div className="q-journal-scroll" role="region" aria-label="任务手记正文" tabIndex={0}>
                    <div className="q-view-setting">
                      <button type="button" data-quest-fold aria-label="任务栏精简显示" aria-pressed={questView.compact} {...thumbTap(toggleQuestDetails)}>
                        {questView.compact?"展开任务栏详情":"精简任务栏"}
                      </button>
                      <small>{questView.lights?"精简后仍可打开手记看完整任务。":"引路已关闭，换任务不会自动打开。"}</small>
                    </div>
                    <QuestBook j={j} goal={currentGoal} notes={notes} side={activeSide} choose={selectRoute} skip={()=>{notes.skip(j);selectRoute("main");}}/>
                  </div>
                  <footer className="q-journal-footer">
                    <button className="pf-primary" {...thumbTap(start)}>继续前行</button>
                    <button className="pf-back" {...thumbTap(back)}>返回手记</button>
                  </footer>
                </>}
                {packPage && j && s && m && <PackInventory heading={<><div className="pf-eyebrow">{title} / {room}</div><h2 id="pf-menu-title">{pausePages.gear}</h2></>} back={packFromField.current?undefined:back} state={s} j={j} input={input} tea={tea} playMenu={(kind,tick)=>m.audio.playPackMenu(kind,tick,j.volume)} previewHat={()=>m.audio.playUiSfx?.("ui_equip",{tick:s.tick,volume:j.volume,gain:.44,rate:.92,semantic:"hat_preview"})} canDrink={supply} workbench={!packFromField.current} call={command} close={start} drink={()=>{if(!supply)return;start();m.keys.press("tea",input==="touch"?"touch":"keys");m.keys.release("tea");}}/>}
                {page === "settings" && settings()}
                {page !== "home" && page!=="glide" && page!=="ember" && page!=="postcard" && page!=="chart" && !packPage && !(page==="quests" && j && currentGoal) && (
                  <button className="pf-back" onClick={back}>
                    返回手记
                  </button>
                )}
              </>
            )}
            {v.feedback && (
              <p className="pf-feedback" role="status" aria-live="polite">
                {v.feedback}
              </p>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
