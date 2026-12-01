"use client";

/**
 * The assistant.
 *
 * A conversation on top of the routing engine, not instead of it. Every route
 * it names came from a tool call against the network, and when it plans a trip
 * the same itinerary is drawn on the map beside the answer — so the words and
 * the map can never disagree.
 */
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import Link from "next/link";
import { AskMark } from "@/components/brand/ask-mark";
import { Square, RotateCcw } from "lucide-react";
import {
  ArrowRightIcon as ArrowRight,
  ChevronRightIcon as ChevronRight,
  ClockIcon,
  FareIcon,
  JeepneyIcon,
  MapIcon,
  PinIcon,
  SwapIcon,
} from "@/components/icons/animated-icons";
import { Textarea } from "@/components/ui/textarea";
import { RouteBadge } from "@/components/commuter/bits";
import type { Plan } from "@/components/commuter/itinerary-card";
import { km as fmtKm, minutes as fmtMinutes } from "@/lib/format";
import { formatPeso } from "@/lib/fare";
import { useMapScene, type ScenePlace } from "@/components/shell/scene";
import type { LngLat } from "@/lib/geo";
import { cn } from "@/lib/utils";

const transport = new DefaultChatTransport({ api: "/api/agent/chat" });

const SUGGESTIONS = [
  { label: "KCC Mall → Pasonanca", ask: "How do I get from KCC Mall to Pasonanca by jeep?", Icon: JeepneyIcon },
  { label: "What passes through Tetuan?", ask: "What passes through Tetuan?", Icon: SwapIcon },
  { label: "Next jeep at Plaza Pershing?", ask: "When's the next jeepney at Plaza Pershing?", Icon: ClockIcon },
  { label: "Which routes are short today?", ask: "Which routes are running short today?", Icon: PinIcon },
] as const;

const TOOL_LABEL: Record<string, string> = {
  findPlace: "Looking up the place",
  planTrip: "Planning the trip",
  listRoutes: "Reading the route list",
  routeDetail: "Reading the route",
  predictArrival: "Predicting the next arrival",
  demandForecast: "Checking demand",
  serviceSnapshot: "Checking service levels",
  nearbyStops: "Finding nearby loading points",
};

type TripArgs = {
  fromName: string;
  fromLat: number;
  fromLon: number;
  toName: string;
  toLat: number;
  toLon: number;
};

type ChatPart = {
  type: string;
  text?: string;
  state?: string;
  input?: unknown;
};

export default function AssistantPage() {
  const { messages, sendMessage, status, stop, setMessages, error, clearError } = useChat({
    transport,
    throttle: 48,
  });
  const [input, setInput] = useState("");
  const { setScene, resetScene, focus, setSheetHeight } = useMapScene();
  const scrollerRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const pinnedToEnd = useRef(true);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const busy = status === "submitted" || status === "streaming";
  const talking = messages.length > 0;

  const routes = useQuery(api.network.listRoutes, {});
  const routeColor = useMemo(() => {
    const next: Record<string, string> = {};
    for (const route of routes ?? []) next[route.code] = route.color;
    return next;
  }, [routes]);

  const trip = useMemo(() => lastPlannedTrip(messages), [messages]);
  const plan = useQuery(api.planner.plan, trip ?? "skip");
  const best = plan?.itineraries[0];

  useEffect(() => {
    if (!trip || !best) return;
    const legs = best.legs.map((leg, i) => ({
      id: `assistant-leg-${i}`,
      path: leg.path as LngLat[],
      color: leg.type === "ride" ? leg.color : "#6f6265",
      walking: leg.type === "walk",
      routeCode: leg.type === "ride" ? leg.routeCode : undefined,
    }));
    const rides = best.legs.filter((leg) => leg.type === "ride");
    const transfers: ScenePlace[] = rides.slice(1).map((ride) => ({
      lat: ride.boardStop.lat,
      lon: ride.boardStop.lon,
      name: ride.boardStop.name,
    }));
    setScene({
      legs,
      dimRoutes: true,
      highlightRoutes: best.routeCodes,
      origin: { lat: trip.fromLat, lon: trip.fromLon, name: trip.fromName },
      destination: { lat: trip.toLat, lon: trip.toLon, name: trip.toName },
      transfers,
      stopFilter: best.routeCodes,
    });
    focus(legs.flatMap((leg) => leg.path));
  }, [trip, best, setScene, focus]);

  useEffect(() => () => resetScene(), [resetScene]);

  useEffect(() => {
    setSheetHeight("page");
  }, [setSheetHeight]);

  useEffect(() => {
    if (!pinnedToEnd.current) return;
    const scroller = scrollerRef.current;
    if (!scroller) return;
    scroller.scrollTop = scroller.scrollHeight;
  }, [messages, status]);

  const ask = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    clearError();
    pinnedToEnd.current = true;
    sendMessage({ text: trimmed });
    setInput("");
    setSheetHeight("page");
    textareaRef.current?.focus();
  };

  const onThreadScroll = () => {
    const el = scrollerRef.current;
    if (!el) return;
    pinnedToEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < 96;
  };

  const trackOnMap = () => {
    if (!best) return;
    setSheetHeight("half");
    const path = best.legs.flatMap((leg) => leg.path as LngLat[]);
    window.setTimeout(() => focus(path), 340);
  };

  const startOver = () => {
    setMessages([]);
    resetScene();
    pinnedToEnd.current = true;
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* -- banner ---------------------------------------------------------- */}
      <header className="relative shrink-0 overflow-hidden bg-gradient-to-br from-[#8a1a38] via-(--maroon) to-(--maroon-deep) px-5 pt-5 pb-9 text-white md:pt-6">
        <span
          aria-hidden
          className="pointer-events-none absolute right-3 bottom-4 h-[78%] w-[42%] bg-white/20 [mask:url(/brand/ask-landmark.png)_right_bottom/contain_no-repeat]"
        />
        <svg
          aria-hidden
          className="pointer-events-none absolute inset-x-0 -bottom-px h-8 w-full"
          viewBox="0 0 400 32"
          preserveAspectRatio="none"
        >
          <path d="M0 22C110 34 210 2 400 4v28H0Z" fill="var(--gold)" />
          <path d="M0 27C120 36 230 10 400 12v20H0Z" fill="var(--card)" className="max-md:fill-background" />
        </svg>
        <div className="relative flex items-start gap-3">
          <AskMark size={36} busy={busy} className="mt-0.5 shrink-0 text-white" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="text-[1.625rem] leading-tight font-extrabold tracking-tight md:text-[1.875rem]">
                Ask ZamMove
              </h1>
              <span className="rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold ring-1 ring-white/25">
                AI Assistant
              </span>
            </div>
            <p className="mt-1 text-sm text-white/80">Your jeepney guide, powered by AI.</p>
          </div>
          {talking && (
            <button
              type="button"
              aria-label="Start over"
              onClick={startOver}
              className="grid size-9 shrink-0 place-items-center rounded-full bg-white/10 transition-colors hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
            >
              <RotateCcw className="size-4" />
            </button>
          )}
        </div>
      </header>

      <div
        ref={scrollerRef}
        onScroll={onThreadScroll}
        onTouchMove={(event) => event.stopPropagation()}
        className="no-scrollbar md:panel-scrollbar min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain px-5 pt-2"
      >
        {/* -- try asking ---------------------------------------------------- */}
        <section aria-label="Suggested questions">
          <h2 className="flex items-center gap-1.5 text-[0.9375rem] font-bold">
            <span className="text-gold" aria-hidden>
              ♥
            </span>
            Try asking:
          </h2>
          <ul className="mt-2.5 grid grid-cols-1 gap-2 min-[22rem]:grid-cols-2">
            {SUGGESTIONS.map(({ label, ask: question, Icon }) => (
              <li key={question}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => ask(question)}
                  className="group border-border bg-card hover:border-primary/30 hover:bg-maroon-soft/50 focus-visible:ring-ring flex h-full w-full items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-[0.8125rem] leading-snug font-medium shadow-[0_1px_2px_rgb(92_15_35/0.05)] transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:opacity-60"
                >
                  <Icon size={20} className="text-primary shrink-0" />
                  {label}
                </button>
              </li>
            ))}
          </ul>
        </section>

        {/* -- the conversation ---------------------------------------------- */}
        {talking && (
          <div className="flex flex-col gap-5 pt-6 pb-3">
            {messages.map((message, index) => (
              <Message
                key={message.id}
                message={message}
                routeColor={routeColor}
                plan={
                  index === lastPlanMessageIndex(messages) && best && !busy
                    ? (best as Plan)
                    : null
                }
                trip={trip}
                onTrackOnMap={trackOnMap}
              />
            ))}
            {status === "submitted" && (
              <div className="flex items-center gap-3">
                <BotAvatar busy />
                <p className="text-muted-foreground flex items-center gap-2 text-sm">
                  <span className="bg-primary size-1.5 animate-pulse rounded-full" />
                  Checking the network
                </p>
              </div>
            )}
            {error && (
              <p className="text-destructive text-sm">
                Couldn&apos;t reach the assistant.{" "}
                <button
                  type="button"
                  className="underline underline-offset-2"
                  onClick={() => {
                    clearError();
                    const last = [...messages].reverse().find((m) => m.role === "user");
                    const text = last?.parts.find((part) => part.type === "text" && "text" in part);
                    if (text && "text" in text && typeof text.text === "string") ask(text.text);
                  }}
                >
                  Try again
                </button>
              </p>
            )}
            <div ref={endRef} />
          </div>
        )}
      </div>

      {/* -- composer -------------------------------------------------------- */}
      <form
        className="border-border shrink-0 border-t px-4 pt-3 pb-3 md:px-5 md:pb-4"
        onSubmit={(event) => {
          event.preventDefault();
          ask(input);
        }}
      >
        <div className="border-border bg-card focus-within:border-primary/40 focus-within:ring-primary/10 flex items-end gap-2 rounded-[1.375rem] border p-1.5 pl-4 shadow-[0_1px_2px_rgb(92_15_35/0.06)] transition-[border-color,box-shadow] focus-within:ring-4">
          <Textarea
            ref={textareaRef}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                ask(input);
              }
            }}
            placeholder="Ask a route, fare, or jeepney question…"
            aria-label="Ask ZamMove"
            rows={1}
            className="max-h-32 min-h-10 flex-1 resize-none border-0 bg-transparent px-0 py-2 text-base shadow-none focus-visible:ring-0 md:text-sm"
          />
          <button
            type={busy ? "button" : "submit"}
            aria-label={busy ? "Stop" : "Ask"}
            disabled={!busy && !input.trim()}
            onClick={busy ? () => stop() : undefined}
            className="group bg-primary text-primary-foreground hover:bg-maroon-deep focus-visible:ring-ring grid size-10 shrink-0 place-items-center rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-45"
          >
            {busy ? <Square className="size-3.5 fill-current" /> : <ChevronRight size={20} strokeWidth={2.6} />}
          </button>
        </div>
        <p className="text-muted-foreground mt-2 px-1 text-[11px] leading-relaxed">
          Answers come from the route network. Route alignments are community contributions.
        </p>
      </form>
    </div>
  );
}

function BotAvatar({ busy = false }: { busy?: boolean }) {
  return (
    <span
      aria-hidden
      className="from-maroon to-maroon-deep grid size-9 shrink-0 place-items-center rounded-full bg-gradient-to-br text-white shadow-[0_4px_10px_-4px_rgb(92_15_35/0.6)]"
    >
      <AskMark size={22} busy={busy} />
    </span>
  );
}

const Message = memo(function Message({
  message,
  routeColor,
  plan,
  trip,
  onTrackOnMap,
}: {
  message: UIMessage;
  routeColor: Record<string, string>;
  plan: Plan | null;
  trip: TripArgs | null;
  onTrackOnMap: () => void;
}) {
  const isUser = message.role === "user";
  const parts = message.parts as ChatPart[];
  const tools = parts.filter((part) => part.type.startsWith("tool-"));
  const texts = parts.filter((part) => part.type === "text" && part.text);
  const working = tools.find((part) => part.state !== "output-available");
  const showTools = Boolean(working) || (tools.length > 0 && texts.length === 0);

  if (isUser) {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] space-y-1">
          {texts.map((part, index) => (
            <div
              key={index}
              className="from-maroon to-maroon-deep relative rounded-2xl rounded-br-md bg-gradient-to-br px-4 py-2.5 text-[0.9375rem] leading-relaxed font-semibold text-white shadow-[0_6px_14px_-8px_rgb(92_15_35/0.7)]"
            >
              {part.text}
              <span
                aria-hidden
                className="bg-gold absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full ring-2 ring-[var(--card)]"
              />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-3">
      <BotAvatar busy={Boolean(working)} />
      <div className="min-w-0 flex-1 pt-1.5">
        {showTools && (
          <p className="text-muted-foreground mb-2 flex items-center gap-1.5 text-[11px]">
            <span
              className={cn(
                "size-1.5 rounded-full",
                working ? "bg-primary animate-pulse" : "bg-live",
              )}
            />
            {working
              ? `${TOOL_LABEL[working.type.slice(5)] ?? working.type.slice(5)}…`
              : "From the network"}
          </p>
        )}
        {texts.map((part, index) => (
          <div key={index} className="text-foreground text-[0.9375rem] leading-relaxed">
            <Prose text={part.text ?? ""} routeColor={routeColor} />
          </div>
        ))}
        {plan && (
          <TripCard
            plan={plan}
            fromName={trip?.fromName ?? "Start"}
            toName={trip?.toName ?? "Destination"}
            onTrackOnMap={onTrackOnMap}
          />
        )}
      </div>
    </div>
  );
});

type Ride = Extract<Plan["legs"][number], { type: "ride" }>;

/** The planned trip as a card: which jeep, what to do, what it costs. */
function TripCard({
  plan,
  fromName,
  toName,
  onTrackOnMap,
}: {
  plan: Plan;
  fromName: string;
  toName: string;
  onTrackOnMap: () => void;
}) {
  const rides = plan.legs.filter((leg): leg is Ride => leg.type === "ride");
  const first = rides[0];

  return (
    <div className="bg-card border-border mt-3 rounded-2xl border p-4 shadow-(--shadow-card)">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
        {rides.length > 0 ? (
          rides.map((ride, i) => (
            <span key={`${ride.routeCode}-${i}`} className="flex items-center gap-1">
              {i > 0 && <ChevronRight size={14} className="text-muted-foreground" />}
              <span className="bg-primary text-primary-foreground rounded-full px-3 py-1 text-sm font-bold">
                Route {ride.routeCode.replace(/^R/i, "")}
              </span>
            </span>
          ))
        ) : (
          <span className="bg-secondary rounded-full px-3 py-1 text-sm font-bold">On foot</span>
        )}
        <span className="flex min-w-0 items-center gap-1 text-[0.9375rem] font-bold">
          <span className="truncate">{fromName}</span>
          <ArrowRight size={15} className="shrink-0" />
          <span className="truncate">{toName}</span>
        </span>
      </div>

      <div className="mt-4 flex gap-3">
        <ol className="min-w-0 flex-1">
          {rides.length === 0 ? (
            <li className="text-muted-foreground text-sm">
              Quicker on foot — about {plan.walkMinutes} min.
            </li>
          ) : (
            rides.map((ride, i) => {
              const last = i === rides.length - 1;
              return (
                <li key={`${ride.routeCode}-${i}`}>
                  <TimelineStep tone="var(--pin-origin)" connect>
                    <span className="text-muted-foreground block text-xs">
                      {i === 0 ? "Board at" : "Transfer at"}
                    </span>
                    <span className="block text-sm leading-snug font-bold">{ride.boardStop.name}</span>
                  </TimelineStep>
                  <TimelineStep tone={ride.color} connect>
                    <span className="block text-sm leading-snug" data-numeric>
                      Ride for ~{ride.minutes} min{" "}
                      <span className="text-muted-foreground">(≈ {fmtKm(ride.km)})</span>
                    </span>
                  </TimelineStep>
                  <TimelineStep tone="var(--pin-destination)" connect={!last}>
                    <span className="text-muted-foreground block text-xs">Get off at</span>
                    <span className="block text-sm leading-snug font-bold">{ride.alightStop.name}</span>
                  </TimelineStep>
                </li>
              );
            })
          )}
        </ol>

        <div className="bg-gold-soft/60 flex w-[6.5rem] shrink-0 flex-col items-center justify-center self-start rounded-xl px-2 py-3 text-center">
          <FareIcon size={22} className="text-primary" />
          <span className="mt-1 text-lg leading-tight font-extrabold" data-numeric>
            {formatPeso(plan.fare.regular)}
          </span>
          <span className="text-muted-foreground text-[11px] leading-tight">(estimated fare)</span>
          <span className="text-muted-foreground mt-1.5 text-[11px]" data-numeric>
            {fmtMinutes(plan.totalMinutes)} total
          </span>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={onTrackOnMap}
          className="group bg-primary text-primary-foreground hover:bg-maroon-deep focus-visible:ring-ring flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-bold transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          <MapIcon size={18} />
          Track on Map
        </button>
        {first ? (
          <Link
            href={`/routes/${first.routeCode}`}
            className="group border-border bg-card text-primary hover:bg-maroon-soft focus-visible:ring-ring flex h-11 items-center justify-center gap-2 rounded-xl border text-sm font-bold transition-colors focus-visible:ring-2 focus-visible:outline-none"
          >
            View Route
            <ArrowRight size={16} />
          </Link>
        ) : (
          <span />
        )}
      </div>
    </div>
  );
}

function TimelineStep({
  tone,
  connect,
  children,
}: {
  tone: string;
  connect: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="relative flex gap-3 pb-3 last:pb-0">
      {connect && (
        <span aria-hidden className="bg-border absolute top-5 bottom-0 left-[0.5625rem] w-0.5" />
      )}
      <span
        aria-hidden
        className="bg-card relative mt-0.5 size-[1.125rem] shrink-0 rounded-full border-[3px]"
        style={{ borderColor: tone }}
      />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

const Prose = memo(function Prose({
  text,
  routeColor,
}: {
  text: string;
  routeColor: Record<string, string>;
}) {
  const blocks = text.split(/\n{2,}/);
  return (
    <>
      {blocks.map((block, i) => {
        const lines = block.split("\n").filter((l) => l.trim().length > 0);
        if (lines.length === 0) return null;

        const isBulletList = lines.every((line) => /^\s*[-*•]\s+/.test(line));
        if (isBulletList) {
          return (
            <ul key={i} className="my-2.5 space-y-2">
              {lines.map((line, j) => (
                <li key={j} className="flex gap-2">
                  <span className="bg-primary mt-2 size-1.5 shrink-0 rounded-full" />
                  <span className="min-w-0">
                    {inline(line.replace(/^\s*[-*•]\s+/, ""), routeColor)}
                  </span>
                </li>
              ))}
            </ul>
          );
        }

        const isNumberedList = lines.every((line) => /^\s*\d+[.)]\s+/.test(line));
        if (isNumberedList) {
          return (
            <ol key={i} className="my-2.5 space-y-2">
              {lines.map((line, j) => (
                <li key={j} className="flex gap-2">
                  <span className="text-primary mt-0.5 text-xs font-bold" data-numeric>
                    {j + 1}.
                  </span>
                  <span className="min-w-0">
                    {inline(line.replace(/^\s*\d+[.)]\s+/, ""), routeColor)}
                  </span>
                </li>
              ))}
            </ol>
          );
        }

        if (lines.length === 1 && /^#{1,3}\s+/.test(lines[0])) {
          return (
            <p key={i} className={cn("display-wide text-sm", i > 0 && "mt-3")}>
              {inline(lines[0].replace(/^#{1,3}\s+/, ""), routeColor)}
            </p>
          );
        }

        return (
          <p key={i} className={cn("text-pretty whitespace-pre-line", i > 0 && "mt-2.5")}>
            {inline(block, routeColor)}
          </p>
        );
      })}
    </>
  );
});

function inline(text: string, routeColor: Record<string, string>) {
  return text.split(/(\*\*[^*]+\*\*|\bR\d{2}\b)/g).map((chunk, i) => {
    if (chunk.startsWith("**") && chunk.endsWith("**")) {
      const inner = chunk.slice(2, -2);
      if (/^R\d{2}$/.test(inner)) {
        return (
          <RouteBadge
            key={i}
            code={inner}
            color={routeColor[inner] ?? "var(--ink)"}
            size="sm"
            className="mx-0.5 align-middle"
          />
        );
      }
      return (
        <strong key={i} className="font-semibold">
          {inner}
        </strong>
      );
    }
    if (/^R\d{2}$/.test(chunk)) {
      return (
        <RouteBadge
          key={i}
          code={chunk}
          color={routeColor[chunk] ?? "var(--ink)"}
          size="sm"
          className="mx-0.5 align-middle"
        />
      );
    }
    return <span key={i}>{chunk}</span>;
  });
}

function lastPlannedTrip(messages: UIMessage[]): TripArgs | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const parts = messages[i].parts as ChatPart[];
    for (let j = parts.length - 1; j >= 0; j--) {
      const part = parts[j];
      if (part.type !== "tool-planTrip" || !part.input || typeof part.input !== "object") {
        continue;
      }
      const input = part.input as Partial<TripArgs>;
      if (
        typeof input.fromLat === "number" &&
        typeof input.toLat === "number" &&
        typeof input.fromLon === "number" &&
        typeof input.toLon === "number"
      ) {
        return input as TripArgs;
      }
    }
  }
  return null;
}

function lastPlanMessageIndex(messages: UIMessage[]): number {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (
      (messages[i].parts as ChatPart[]).some(
        (part) => part.type === "tool-planTrip" && part.state === "output-available",
      )
    ) {
      return i;
    }
  }
  return -1;
}
