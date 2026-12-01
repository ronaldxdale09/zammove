/**
 * The assistant's mark: a speech bubble with a jeepney route inside it — a
 * conversation about getting somewhere. A gold "jeep" runs the route from stop
 * to stop on a loop; it speeds up while the assistant is working and the
 * bubble gives a small hop on hover. Still under prefers-reduced-motion.
 */
import { cn } from "@/lib/utils";

const ROUTE = "M9.5 19.5c2.6 0 3.4-7 7-7s4 5 6.5 5";

export function AskMark({
  size = 24,
  busy = false,
  accent = "var(--gold)",
  className,
}: {
  size?: number;
  /** Run faster — the assistant is thinking. */
  busy?: boolean;
  /** Colour of the moving jeep and the destination stop. */
  accent?: string;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden
      className={cn("ask-mark", busy && "ask-mark--busy", className)}
      style={{ "--ask-accent": accent } as React.CSSProperties}
    >
      <g className="ask-mark__bubble">
        <path
          d="M7 4.5h18a4.5 4.5 0 0 1 4.5 4.5v11a4.5 4.5 0 0 1-4.5 4.5H14l-5.5 4.6c-.6.5-1.5.1-1.5-.7v-3.9A4.5 4.5 0 0 1 2.5 20V9A4.5 4.5 0 0 1 7 4.5Z"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        {/* the route, faint */}
        <path d={ROUTE} stroke="currentColor" strokeOpacity="0.35" strokeWidth="2" strokeLinecap="round" />
        {/* the jeep running it */}
        <path
          className="ask-mark__run"
          d={ROUTE}
          pathLength={100}
          stroke="var(--ask-accent)"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <circle cx="9.5" cy="19.5" r="2.1" fill="currentColor" />
        <circle className="ask-mark__stop" cx="23" cy="17.5" r="2.1" fill="var(--ask-accent)" />
      </g>
    </svg>
  );
}
