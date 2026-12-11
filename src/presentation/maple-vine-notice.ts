import {groundHeight,RED_VINE_GATE as gate,redVineOpen} from "../islands/world.ts";

export const MAPLE_VINE_NOTICE = {
  id: "maple-vine-notice",
  title: "枯纸藤挡住小储室",
  copy: "需以余烬火光引燃灯盆烧开纸藤。",
} as const;
export function mapleVineNotice(s: {
  journey?: { region: string; island?: string; travel?: string; skills?: readonly string[]; flags?: readonly string[] } | null;
  hero: { x: number; z: number };
}) {
  const j=s.journey;
  if(j?.region!=="land" || j.island!=="red-maple" || j.travel!=="foot" || !j.skills || j.skills.includes("ember") || redVineOpen(j.flags))return null;
  const x=s.hero.x-gate.center.x,z=s.hero.z-gate.center.z;
  const along=x*gate.forward.x+z*gate.forward.z, side=x*gate.side.x+z*gate.side.z;
  if(along< -1.92 || along>0 || Math.abs(side)>gate.halfWidth+.42)return null;
  const y=groundHeight("red-maple",gate.center);
  return {id:MAPLE_VINE_NOTICE.id,x:gate.center.x,y:y+1.12,z:gate.center.z,
    bottom:y,halfWidth:gate.halfWidth+.20,side:gate.side};
}
