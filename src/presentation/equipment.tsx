import type { ItemSlot } from "../game/campaign-types";
import type { ReactNode } from "react";
import svgA027 from "../content/shared/items/bell-toneblade/icon.svg?raw";
import svgA032 from "../content/shared/items/nacre-shoulders/icon.svg?raw";
import svgA036 from "../content/shared/items/paper-fourleaf/icon.svg?raw";
import svgA039 from "../content/shared/items/warm-maple-clasp/icon.svg?raw";
import pendant from "../content/shared/item-symbols/weatherleaf-pendant.svg?raw";
// Four previously approved gear sheets plus the exact same earned pendant
// rendered on the trade receipt. No unapproved draft or second pendant disguise.
const iconURL = (svg: string) =>
  "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
const approvedIcon: Partial<Record<ItemSlot, Partial<Record<number, {key:string;url:string}>>>> = {
  weapon: { 3: {key:"bell-toneblade",url:iconURL(svgA027)} },
  armor: { 2: {key:"nacre-shoulders",url:iconURL(svgA032)} },
  charm: { 0: {key:"paper-fourleaf",url:iconURL(svgA036)}, 3: {key:"warm-maple-clasp",url:iconURL(svgA039)},
    5: {key:"weatherleaf-pendant",url:iconURL(pendant)} },
};
interface Art {
  color: string;
  edge: string;
  shape: ReactNode;
}
// Each inventory item has its own cut-paper silhouette; these are sheet icons, never extra world actors.
const weapon: ReactNode[] = [
  <>
    <path d="m7 24 6-8 2 1-6 9z" fill="#936f4d" />
    <path d="m12 17 1-5 9-8 3 1-1 4-9 9z" />
    <path d="m15 14 7-7" />
  </>,
  <>
    <path d="m5 24 7-8 2 2-7 8z" fill="#795e49" />
    <path d="m11 16 4-8 3 1 7-6-1 7-9 9z" />
    <path d="m14 13 3-2 2 1 3-4" />
  </>,
  <>
    <path d="m7 24 5-8 3 1-5 9z" fill="#887449" />
    <path d="M12 16c2-7 6-11 13-13l-2 6-8 10z" />
    <path d="m15 13 7-6M9 15l7 5" />
  </>,
  <>
    <path d="m7 25 5-8 3 1-6 8z" fill="#7b644c" />
    <path d="m12 16 1-7 4-1 5-6 2 3-3 8-6 6z" />
    <path d="m14 14 3-1 3-7M11 17l5 2" />
    <circle cx="12" cy="19" r="1.5" fill="#d8b776" />
  </>,
  <>
    <path d="m6 23 7-7 2 2-7 8z" fill="#855b42" />
    <path d="m12 16 1-7 3 2 2-8 2 3 5-4-1 7-3 5-6 5z" />
    <path d="m15 15 5-6" />
  </>,
  <>
    <path d="m6 24 6-8 3 1-6 10z" fill="#795e46" />
    <path d="M12 16C15 6 20 3 26 3c-2 3-5 7-7 12l-5 4z" />
    <path d="m14 14 8-8m-13 9 8 5" />
    <path d="m7 23-3-1 2 4" fill="#c24d37" />
  </>,
];
const coat: ReactNode[] = [
  <>
    <path d="m5 23 5-13 4-4 4 4 6 13-6 1-5-1-5 2z" />
    <path d="m8 19 11-6m-8 9 9-6m-6-6v9" />
  </>,
  <>
    <path d="m3 22 5-10 2-5 7-1 3 5 5 13-6-2-5 3-5-3z" />
    <path d="M9 11q5 4 10-1m-9 10 2-2 2 2 2-3" stroke="#dfdcb0" />
  </>,
  <>
    <path d="m4 23 5-13 5-4 5 4 5 13-9 2z" />
    <path d="M4 13q3-8 9-6l-1 7zM17 7q6 0 8 7l-8-1z" fill="#e2d8bf" />
    <path d="m7 13 2-4m12 4-2-4" />
  </>,
  <>
    <path d="m3 21 3-9 5-4 2-3 7 4 1 4 4 9-9 3-5-2z" />
    <path d="m8 14 6 3 7-4m-13 5 6 3 7-4m-7-7v10" />
  </>,
  <>
    <path d="m3 23 7-15 5-2 6 5 4 13-11-1-6 2z" />
    <path d="m7 18 11-6m-9 9 12-7" stroke="#f2cf9b" />
    <circle cx="16" cy="10" r="1.5" fill="#f8d189" />
  </>,
  <>
    <path d="m3 22 4-8 1-4 5-5 5 3 3 6 5 9-5-1-3 3-4-2-5 3z" />
    <path d="m7 18 5-7m3 10 4-10m-4 4 4 1" stroke="#f3e4a9" />
    <path d="m20 21 1 4 2-1" />
  </>,
];
const charm: ReactNode[] = [
  <>
    <path d="M14 11C8 3 4 9 8 13c-6 0-5 7 1 7l5-4 5 2c6 0 6-7 0-7 3-4-2-8-5 0z" />
    <path d="m14 14-1 10" />
  </>,
  <>
    <path d="M5 18q2-12 9-12t9 12l-7 3-3 2z" />
    <path d="m8 17 5-9m2 9 1-8" />
    <circle cx="14" cy="23" r="2" />
  </>,
  <>
    <path d="m8 5 3 6 4-2-2-6 3-1 3 8-2 4-2 1 3 9-3 1-3-9-4-1-4-7z" />
  </>,
  <>
    <path d="m6 12 3 1 2-8 3 4 3-7 1 8 6-2-3 7 4 1-7 4-5-1-3 6-2-1 4-7-5-4z" />
  </>,
  <>
    <path d="m3 12 12-9 10 10-11 9z" />
    <path d="m15 4-1 17m-9-9 18 1m-9 8 2 4 3-1" />
  </>,
  <>
    <path d="m8 8 3-1 2-4 2 5 5 2-4 4 1 7-5-4-5 2 2-6-4-3z" />
    <path d="m12 14 1 11m2-2 7-4m-7 1 4 1" stroke="#766845" />
  </>,
];
const hat: ReactNode[] = [
  <>
    <path d="M4 19q1-8 6-9l1-3 5 2 4 3 4 8-10 2z" />
    <circle cx="10" cy="14" r="1" fill="#354f45" />
    <circle cx="18" cy="14" r="1" fill="#354f45" />
    <path d="m13 16 2 1 2-1" />
  </>,
  <>
    <path d="M3 18q1-8 7-11t13 4l-1 7-11 4z" />
    <path d="m8 18 3-8m2 8 2-9m1 9 3-7m-15 8 19-1" />
  </>,
  <>
    <path d="m4 21 3-6 1-5 4-3V5h4v2l4 3 1 6 3 5z" />
    <path d="m8 16 6-1 6 2m-7 5 3 1" />
  </>,
  <>
    <path d="m6 10 14-2 1 9-4 4-7-1-4-5z" />
    <path d="M21 10q6-1 3 5l-4 1" />
    <path d="m4 22 18-1M9 10q5 2 10-1m-3 5-3 3-2-2" />
  </>,
];
const colors = [
  ["#c5a57c", "#70a7a7", "#c6c9b9", "#aa9bb9", "#c87d5e", "#cbb876"],
  ["#c1ad76", "#7e9a71", "#96b2aa", "#948ba0", "#ae715e", "#c5b67b"],
  ["#9cb879", "#bebda3", "#ac94bd", "#d08a67", "#d4bd7a", "#94b18b"],
  ["#97aa77", "#c6c3a5", "#aa9dbb", "#bc8466"],
];
export function EquipmentIcon({
  slot,
  index,
}: {
  slot: ItemSlot;
  index: number;
}) {
  const approved = approvedIcon[slot]?.[index];
  if (approved)
    return (
      <svg className="pf-item-art" data-item-art={approved.key} aria-hidden="true" focusable="false" viewBox="0 0 128 128">
        <image href={approved.url} width="128" height="128" />
      </svg>
    );
  const s = ({ weapon, armor: coat, charm, hat } as const)[slot],
    i = ({ weapon: 0, armor: 1, charm: 2, hat: 3 } as const)[slot];
  const a: Art = {
    color: colors[i][index] || "#c4ac7a",
    edge: "#4c5b47",
    shape: s[index],
  };
  return (
    <svg
      className="pf-item-art"
      data-item-art={"ink-" + slot + "-" + index}
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 28 28"
      fill={a.color}
      stroke={a.edge}
      strokeWidth="1.35"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {a.shape}
    </svg>
  );
}
