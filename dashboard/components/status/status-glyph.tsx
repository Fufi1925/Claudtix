import type { ServiceState } from "@/lib/public-status";
import styles from "./status.module.css";

/** Every state has its own outline, so it stays readable without colour. */
const SHAPES: Record<ServiceState, [string, string]> = {
  operational: ["M12 2a10 10 0 1 1 0 20a10 10 0 1 1 0-20z", "M7.5 12.4l3 3 6-6.6"],
  degraded: [
    "M10.3 3.4a2 2 0 0 1 3.4 0l8 14.1a2 2 0 0 1-1.7 3H4a2 2 0 0 1-1.7-3z",
    "M12 8.8v4.6M12 16.9v.1",
  ],
  down: ["M7.9 2h8.2L22 7.9v8.2L16.1 22H7.9L2 16.1V7.9z", "M8.7 8.7l6.6 6.6M15.3 8.7l-6.6 6.6"],
  maintenance: [
    "M6 2h12a4 4 0 0 1 4 4v12a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4z",
    "M9.4 8v8M14.6 8v8",
  ],
  unknown: ["M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0-18z", "M8 12h8"],
};

export function StatusGlyph({
  state,
  size = 20,
  draw = false,
}: {
  state: ServiceState;
  size?: number;
  draw?: boolean;
}) {
  const [outline, mark] = SHAPES[state];
  return (
    <svg
      key={state}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={styles.glyph}
      data-state={state}
      data-draw={draw || undefined}
      aria-hidden="true"
    >
      <path d={outline} />
      <path d={mark} pathLength={1} />
    </svg>
  );
}
