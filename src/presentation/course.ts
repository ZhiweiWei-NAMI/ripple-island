/** SVG map coordinates grow right/down; world +Z is south, world +X east.  Account
 * for the non-square chart scales rather than rotating the hull in world radians. */
export function chartHeading(worldYaw: number, xScale: number, zScale: number) {
  return (
    (Math.atan2(Math.sin(worldYaw) * xScale, -Math.cos(worldYaw) * zScale) *
      180) /
    Math.PI
  );
}
export function compass(dx: number, dz: number) {
  return ["北", "东北", "东", "东南", "南", "西南", "西", "西北"][
    (Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) + 8) % 8
  ];
}
/** Compact touch verbs only. Screen-reader names/keyboard/world sign always
 * keep the unabridged genuine action name, including the NPC or material. */
export function touchVerb(label: string) {
  if (/^与.+交谈$/.test(label)) return "交谈";
  if (/^采集.+/.test(label)) return "采集";
  if (/^敲.+/.test(label)) return "敲钟";
  return (
    (
      {
        扬帆出港: "出港",
        靠岸下船: "靠岸",
        查看泊位印锁: "查印锁",
        进入小怪试手: "试手",
        查看练习旗: "看旗",
        返回主路: "返回",
        进入首领试场: "进试场",
        查看门上的钥槽: "看钥槽",
        重访试场: "重访",
        离开试场: "离开",
        观察上升气流: "看气流",
        查看纸匣: "看纸匣",
        校正风灯: "校正",
        借风起飞: "起飞",
        收伞落岸: "落岸",
        歇脚补茶: "歇脚",
        拾取钥印: "拾钥印",
        开启纸匣: "开纸匣",
        点亮灯塔: "点灯",
        查看灯座: "看灯座",
        拾看漂流瓶: "看漂流瓶",
        写张明信片: "写明信片",
      } as Record<string, string>
    )[label] ?? (/^查看.+/.test(label) ? "查看" : label)
  );
}
