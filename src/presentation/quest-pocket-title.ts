import {MOON_NEXT_GOAL, WIND_GLIDE_GOAL, type Goal} from "./quest.ts";

/** Read the goal that is already active rather than the nearest interactable
 * (standing by a middle bell does not make it the next note). The full
 * title stays in the button's accessible name and in the journal. */
export function pocketGoalTitle(g: Pick<Goal,"id"|"title">): string {
  const title=g.title.replace(/^(?:选做|可选)：/,"");
  if(/^side:puzzle:purple-bell:[123]$/.test(g.id)){
    const tone=title.match(/ · ([低中高])音$/)?.[1];
    if(tone)return "敲"+tone+"音钟";
  }
  const challenge=title.match(/^(?:迎战|去挑战)(.+)$/)?.[1];
  if(challenge){
    const parts=challenge.split("·");
    const name=parts[0].endsWith("王")?parts[0]:parts.at(-1)!;
    return g.id.startsWith("boss-fight:")?"战"+name:name;
  }
  if(g.title===MOON_NEXT_GOAL)return "回岛→紫钟岛";
  if(g.title===WIND_GLIDE_GOAL)return "峭壁起飞→灯塔";
  if(g.id==="purple-bell:visit:door")return "进地牢入口";
  if(g.id==="purple-bell:visit:forge")return "过锻钟室";
  if(g.id==="morning-moss:trade")return "找阿壳";
  if(g.id.endsWith(":chest"))return "开收藏匣";
  if(g.id.startsWith("claim:"))return "拾取钥印";
  if(g.id.startsWith("exit:")||g.id==="field-return")return "双灯回岛";
  if(g.id==="lighthouse-center:lighthouse")return "点亮灯塔";
  if(g.id==="lighthouse-center:postcard")return "写明信片";
  if(g.id==="choose-postcard")return "寄明信片";
  if(g.id==="done")return "已寄明信片";
  return title.replace(/^(?:穿过|走进|经过|走到|进入|去找)/,"");
}
