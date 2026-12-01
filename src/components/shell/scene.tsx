"use client";

/**
 * The map scene.
 *
 * The commuter shell keeps one MapLibre instance alive for the whole session —
 * remounting a map on every navigation is slow and disorienting. Screens
 * therefore describe what the map should show rather than rendering it, and
 * this context carries that description down to the shared surface.
 */
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import type { LngLat } from "@/lib/geo";

export type ScenePlace = { lat: number; lon: number; name: string };

export type SceneLeg = {
  id: string;
  path: LngLat[];
  color: string;
  walking: boolean;
  routeCode?: string;
};

export type Scene = {
  /** Route codes to emphasise. Empty array means every route, evenly. */
  highlightRoutes: string[];
  /** Push all route alignments back, e.g. behind a chosen itinerary. */
  dimRoutes: boolean;
  legs: SceneLeg[];
  origin: ScenePlace | null;
  destination: ScenePlace | null;
  transfers: ScenePlace[];
  showStops: boolean;
  stopFilter: string[];
  selectedStopId: string | null;
  showVehicles: boolean;
  /** Tap-to-place mode, used when pinning a new loading point. */
  pinMode: boolean;
  pendingPin: { lat: number; lon: number } | null;
};

const EMPTY: Scene = {
  highlightRoutes: [],
  dimRoutes: false,
  legs: [],
  origin: null,
  destination: null,
  transfers: [],
  showStops: true,
  stopFilter: [],
  selectedStopId: null,
  showVehicles: true,
  pinMode: false,
  pendingPin: null,
};

type SceneValue = {
  scene: Scene;
  /** Merge a partial description into the current scene. */
  setScene: (patch: Partial<Scene>) => void;
  /** Return to the default view. */
  resetScene: () => void;
  /** Frame the map on these coordinates once. */
  focus: (coords: LngLat[]) => void;
  focusCoords: LngLat[];
  focusToken: number;
  /** How much of the screen the panel takes. Screens raise it when they have
   *  something worth reading. */
  sheetHeight: SheetHeight;
  setSheetHeight: (height: SheetHeight) => void;
  /** Phone header override — a screen showing a sub-view (a route's details,
   *  say) names it and says what "back" does. Null means the route's default. */
  header: HeaderOverride | null;
  setHeader: (header: HeaderOverride | null) => void;
};

export type HeaderOverride = { title: string; onBack: () => void };

/** `page` is the phone's full-screen mode: the panel fills everything between
 *  the header and the tab bar, and the map waits behind it. */
export type SheetHeight = "closed" | "peek" | "half" | "full" | "page";

const SceneContext = createContext<SceneValue | null>(null);

export function MapSceneProvider({ children }: { children: React.ReactNode }) {
  const [scene, setSceneState] = useState<Scene>(EMPTY);
  const [focusCoords, setFocusCoords] = useState<LngLat[]>([]);
  const [focusToken, setFocusToken] = useState(0);
  const [sheetHeight, setSheetHeight] = useState<SheetHeight>("page");
  const [header, setHeader] = useState<HeaderOverride | null>(null);
  const token = useRef(0);

  const setScene = useCallback((patch: Partial<Scene>) => {
    setSceneState((current) => {
      // Skip the render when a screen re-declares the scene it already set.
      const next = { ...current, ...patch };
      for (const key of Object.keys(patch) as (keyof Scene)[]) {
        if (!shallowEqual(current[key], next[key])) return next;
      }
      return current;
    });
  }, []);

  const resetScene = useCallback(() => setSceneState(EMPTY), []);

  const focus = useCallback((coords: LngLat[]) => {
    if (!coords.length) return;
    token.current += 1;
    setFocusCoords(coords);
    setFocusToken(token.current);
  }, []);

  const value = useMemo(
    () => ({
      scene, setScene, resetScene, focus, focusCoords, focusToken,
      sheetHeight, setSheetHeight, header, setHeader,
    }),
    [scene, setScene, resetScene, focus, focusCoords, focusToken, sheetHeight, header],
  );

  return <SceneContext.Provider value={value}>{children}</SceneContext.Provider>;
}

export function useMapScene(): SceneValue {
  const context = useContext(SceneContext);
  if (!context) throw new Error("useMapScene must be used inside <MapSceneProvider>.");
  return context;
}

function shallowEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, i) => item === b[i]);
  }
  if (a && b && typeof a === "object" && typeof b === "object") {
    const keysA = Object.keys(a as object);
    const keysB = Object.keys(b as object);
    return (
      keysA.length === keysB.length &&
      keysA.every(
        (k) => (a as Record<string, unknown>)[k] === (b as Record<string, unknown>)[k],
      )
    );
  }
  return false;
}
