import type { ReactNode } from "react";
const shapes: Record<string, ReactNode> = {
  attack: (
    <>
      <path d="M4 23 19 6l5-2-2 5L8 24M4 17l8 6M3 25l3-4" />
      <path d="m10 15 9-9" />
    </>
  ),
  dodge: (
    <>
      <path d="m7 18 4-8 8 1 4 6-4 5-8 1-4-5zM2 13l5-1m-4 7 4-1" />
      <path d="m16 11 3 5-4 3-3-3" />
    </>
  ),
  guard: (
    <>
      <path d="m14 3 9 5-1 8c-2 4-5 6-8 8-4-2-7-5-9-9L5 7l9-4z" />
      <path d="m9 13 3 3 7-7" />
    </>
  ),
  interact: (
    <>
      <path d="M4 17h4l3 3h6l7-8c-1-1.4-2.8-1.6-4.2.2L17 15h-4l3-2c1.2-1 .5-2.7-.9-2.7h-4.9l-3.5 2.6H4" />
      <path d="m17 2 1 2.6 2.5.9-2.5.8-1 2.5-.8-2.5-2.4-.8 2.4-.9z" />
    </>
  ),
  tea: (
    <>
      <path d="M5 13h15l-1 7-3 2H9l-3-3zM20 14h2c4 0 2 5-2 5M7 23h13M10 9c2-2-1-3 1-5m5 5c2-2-1-3 1-5" />
    </>
  ),
  crystal: (
    <>
      <path d="m5 18 4-10 8-5 7 14-11 8-8-7zM9 8l4 17 4-22m-5 12 12 2" />
    </>
  ),
  compass: (
    <>
      <path d="m14 2 3 9 8 3-8 3-3 9-3-9-8-3 8-3z" />
      <path d="m14 6 1 7-4 1z" />
    </>
  ),
  pause: <path d="M9 6v16m10-16v16" strokeWidth="3" />,
  glide: (
    <>
      <path d="M3 15 14 5l11 10-5-1-3 3-3-3-3 3-3-3-5 1zM14 5v17q-2 3-5 1" />
    </>
  ),
  boat: (
    <>
      <path d="m3 18 24-1-6 6H9zM15 16V3l9 12h-9M12 6l-7 9h7" />
    </>
  ),
  coat: <path d="m8 4 6 3 6-3 5 8-5 2 1 10H7l1-10-5-2z" />,
  bag: (
    <>
      <path d="M6 9h17l-1 15H7zM10 9V7a4 4 0 0 1 8 0v2M7 16h15" />
    </>
  ),
  lock: (
    <>
      <rect x="6" y="12" width="16" height="12" rx="3" />
      <path d="M10 12V8a4 4 0 0 1 8 0v4m-4 4v4" />
    </>
  ),
};
export function Icon({ name }: { name: string }) {
  return (
    <svg
      viewBox="0 0 28 28"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {shapes[name] || shapes.compass}
    </svg>
  );
}
