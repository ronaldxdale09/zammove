"use client";

/**
 * The commuter shell: one map, one panel, and a persistent nav.
 *
 * Everything a commuter does happens against the same map, so it is mounted
 * here and never torn down as they move between screens.
 *
 * On a desktop it reads as three raised cards on warm cream under a header:
 * the screen on the left, the map in the middle, and — when a screen has
 * something to say about what is selected — a detail column on the right.
 *
 * On a phone it is a header, a screen and a tab bar. Most screens fill the
 * space between them; the map screens leave the map showing and sit in a
 * sheet over its lower half.
 */
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { hasOnboarded } from "@/lib/onboarding";
import { MapSceneProvider, useMapScene } from "@/components/shell/scene";
import { SheetPanel, detentCss } from "@/components/shell/sheet-panel";
import { SharedMap } from "@/components/shell/shared-map";
import { BottomNav, MobileHeader, TopNav } from "@/components/shell/nav";
import { DetailSlot, DetailSlotProvider } from "@/components/shell/detail-slot";
import { VehicleSheet } from "@/components/commuter/vehicle-sheet";
import { StopSheet } from "@/components/commuter/stop-sheet";
import type { LiveVehicle } from "@/components/map/vehicle-markers";
import type { StopPin } from "@/components/map/stop-markers";

export default function CommuterLayout({ children }: LayoutProps<"/">) {
  return (
    <MapSceneProvider>
      <DetailSlotProvider>
        <Shell>{children}</Shell>
      </DetailSlotProvider>
    </MapSceneProvider>
  );
}

/** Screens whose point is the map: they open as a sheet over it on a phone. */
function isMapScreen(pathname: string): boolean {
  return pathname.startsWith("/map") || pathname.startsWith("/routes/");
}

function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  // First visit on this device: show the welcome before the app.
  useEffect(() => {
    if (hasOnboarded()) return;
    const here = window.location.pathname + window.location.search;
    router.replace(here === "/" ? "/welcome" : `/welcome?next=${encodeURIComponent(here)}`);
  }, [router]);
  const { sheetHeight, setSheetHeight, setHeader } = useMapScene();
  const [vehicle, setVehicle] = useState<LiveVehicle | null>(null);
  const [stop, setStop] = useState<StopPin | null>(null);

  // Each screen starts at its own height; a header override never outlives
  // the screen that set it.
  useEffect(() => {
    setSheetHeight(isMapScreen(pathname) ? "half" : "page");
    setHeader(null);
  }, [pathname, setSheetHeight, setHeader]);

  return (
    <div
      className="flex h-dvh w-full flex-col overflow-hidden"
      // Published on the shell so anything floating over the map can sit above
      // the sheet's top edge rather than underneath it.
      style={{ "--sheet-h": detentCss(sheetHeight) } as React.CSSProperties}
    >
      <TopNav />
      <MobileHeader />

      <div className="flex min-h-0 w-full flex-1 md:gap-4 md:p-4">
        <SheetPanel height={sheetHeight} onHeightChange={setSheetHeight}>
          {children}
        </SheetPanel>

        <main className="border-border relative min-w-0 flex-1 md:overflow-hidden md:rounded-[1.25rem] md:border md:shadow-(--shadow-card)">
          <SharedMap onSelectVehicle={setVehicle} onSelectStop={setStop} />
        </main>

        <DetailSlot />
      </div>

      <BottomNav />

      <VehicleSheet vehicle={vehicle} onClose={() => setVehicle(null)} />
      <StopSheet stop={stop} onClose={() => setStop(null)} />
    </div>
  );
}
