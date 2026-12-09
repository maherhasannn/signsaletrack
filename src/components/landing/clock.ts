/** Shared loop clock so the 3D phone screen and the SVG card stay in sync. */
export const LOOP_MS = 9000;

export type Phase = "sheet" | "signs" | "gps" | "approved";

/** Phase boundaries in seconds within the loop. */
export const PHASES: { phase: Phase; start: number; end: number }[] = [
  { phase: "sheet", start: 0, end: 2.6 },
  { phase: "signs", start: 2.6, end: 4.6 },
  { phase: "gps", start: 4.6, end: 6.4 },
  { phase: "approved", start: 6.4, end: 9 },
];

export function loopTime(now = Date.now()) {
  return (now % LOOP_MS) / 1000;
}

export function phaseAt(t: number) {
  return PHASES.find((p) => t >= p.start && t < p.end) ?? PHASES[PHASES.length - 1];
}
