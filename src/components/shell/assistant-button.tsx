"use client";

/**
 * The way into the assistant.
 *
 * It sits above the map rather than in the tab bar. Four tabs are places in the
 * app; asking a question is an action, and giving it a fifth tab both crowded
 * the bar and understated it. Floating, it stays reachable from wherever the
 * commuter happens to be — which is the point of being able to just ask.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChatIcon as MessageCircleQuestionMark } from "@/components/icons/animated-icons";
import { useMapScene } from "./scene";
import { cn } from "@/lib/utils";

export function AssistantButton() {
  const pathname = usePathname();
  const { setSheetHeight } = useMapScene();

  // Nothing to offer while you are already there.
  if (pathname.startsWith("/assistant")) return null;

  return (
    <Link
      href="/assistant"
      aria-label="Ask ZamMove"
      onClick={() => setSheetHeight("full")}
      className={cn(
        "group bg-primary text-primary-foreground pointer-events-auto fixed z-[35] flex items-center gap-2 rounded-full font-semibold md:hidden",
        "shadow-[0_2px_6px_-1px_rgb(92_15_35/0.25),0_10px_24px_-8px_rgb(92_15_35/0.45)]",
        "focus-visible:ring-primary focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none",
        "transition-transform active:scale-95",
        // Phone: sit on the sheet's top edge, but never leave the screen —
        // a full-height sheet used to push this above the viewport (and
        // behind the sheet's stacking context, so it vanished).
        "right-4 py-3 pr-4 pl-3.5 text-sm",
        "bottom-[min(calc(100dvh_-_env(safe-area-inset-top,0px)_-_4.5rem),calc(var(--sheet-h)_+_var(--nav-total)_+_0.75rem))]",
        "transition-[bottom] duration-300 ease-out",
      )}
    >
      <MessageCircleQuestionMark className="size-[1.15rem] shrink-0" strokeWidth={2.2} />
      Ask
    </Link>
  );
}
