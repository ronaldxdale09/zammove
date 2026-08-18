"use client";

/**
 * The commuter shell: one map, one panel, and a persistent nav.
 *
 * Everything a commuter does happens against the same map, so it is mounted
 * here and never torn down as they move between screens.
 */
import { useState } from "react";
import { MapSceneProvider, useMapScene } from "@/components/shell/scene";
import { SheetPanel } from "@/components/shell/sheet-panel";
import { SharedMap } from "@/components/shell/shared-map";
import { BottomNav, NavRail } from "@/components/shell/nav";
import { VehicleSheet } from "@/components/commuter/vehicle-sheet";
import { StopSheet } from "@/components/commuter/stop-sheet";
import type { LiveVehicle } from "@/components/map/vehicle-markers";
import type { StopPin } from "@/components/map/stop-markers";

export default function CommuterLayout({ children }: LayoutProps<"/">) {
  return (
    <MapSceneProvider>
      <Shell>{children}</Shell>
    </MapSceneProvider>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const { sheetHeight, setSheetHeight } = useMapScene();
  const [vehicle, setVehicle] = useState<LiveVehicle | null>(null);
  const [stop, setStop] = useState<StopPin | null>(null);

  return (
    <div
      className="flex h-dvh w-full overflow-hidden"
      style={{ ["--nav-h" as string]: "4.25rem" }}
    >
      <NavRail />

      <SheetPanel height={sheetHeight} onHeightChange={setSheetHeight}>
        {children}
      </SheetPanel>

      <main className="relative min-w-0 flex-1">
        <SharedMap onSelectVehicle={setVehicle} onSelectStop={setStop} />
      </main>

      <BottomNav />

      <VehicleSheet vehicle={vehicle} onClose={() => setVehicle(null)} />
      <StopSheet stop={stop} onClose={() => setStop(null)} />
    </div>
  );
}
