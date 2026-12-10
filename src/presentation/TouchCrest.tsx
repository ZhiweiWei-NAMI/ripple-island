import type { Face } from "./controls";
import { EquipmentIcon } from "./equipment";
import { Icon } from "./icons";

/** Original folded-paper silhouettes for the thumb deck. These never dispatch input.
 * A learned glide or a selected weapon uses its actual current-state artwork. */
export function TouchCrest({face:f}:{face:Face}) {
  if (f.icon==="glide") return <Icon name="glide"/>;
  if (f.id==="attack" && (f.weapon??0)!==0) return <EquipmentIcon slot="weapon" index={f.weapon!}/>;
  return <svg className="pf-touch-crest" aria-hidden="true" viewBox="0 0 40 40" fill="none">
    {f.id==="attack" && <>
      <path d="M8 25C17 19 27 10 34 4c-1 9-9 18-22 24L8 25Z" fill="currentColor"/>
      <path d="m10 23 6 7-2 2-3-3-6 6-2-3 6-5-2-2z" fill="currentColor"/>
      <path d="M18 31c8-2 14-6 18-12-2 6-8 13-18 14zm4 6c5-2 9-4 12-7-2 4-6 7-12 8z" fill="currentColor" opacity=".8"/>
      <path d="m15 25 14-14" stroke="#34645e" strokeWidth="1" opacity=".65"/>
    </>}
    {f.id==="dodge" && <>
      <path d="m16 7 15-2 2 6-4 1 1 10 5 3-1 3-17 4-6-1c-.7-3 2-6 6-8l3-5-3-6z" fill="currentColor"/>
      <path d="m18 12 11-2m-9 10 5-2m-11 9 8 1 11-3" stroke="#47726b" strokeWidth="1.4" strokeLinecap="round"/>
      <path d="m3 24 9-3m-10 8 9-2m-5 7 7-2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
    </>}
    {f.id==="guard" && <>
      <path d="M19.8 34C14.3 32 4 25.8 4 15.6c0-4.3 3-7.7 6.7-7 2-3.5 6.4-4 9.3-1.8 3.1-2.2 7.6-1.4 9.2 1.8 4.1-.8 6.9 2.8 6.8 7C36 25.7 25.4 32.5 19.8 34Z" fill="currentColor"/>
      <path d="M20 30V10m-2 18-6-16m11 16 6-16" stroke="#416a69" strokeWidth="1.5" strokeLinecap="round"/>
    </>}
    {f.id==="interact" && <>
      <path d="M7.7 23.5c-1.6-2.2.7-4 2.3-2.6l3.2 2.5-2.1-10c-.5-2.3 2.4-3.1 3.2-.9l2.2 7.4-.7-11c-.1-2.4 3-2.8 3.4-.3l1.6 10.1.7-9.4c.2-2.4 3.4-2.1 3.3.2l-.1 10.2 1.7-6.4c.5-2.1 3.3-1.5 3 .7l-1.7 11.4c-.6 3.7-3.3 6.6-5.7 7.7l-7.6-.8z" fill="currentColor"/>
      <path d="m29 6 2-3m1.3 6.2 3.7-1.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
    </>}
  </svg>;
}
