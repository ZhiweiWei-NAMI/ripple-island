import {Paper,beam,box,type Vec}from'./paperGeometry';
/** Visual level only. The tide gate/wade still switch at their original
 * 118/220 physics thresholds. Ease the surface at both crossings, including
 * wrap; original valve drain damps both the basin and its actual float. */
export function moonTideVisualBlend(tick:number){
 const phase=((tick%220)+220)%220+.5;
 const fall=phase>198?phase-220:phase;
 const t=fall<22?(fall+22)/44:(phase-96)/44;
 const x=Math.max(0,Math.min(1,t)),ease=x*x*(3-2*x);
 return fall<22?1-ease:ease;
}
export const moonTideWetFraction=(tick:number,drain:number)=>moonTideVisualBlend(tick)*(1-drain);
export const moonTideFloatY=(wet:number)=>.156+.384*wet;
export const moonTideWaterLift=(wet:number)=>.075*wet;
/** Tide staff fixed to the valve's pool, not to the player/HUD. Each group consumes one draw. */
export function tideGauge(){const stave=new Paper(),float=new Paper(),x=.72,z=.63;
 for(const [y,h,c]of [[0,.075,'#7a7665'],[.075,.64,'#786e58'],[.715,.075,'#96896a']]as const)box(stave,x,y,z,y===0?.16:.082,h,y===0?.13:.083,c,c);
 for(const [y,l,c]of [[.174,.21,'#e4cc9a'],[.346,.125,'#b7b599'],[.548,.21,'#e5d4aa']]as const){box(stave,x,y,z+.047,l,.033,.021,c,c);}
 // A two-tone *float*, not a label or a HUD glow. Its dark lower face remains distinct on bright sand.
 const face:Vec[]=[[-.198,.039,.072],[-.148,.103,.072],[.123,.103,.072],[.204,.052,.072],[.112,-.031,.072],[-.13,-.022,.072]];
 const back=face.map(([a,b,c]):Vec=>[a,b,c-.115]);for(let i=0;i<face.length;i++){const j=(i+1)%6;float.quad(back[i],back[j],face[j],face[i],i<3?'#dae1c6':'#375962');}
 float.tri(face[0],face[1],face[2],'#d5dfbd');float.tri(face[0],face[2],face[3],'#c4d6b4');float.tri(face[0],face[3],face[4],'#52777b');float.tri(face[0],face[4],face[5],'#4c6b6e');beam(float,[-.128,.111,.01],[.13,.111,.01],.014,.014,'#e5dab1','#b6b293',4);
 return{stave:stave.geom(),float:float.geom(),x,z};}
