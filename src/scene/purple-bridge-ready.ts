import type {GameState} from '../game/contract.ts';
import type {IslandId} from '../islands/contract.ts';
import {PURPLE_SHORTCUT,routeDistance} from '../islands/world.ts';

/** A restored playable camera above the opened paper deck must not draw a
 * sea-only frame because the old coast list has not committed yet. This is
 * only an arrival/restore hint; live wall activation uses the real flag. */
export function restoredPurpleCoast(s:GameState,view:readonly IslandId[]):IslandId[]|null{
 const j=s.journey;
 if(j?.island!=='purple-bell'||j.region!=='land'||j.travel!=='foot'||
    !j.flags.includes('purple-wall-open')||view.includes('purple-bell')||
    routeDistance(s.hero,PURPLE_SHORTCUT)>PURPLE_SHORTCUT.r+1.5)return null;
 return [...view,'purple-bell'];
}
