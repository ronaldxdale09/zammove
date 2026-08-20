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
import { ArrowUp, Square, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { RouteBadge } from "@/components/commuter/bits";
import { ItinerarySail, type Plan } from "@/components/commuter/itinerary-card";
import { minutes as fmtMinutes } from "@/lib/format";
import { formatPeso } from "@/lib/fare";
import { useMapScene } from "@/components/shell/scene";
import type { LngLat } from "@/lib/geo";
import { cn } from "@/lib/utils";

const transport = new DefaultChatTransport({ api: "/api/agent/chat" });

const SUGGESTIONS = [
  { label: "KCC Mall → Pasonanca", ask: "How do I get from KCC Mall to Pasonanca by jeep?" },
  { label: "What passes through Tetuan?", ask: "What passes through Tetuan?" },
  { label: "Next jeep at Plaza Pershing", ask: "When's the next jeepney at Plaza Pershing?" },
  { label: "Which routes are short today?", ask: "Which routes are running short today?" },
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
      color: leg.type === "ride" ? leg.color : "#55716f",
      walking: leg.type === "walk",
    }));
    setScene({
      legs,
      dimRoutes: true,
      highlightRoutes: best.routeCodes,
      origin: { lat: trip.fromLat, lon: trip.fromLon, name: trip.fromName },
      destination: { lat: trip.toLat, lon: trip.toLon, name: trip.toName },
      stopFilter: best.routeCodes,
    });
    focus(legs.flatMap((leg) => leg.path));
  }, [trip, best, setScene, focus]);

  useEffect(() => () => resetScene(), [resetScene]);

  useEffect(() => {
    setSheetHeight("full");
  }, [setSheetHeight]);

  useEffect(() => {
    if (!pinnedToEnd.current) return;
    endRef.current?.scrollIntoView({
      behavior: status === "streaming" ? "auto" : "smooth",
      block: "end",
    });
  }, [messages, status]);

  const ask = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    clearError();
    pinnedToEnd.current = true;
    sendMessage({ text: trimmed });
    setInput("");
    setSheetHeight("full");
    textareaRef.current?.focus();
  };

  const onThreadScroll = () => {
    const el = scrollerRef.current;
    if (!el) return;
    pinnedToEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < 96;
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header
        className={cn(
          "flex shrink-0 items-start justify-between gap-3 px-5",
          talking ? "pt-1 pb-2 md:pt-2" : "pt-1 pb-4 md:pt-3",
        )}
      >
        <div className="min-w-0">
          <p className="eyebrow">Pregunta conmigo</p>
          <h1 className="display-wide mt-1 text-[1.5rem] leading-none">Ask ZamMove</h1>
          {!talking && (
            <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
              Ask in your own words. Every answer comes from the route network, not
              from memory.
            </p>
          )}
        </div>
        {talking && (
          <Button
            variant="ghost"
            size="icon"
            aria-label="Start over"
            onClick={() => {
              setMessages([]);
              resetScene();
              pinnedToEnd.current = true;
            }}
          >
            <RotateCcw className="size-4" />
          </Button>
        )}
      </header>

      <div
        ref={scrollerRef}
        onScroll={onThreadScroll}
        className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-5"
      >
        {!talking ? (
          <ul className="grid gap-2">
            {SUGGESTIONS.map((suggestion) => (
              <li key={suggestion.ask}>
                <button
                  type="button"
                  onClick={() => ask(suggestion.ask)}
                  className="border-border bg-background hover:border-foreground/25 focus-visible:ring-ring flex w-full items-center rounded-xl border px-3.5 py-3 text-left text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none"
                >
                  {suggestion.label}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex flex-col gap-4 pb-3">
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
              />
            ))}
            {status === "submitted" && (
              <p className="text-muted-foreground flex items-center gap-2 text-sm">
                <span className="bg-primary size-1.5 animate-pulse rounded-full" />
                Checking the network
              </p>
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

      <form
        className="shrink-0 px-5 pt-2 pb-3"
        onSubmit={(event) => {
          event.preventDefault();
          ask(input);
        }}
      >
        <div className="border-border bg-background focus-within:border-foreground/30 flex items-end gap-2 rounded-2xl border p-1.5 pl-3 transition-colors">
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
            placeholder="Where do you need to go?"
            rows={1}
            className="max-h-32 min-h-10 flex-1 resize-none border-0 bg-transparent px-0 py-2 text-base shadow-none focus-visible:ring-0 md:text-sm"
          />
          <Button
            type={busy ? "button" : "submit"}
            size="icon"
            aria-label={busy ? "Stop" : "Ask"}
            disabled={!busy && !input.trim()}
            onClick={busy ? () => stop() : undefined}
            className="size-10 shrink-0 rounded-xl"
          >
            {busy ? <Square className="size-3.5" /> : <ArrowUp className="size-4" />}
          </Button>
        </div>
        {!talking && (
          <p className="text-muted-foreground mt-2 text-[11px] leading-relaxed">
            Route alignments are community contributions and unverified.
          </p>
        )}
      </form>
    </div>
  );
}

const Message = memo(function Message({
  message,
  routeColor,
  plan,
}: {
  message: UIMessage;
  routeColor: Record<string, string>;
  plan: Plan | null;
}) {
  const isUser = message.role === "user";
  const parts = message.parts as ChatPart[];
  const tools = parts.filter((part) => part.type.startsWith("tool-"));
  const texts = parts.filter((part) => part.type === "text" && part.text);
  const working = tools.find((part) => part.state !== "output-available");
  const showTools = Boolean(working) || (tools.length > 0 && texts.length === 0);

  return (
    <div className={cn("flex", isUser ? "justify-end" : "justify-start")}>
      <div className={cn("min-w-0", isUser ? "max-w-[85%]" : "w-full")}>
        {isUser
          ? texts.map((part, index) => (
              <div
                key={index}
                className="bg-ink text-ink-foreground rounded-2xl rounded-br-sm px-3.5 py-2.5 text-sm leading-relaxed"
              >
                {part.text}
              </div>
            ))
          : (
              <>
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
                  <div key={index} className="text-foreground text-sm leading-relaxed">
                    <Prose text={part.text ?? ""} routeColor={routeColor} />
                  </div>
                ))}
                {plan && <TripRecap plan={plan} />}
              </>
            )}
      </div>
    </div>
  );
});

function TripRecap({ plan }: { plan: Plan }) {
  const rides = plan.legs.filter(
    (leg): leg is Extract<Plan["legs"][number], { type: "ride" }> => leg.type === "ride",
  );

  return (
    <div className="border-border mt-3 overflow-hidden rounded-xl border">
      <div className="flex gap-3 p-3">
        <ItinerarySail plan={plan} className="min-h-[4.25rem] self-stretch" />
        <div className="min-w-0 flex-1">
          <p className="display-wide text-xl leading-none" data-numeric>
            {fmtMinutes(plan.totalMinutes)}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {rides.map((leg, i) => (
              <RouteBadge key={`${leg.routeCode}-${i}`} code={leg.routeCode} color={leg.color} size="sm" />
            ))}
          </div>
          <p className="text-muted-foreground mt-1.5 text-[11px]" data-numeric>
            {formatPeso(plan.fare.regular)}
            {plan.transfers === 0 ? " · no transfer" : ` · ${plan.transfers} transfer`}
            {" · on the map"}
          </p>
        </div>
      </div>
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
        const lines = block.split("\n");
        const isList = lines.every((line) => /^\s*[-*]\s+/.test(line));
        if (isList) {
          return (
            <ul key={i} className="my-2.5 space-y-2">
              {lines.map((line, j) => (
                <li key={j} className="flex gap-2">
                  <span className="bg-primary mt-2 size-1 shrink-0 rounded-full" />
                  <span className="min-w-0">
                    {inline(line.replace(/^\s*[-*]\s+/, ""), routeColor)}
                  </span>
                </li>
              ))}
            </ul>
          );
        }
        return (
          <p key={i} className={cn("text-pretty", i > 0 && "mt-2.5")}>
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
