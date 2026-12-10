/** Read-only actual rendered copper ranges; no second projection, guessed site or alternate HUD clock. */
export interface ChimeBodyBox {minX:number;minY:number;minZ:number;maxX:number;maxY:number;maxZ:number;}
const live=new WeakMap<object,readonly ChimeBodyBox[]>();
export const placeChimeSight=(state:object,boxes:readonly ChimeBodyBox[])=>live.set(state,boxes);
export const leaveChimeSight=(state:object,boxes:readonly ChimeBodyBox[])=>{if(live.get(state)===boxes)live.delete(state);};
export const readChimeSight=(s:{journey?:{region:string;island?:string};context?:{id:string}|null}) =>s.journey?.island==='purple-bell'&&s.journey.region==='land'&&/^puzzle-[123]$/.test(s.context?.id??'')?live.get(s):undefined;
