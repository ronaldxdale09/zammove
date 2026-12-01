import { cn } from "@/lib/utils";

/** The event ZamMove was built for. */
export function EventLabel({ className }: { className?: string }) {
  return (
    <p
      className={cn(
        "event-shimmer border-gold/40 bg-card/85 relative inline-flex overflow-hidden items-center gap-2 rounded-full border px-3.5 py-1.5 text-[0.6875rem] leading-none font-extrabold tracking-[0.16em] uppercase shadow-[0_1px_2px_rgb(92_15_35/0.08)] backdrop-blur-sm",
        className,
      )}
    >
      <span className="text-primary">Buildathon</span>
      <span className="bg-gold size-1 rounded-full" aria-hidden />
      <span className="text-foreground/80">DevFest 2026</span>
    </p>
  );
}
