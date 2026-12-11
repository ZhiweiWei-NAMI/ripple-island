import type {Journey} from '../../game/campaign-types.ts';
import {siteOf} from '../world.ts';

export const PURPLE_SOUND_ISLAND='purple-bell';
export const PURPLE_SOUND_SITE=siteOf(PURPLE_SOUND_ISLAND,'resource')!;
export const purpleCrystalFull=(j:Pick<Journey,'gathered'>|undefined)=>!!j&&!j.gathered.includes(PURPLE_SOUND_ISLAND);

// Bounds come from a mounted world mesh. Only this resource prompt may consume them.
type CrystalBounds={minX:number;minY:number;minZ:number;maxX:number;maxY:number;maxZ:number};
const liveBounds=new WeakMap<object,readonly CrystalBounds[]>();
export function placePurpleCrystalSight(state:object,boxes:readonly CrystalBounds[]){
 liveBounds.set(state,boxes);return ()=>{if(liveBounds.get(state)===boxes)liveBounds.delete(state);};
}
export const readPurpleCrystalSight=(state:object)=>liveBounds.get(state);
