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
import { Sparkles } from "lucide-react";
import { useMapScene } from "./scene";
import { cn } from "@/lib/utils";

export function AssistantButton() {
  const pathname = usePathname();
  const { sheetHeight } = useMapScene();

  // Nothing to offer while you are already there, and nothing to float over
  // when the sheet has taken the whole screen.
  if (pathname.startsWith("/assistant")) return null;
  const hiddenOnPhone = sheetHeight === "full";

  return (
    <Link
      href="/assistant"
      aria-label="Ask ZamMove"
      className={cn(
        "group bg-primary text-primary-foreground absolute z-20 flex items-center gap-2 rounded-full font-semibold",
        "shadow-[0_2px_6px_-1px_rgb(7_42_51/0.25),0_10px_24px_-8px_rgb(7_42_51/0.45)]",
        "focus-visible:ring-primary focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none",
        "transition-transform active:scale-95",
        // Phone: riding on the sheet's top edge, so it stays over the map
        // however far the sheet is pulled up.
        "right-4 bottom-[calc(var(--sheet-h)+var(--nav-total)+0.75rem)] py-3 pr-4 pl-3.5 text-sm",
        "transition-[bottom] duration-300 ease-out",
        hiddenOnPhone && "pointer-events-none opacity-0 md:pointer-events-auto md:opacity-100",
        // Desktop: the sheet is a rail, so the map's own bottom-left is free.
        "md:right-auto md:bottom-6 md:left-6 md:transition-none",
      )}
    >
      <Sparkles className="size-[1.15rem] shrink-0" strokeWidth={2.2} />
      Ask
    </Link>
  );
}
