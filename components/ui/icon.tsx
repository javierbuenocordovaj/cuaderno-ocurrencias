import type { CSSProperties } from "react";
const paths = {
  water: "M12 3C9 7 5 11 5 15a7 7 0 0 0 14 0c0-4-4-8-7-12Z M9 16a3 3 0 0 0 3 3",
  chart: "M4 4v16h16 M8 15v-4 M12 15V7 M16 15v-6",
  book: "M4 4h12a3 3 0 0 1 3 3v14H7a3 3 0 0 1-3-3V4Z M4 17h15 M8 8h7 M8 11h5",
  plus: "M12 5v14 M5 12h14", logout: "M9 4H4v16h5 M9 12h12 M17 8l4 4-4 4",
  clock: "M12 8v5l3 2 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  arrow: "M5 12h14 M14 7l5 5-5 5", check: "m5 12 4 4 10-10",
  shield: "M12 3 4 6v6c0 5 8 9 8 9s8-4 8-9V6l-8-3Z m-4 9 3 3 5-5",
  pin: "M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 0 1 14 0Z M14 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z",
  refresh: "M20 10a8 8 0 0 0-14-4L3 9 M3 4v5h5 M4 14a8 8 0 0 0 14 4l3-3 M21 20v-5h-5",
} as const;
export function Icon({ name, size = 20, style }: { name: keyof typeof paths; size?: number; style?: CSSProperties }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={style}>
    <path d={paths[name]} /></svg>;
}
