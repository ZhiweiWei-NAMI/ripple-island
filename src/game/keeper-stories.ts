import {OUTER, TRADES, type OuterId} from './campaign-types.ts';

// Authored page breaks, not sentences split by a length threshold. An item is the
// return value of exchange(); the step is the *post*-exchange counter. Reading
// or skipping a page never decides whether something was given.
type Pages = readonly [string, string] | readonly [string, string, string];
type Visitor = Exclude<OuterId, 'morning-moss'>;
export type KeeperContact = 'first' | 'repeat' | 'unknown';

// An introduction may share an interaction with a handoff. Neither waiting for
// a second visit nor finishing a page is a condition of receiving the item.
const meet: Record<Visitor, string> = {
  'moon-shell': '叫我青蛙就行。嘘，潮声咕咚咕咚，跟我一个嗓门。',
  'purple-bell': '我是钟壳兽。别人敲钟准时报点，偏我一敲就跑调，真苦恼。',
  'red-maple': '叫我小狐狸吧。鼻子这么灵，最先闻到的总是糖。',
  'wind-lantern': '我在这儿学修灯。听，纸翼没撑好，风一吹就响。',
};
const askAgain: Record<Visitor, string> = {
  'moon-shell': '又来陪我听潮啦？等泳圈回来了，咱们漂着听。',
  'purple-bell': '你回来得正好。快替我听听，刚这锤咚是不是又敲跑调了？',
  'red-maple': '我认得你的脚步！这回有没有甜丝丝的味道？',
  'wind-lantern': '你回来啦。灯架修好了，就等那片耐风的纸翼。',
};

const give: Record<OuterId,(item:string)=>Pages> = {
  'morning-moss': item => [
    '我是阿壳。听说你要出海找五岛的印记？',
    `那捎上「${item}」吧。月贝岛的青蛙还等着呢。`,
  ],
  'moon-shell': item => [
    '咕！我的泳圈！你摸，里面还有半口气。',
    `这只「${item}」给你。带去紫钟岛，找个伴奏吧。`,
  ],
  'purple-bell': item => [
    '呜哇！这只海螺刚好跟我跑在一个调上！',
    '吹响一合音就找准了调门，大钟每一锤都稳稳当当！',
    `这罐「${item}」谢你啦！赤枫岛那只小狐狸最馋它。`,
  ],
  'red-maple': item => [
    '整罐蜂糖都给我？你先把盖子拧紧，我怕我忍不住。',
    `拿，「${item}」。才不是我一屁股坐扁的。`,
    '去风灯岛找修灯学徒。纸翼还好，他看得出。',
  ],
  'wind-lantern': item => [
    '对，就是这种纸翼！折痕还在，我能把它撑起来。',
    `「${item}」托你带回晨苔岛，阿壳午睡用得上。`,
  ],
};

const need: Record<Visitor, readonly [string,string]> = {
  'moon-shell': [
    '嘘，你听那声咕咚。不是我，是潮水。',
    `我的「${TRADES[0]}」还在晨苔岛晾着。问问阿壳吧。`,
  ],
  'purple-bell': [
    '叮、咚……唉，我又把高低音敲反跑调了，真愁人。',
    `月贝岛的青蛙有只「${TRADES[1]}」。想请它陪我找找音准。`,
  ],
  'red-maple': [
    '等等，让我闻闻你的口袋。就闻一下！',
    `紫钟岛的钟壳兽有罐「${TRADES[2]}」。光想想，牙都黏了。`,
  ],
  'wind-lantern': [
    '灯架没坏。你瞧，这儿独独缺一片耐风纸翼。',
    `赤枫岛小狐狸的「${TRADES[3]}」够结实，正好补耐风纸翼。`,
  ],
};

// For an out-of-order visit, name both this resident's source and (when
// different) the player's actual next stop. These are not five copies of one
// instruction; even the extra directions stay in the resident's voice.
const detour: Partial<Record<Visitor, readonly string[]>> = {
  'purple-bell': ['先去晨苔岛找阿壳拿泳圈吧。青蛙收了才肯开嗓。'],
  'red-maple': [
    '先去晨苔岛找阿壳拿泳圈。你快去，我都等饿了。',
    '先送泳圈去月贝岛呀。青蛙手里有钟壳兽想要的东西。',
  ],
  'wind-lantern': [
    '先去晨苔岛。论针线活儿，阿壳比我在行。',
    '泳圈先送月贝岛。青蛙认得下一件东西。',
    '先把海螺带到紫钟岛。钟壳兽手里有狐狸想要的糖。',
  ],
};

// 阿壳 opens AND closes the loop. The four intermediate visits see different
// things actually being carried, not four fictional quest items.
const sewingTable: readonly Pages[] = [
  ['那圈线是我补的。摸摸看，不扎手吧？','把泳圈送到月贝岛吧，青蛙下了水还得靠它。'],
  ['眼罩还没等到，倒先听见你的海螺了。','带去紫钟岛吧，钟壳兽准能跟它唱到一块儿。'],
  ['这么香！我还当你怀里揣了个线团，原来是糖罐。','赤枫岛的小狐狸一闻就知道。我的午睡眼罩不急。'],
  ['纸风车压得真平，好在纸翼的筋还在。','先去风灯岛找修灯学徒，替我问问午睡眼罩。'],
];
const done: Record<OuterId,Pages> = {
  'morning-moss': ['抬一下伞，让我瞧瞧晴雨草的线脚。','好。草叶晃得动，结却没松。'],
  'moon-shell': ['我躺在你送回来的泳圈里，数浪花打哈欠。','数到第三朵，打哈欠的就变成我了。呱。'],
  'purple-bell': [
    '找到音准以后，我跟小海螺一唱一和，每声钟都敲得敞亮！',
    '连廊里的风听见这稳当拍子，都跟着轻快打转呢。',
    '蜂糖甜香正飘往赤枫岛，顺着红枫海风去瞧瞧那只小狐狸吧！',
  ],
  'red-maple': ['看什么？嘴边这一圈红的是枫叶染的。','金色那圈……好吧，我就舔了舔罐盖。'],
  'wind-lantern': ['我给纸翼留了半指空隙。','你听，风从那儿过，灯就不吱呀叫了。'],
};

export type KeeperEmotion = 'hello' | 'request' | 'thanks' | 'chat';
type Beat = {emotion:KeeperEmotion; pages:Pages};
const beat = (emotion:KeeperEmotion,pages:Pages):Beat => ({emotion,pages});

/** Choose the gesture and script on the same branch at the accepted opening.
 * A handoff wins even if this is also an introduction. A partial log never
 * turns an unknown prior acquaintance into a first meeting. */
export function keeperStoryBeat(id: OuterId, item: string|null, step: number, contact: KeeperContact): Beat {
  if (item !== null) {
    if (id === 'morning-moss' && step === TRADES.length) return beat('thanks', [
      '呀，我的午睡眼罩！这道歪针脚，我一摸就认得。',
      `低头，让我把「${item}」系在你的伞扣上。`,
    ]);
    const handoff = give[id](item);
    if (id === 'morning-moss' || contact !== 'first') return beat('thanks', handoff);
    // Keep the destination alongside the actual item when the introduction needs the first page.
    if (id === 'purple-bell') return beat('thanks', [meet[id], handoff[0], `吹响找回准音啦！「${item}」送你，赤枫岛狐狸最馋它。`]);
    if (id === 'red-maple') return beat('thanks', [meet[id], handoff[0], `拿，「${item}」！风灯岛的学徒会修。`]);
    return beat('thanks', [meet[id], handoff[0], handoff[1]]);
  }
  if (id === 'morning-moss') {
    // With a real exchange, step 0 or 5 here always returns an item.
    if (step >= TRADES.length) return beat('chat', done[id]);
    return beat('chat', sewingTable[step-1] ?? ['借我一点光，针眼儿太小啦。','好了，线头穿过去了。']);
  }
  if (step > OUTER.indexOf(id)) return beat('chat', done[id]);
  const [neutral, clue] = need[id], next = detour[id]?.[step];
  // An untracked older visit is neither a first time nor a remembered reunion.
  const greeting = contact === 'first' ? meet[id] : contact === 'repeat' ? askAgain[id] : neutral;
  return beat(contact === 'first' ? 'hello' : 'request', next ? [greeting, clue, next] : [greeting, clue]);
}

export function keeperStory(...args:Parameters<typeof keeperStoryBeat>):Pages {return keeperStoryBeat(...args).pages;}
