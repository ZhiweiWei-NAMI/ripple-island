/** These faces are deliberately disjoint from voyageSurface (Chart, Pack,
 * Postcard and Pause). Opening a native file dialog is not showing a page. */
export type TactilePage='guide'|'diary'|'quests'|'settings'|null;
export function tactilePage(panel:string,page:string):TactilePage{
 return panel==='guide'||panel==='diary'?panel:panel==='pause'&&(page==='quests'||page==='settings')?page:null;
}
export function tactilePageEdge(before:TactilePage,after:TactilePage){
 return before===after?null:after?{kind:'ui_open' as const,face:after}:before?{kind:'ui_close' as const,face:before}:null;
}
export function hatPreviewEdge(index:number,owned:readonly number[],preview:number|null,worn:number){
 return owned.includes(index)&&index!==(preview??worn);
}

/** Pressing the current heading still resets the comparison to worn; only a
 * different category has a page-turn sound. Keep the behaviour and cue apart. */
export function chooseTactileTab<T>(current:T,next:T,setTab:(tab:T)=>void,reset:()=>void,onTurn?:()=>void){
 setTab(next);reset();
 if(current!==next)onTurn?.();
}
