"use client";

/**
 * The detail surface for a tapped jeepney or loading point.
 *
 * On a phone it rises from the bottom, above the nav, the way a map app's
 * detail card should. On a desktop the left rail already holds the screen's
 * content, so a bottom-anchored sheet would sit in the corner covering it —
 * there it floats over the map instead, near what you clicked, leaving the rail
 * and most of the map readable.
 */
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export function DetailPanel({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  /** Rendered inside the panel header; must contain a DialogTitle. */
  title: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogPrimitive.Portal>
        {/* The scrim is for the phone, where the panel covers the screen.
            On a desktop the card is small and the map stays usable behind it. */}
        <DialogPrimitive.Overlay
          className={cn(
            "fixed inset-0 z-50 bg-black/40 md:bg-transparent",
            "data-[state=open]:animate-in data-[state=closed]:animate-out",
            "data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0",
          )}
        />
        <DialogPrimitive.Content
          className={cn(
            "bg-card text-card-foreground border-border fixed z-50 border shadow-[var(--shadow-sheet)] focus:outline-none",
            // Phone: a sheet above the nav bar.
            "inset-x-0 bottom-(--nav-total) max-h-[80dvh] overflow-y-auto rounded-t-2xl",
            "data-[state=open]:animate-in data-[state=closed]:animate-out",
            "data-[state=open]:slide-in-from-bottom data-[state=closed]:slide-out-to-bottom",
            // Desktop: a card floating over the map, clear of the rail.
            "md:inset-x-auto md:top-4 md:right-4 md:bottom-auto md:w-[21rem]",
            "md:max-h-[calc(100dvh-2rem)] md:rounded-2xl md:shadow-[var(--shadow-plate)]",
            "md:data-[state=open]:slide-in-from-right-4 md:data-[state=closed]:slide-out-to-right-4",
          )}
        >
          <div className="flex items-start gap-2 p-4 pb-2">
            <div className="min-w-0 flex-1">{title}</div>
            <DialogPrimitive.Close
              aria-label="Close"
              className="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring -mt-1 -mr-1 grid size-8 shrink-0 place-items-center rounded-lg transition-colors focus-visible:ring-2 focus-visible:outline-none"
            >
              <X className="size-4" />
            </DialogPrimitive.Close>
          </div>
          <div className="px-4 pb-5">{children}</div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

export const DetailTitle = DialogPrimitive.Title;
export const DetailDescription = DialogPrimitive.Description;
