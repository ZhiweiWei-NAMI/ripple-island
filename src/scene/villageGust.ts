// A single gust travels down this village. The larger rotor has appreciably more
// inertia; the exposed little rotor meets the front first. All times are seconds
// on the expedition clock (freeze with the diary, not with the display frame rate).
export const gustPeriod=5.6;
const w=2*Math.PI/gustPeriod;
export type VillageLamp={at:[number,number,number];size:number;station:number};

// Integral of the shaft speed, not elapsed * a changing speed. No wrap or reversal
// at a gust boundary, including when the renderer drops displayed frames.
export function millAngle(t:number,small:boolean,quiet=false){
 const lag=small?.10:.92,p=w*t-lag,mean=small?1.13:.82,first=small?.56:.38,second=small?.11:.068;
 const wave=first*(Math.cos(lag)-Math.cos(p))/w+
   second*(Math.cos(2*lag+.62)-Math.cos(2*p-.62))/(2*w);
 return (small?.91:.24)+t*mean*(quiet?.66:1)+wave*(quiet?.50:1);
}
// The local paper loop hangs beneath its bearing. One broad swing and a slight
// return after the crest, not independent random tremors at each lamp.
export function lampRoll(t:number,station:number){
 const p=w*t-(station===0?1.48:.44+(station-1)*.24);
 return .025+.169*Math.sin(p)+.032*Math.sin(2*p-.76);
}
export function lampPitch(t:number,station:number){
 const p=w*t-(station===0?1.48:.44+(station-1)*.24);
 return -.012+.037*Math.sin(p-.39);
}
