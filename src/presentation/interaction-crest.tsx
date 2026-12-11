/** Source of truth is the currently accepted *context ID*, not the wording
 * of a label, the nearest decoration, or the selected quest. */
export type InteractionGlyph="hand"|"talk"|"gather"|"bell"|"chest"|"sail";
export function interactionGlyph(id:string|undefined|null):InteractionGlyph {
 switch(id){
  case "trade":return "talk";
  case "resource":return "gather";
  case "puzzle-1":case "puzzle-2":case "puzzle-3":return "bell";
  case "chest":return "chest";
  case "dock":return "sail";
  default:return id?.startsWith("moss-dew-") ? "gather" : id?.startsWith("dock-in:") ? "sail" : "hand";
 }
}
/** Hand-cut silhouettes for the five actual context classes. The simultaneous
 * world prompt reuses the same SVG, so venue and button always correspond. */
export function InteractionCrest({glyph}:{glyph:InteractionGlyph}){
 const crease="#446a61";
 return <svg className="pf-touch-crest" data-context-glyph={glyph} aria-hidden="true" viewBox="0 0 40 40" fill="none">
  {glyph==="talk"&&<>
   <path d="M7 9h25q3 0 3 3v15q0 3-3 3H19l-8 6 1-6H7q-3 0-3-3V12q0-3 3-3Z" fill="currentColor"/>
   <path d="M7 26v-9m5 11h19" stroke={crease} opacity=".55"/>
   <circle cx="12" cy="19" r="2" fill={crease}/><circle cx="19.5" cy="19" r="2" fill={crease}/><circle cx="27" cy="19" r="2" fill={crease}/>
  </>}
  {glyph==="gather"&&<>
   <path d="M33 4C17 3 5 11 7 24l4 4c11 1 20-6 22-24ZM17 34l-7-10-2 1 6 11zm-5-3C7 22 3 23 2 24q3 9 10 7Z" fill="currentColor"/>
   <path d="M10 27 26 11m-9 10-1-6m4 3 6-1" stroke={crease} strokeWidth="1.75" strokeLinecap="round"/>
   <path d="m32 25 3-2m-.7 9 4 .5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
  </>}
  {glyph==="bell"&&<>
   <path d="M18 8V4h4v4c6 1 9 5 9 11v3l4 6v3H5v-3l4-6v-3c0-6 4-11 9-11Zm-2 25h8c0 2-2 4-4 4s-4-2-4-4Z" fill="currentColor"/>
   <path d="M9 27h22M15 15q1-3 4-4" stroke={crease} strokeWidth="1.6" strokeLinecap="round"/>
   <path d="m4 16-2-3m34 3 2-3" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round"/>
  </>}
  {glyph==="chest"&&<>
   <path d="M6 11h28l2 6V32H4V17l2-6z" fill="currentColor"/>
   <path d="M4 19h32m-25-7v18m18-18v18M7 28h26" stroke={crease} strokeWidth="1.6"/>
   <path d="M17 18h6v7h-6z" fill={crease}/><path d="M20 20v2.5" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round"/>
  </>}
  {glyph==="sail"&&<>
   <path d="M6 26h31l-6 9H13l-7-9Zm13-3h15L21 7l-2 16Zm-3-12-8 12h8V11Z" fill="currentColor"/>
   <path d="M17.5 25V5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
   <path d="M12 29h19" stroke={crease} strokeWidth="1.5" strokeLinecap="round"/>
   <path d="M4 38q3-4 7-2 5 4 9 1m4 0 5-1 4 1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
  </>}
  {glyph==="hand"&&<>
   <path d="M7.7 23.5c-1.6-2.2.7-4 2.3-2.6l3.2 2.5-2.1-10c-.5-2.3 2.4-3.1 3.2-.9l2.2 7.4-.7-11c-.1-2.4 3-2.8 3.4-.3l1.6 10.1.7-9.4c.2-2.4 3.4-2.1 3.3.2l-.1 10.2 1.7-6.4c.5-2.1 3.3-1.5 3 .7l-1.7 11.4c-.6 3.7-3.3 6.6-5.7 7.7l-7.6-.8z" fill="currentColor"/>
   <path d="m29 6 2-3m1.3 6.2 3.7-1.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
  </>}
 </svg>;
}
