import type { ItemSlot } from "../game/campaign-types";
import { equipmentArtKey,type EquipmentArt } from "./equipment-art";
import woodenOar from "../content/shared/items/wooden-oar-knife/icon.svg?raw";
import tideFold from "../content/shared/items/tide-foldblade/icon.svg?raw";
import nacreBlade from "../content/shared/items/nacre-lightblade/icon.svg?raw";
import bellBlade from "../content/shared/items/bell-toneblade/icon.svg?raw";
import mapleBlade from "../content/shared/items/maple-emberblade/icon.svg?raw";
import windBlade from "../content/shared/items/wind-flowblade/icon.svg?raw";
import grassCloak from "../content/shared/items/grasswoven-cloak/icon.svg?raw";
import mossCape from "../content/shared/items/moss-pattern-cape/icon.svg?raw";
import nacreShoulder from "../content/shared/items/nacre-shoulders/icon.svg?raw";
import stoneMail from "../content/shared/items/resonant-stone-mail/icon.svg?raw";
import mapleMail from "../content/shared/items/maple-lacquer-armor/icon.svg?raw";
import windFeathers from "../content/shared/items/windchime-feathers/icon.svg?raw";
import fourleaf from "../content/shared/items/paper-fourleaf/icon.svg?raw";
import shellBell from "../content/shared/items/ebb-shell-bell/icon.svg?raw";
import tuningFork from "../content/shared/items/tuning-fork/icon.svg?raw";
import mapleClasp from "../content/shared/items/warm-maple-clasp/icon.svg?raw";
import tailwindKite from "../content/shared/items/little-tailwind-kite/icon.svg?raw";
import pendant from "../content/shared/item-symbols/weatherleaf-pendant.svg?raw";
import mossHat from "../content/shared/items/moss-hopper-hat/icon.svg?raw";
import shellHat from "../content/shared/items/backwards-shell-hat/icon.svg?raw";
import bellHat from "../content/shared/items/offkey-bell-hat/icon.svg?raw";
import mapleHat from "../content/shared/items/maple-teacup-hat/icon.svg?raw";

const originals:Record<EquipmentArt,string>={
  "wooden-oar-knife":woodenOar,
  "tide-foldblade":tideFold,
  "nacre-lightblade":nacreBlade,
  "bell-toneblade":bellBlade,
  "maple-emberblade":mapleBlade,
  "wind-flowblade":windBlade,
  "grasswoven-cloak":grassCloak,
  "moss-pattern-cape":mossCape,
  "nacre-shoulders":nacreShoulder,
  "resonant-stone-mail":stoneMail,
  "maple-lacquer-armor":mapleMail,
  "windchime-feathers":windFeathers,
  "paper-fourleaf":fourleaf,
  "ebb-shell-bell":shellBell,
  "tuning-fork":tuningFork,
  "warm-maple-clasp":mapleClasp,
  "little-tailwind-kite":tailwindKite,
  // The final trade receipt shows this same object and consumes this same SVG.
  "weatherleaf-pendant":pendant,
  "moss-hopper-hat":mossHat,
  "backwards-shell-hat":shellHat,
  "offkey-bell-hat":bellHat,
  "maple-teacup-hat":mapleHat,
};
// Keep image-local filters and gradients scoped to the image. Everything is
// compiled into the portable file. Never derive markup from a save or fetch art.
const urls=Object.fromEntries(Object.entries(originals).map(([key,svg])=>
  [key,"data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg)]));

export function EquipmentIcon({slot,index}:{slot:ItemSlot;index:number}){
  const key=equipmentArtKey(slot,index);
  if(!key)return null;
  return <svg className="pf-item-art" data-item-art={key} aria-hidden="true" focusable="false" viewBox="0 0 128 128">
    <image href={urls[key]} width="128" height="128"/>
  </svg>;
}
