"use client";

/**
 * The assistant.
 *
 * A conversation on top of the routing engine, not instead of it. Every route
 * it names came from a tool call against the network, and when it plans a trip
 * the same itinerary is drawn on the map beside the answer — so the words and
 * the map can never disagree.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { ArrowUp, Square, Sparkles, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useMapScene } from "@/components/shell/scene";
import type { LngLat } from "@/lib/geo";
import { cn } from "@/lib/utils";

/** Openers that show what the assistant can actually do. */
const SUGGESTIONS = [
  "How do I get from KCC Mall to Pasonanca by jeep?",
  "What passes through Tetuan?",
  "When's the next jeepney at Plaza Pershing?",
  "Which routes are running short today?",
];

/** Plain-language labels for the work the assistant is doing. */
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

export default function AssistantPage() {
  const { messages, sendMessage, status, stop, setMessages } = useChat({
    transport: new DefaultChatTransport({ api: "/api/agent/chat" }),
  });
  const [input, setInput] = useState("");
  const { setScene, resetScene, focus, setSheetHeight } = useMapScene();
  const endRef = useRef<HTMLDivElement>(null);

  const busy = status === "submitted" || status === "streaming";

  /* -- the trip the conversation last planned -------------------------- */
  const trip = useMemo<TripArgs | null>(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      for (const part of [...messages[i].parts].reverse()) {
        if (
          part.type === "tool-planTrip" &&
          "input" in part &&
          part.input &&
          typeof part.input === "object"
        ) {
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
    }
    return null;
  }, [messages]);

  // Re-plan it here so the map gets the geometry the tool result leaves out.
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
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, status]);

  const ask = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    sendMessage({ text: trimmed });
    setInput("");
    setSheetHeight("full");
  };

  return (
    <div className="flex min-h-full flex-col px-5 pb-4">
      <header className="flex items-start justify-between gap-3 pt-1 pb-4 md:pt-3">
        <div>
          <p className="eyebrow">Pregunta conmigo</p>
          <h1 className="display-wide mt-1 text-[1.5rem] leading-none">Ask ZamMove</h1>
          <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
            Ask in your own words. Every answer comes from the route network, not
            from memory.
          </p>
        </div>
        {messages.length > 0 && (
          <Button
            variant="ghost"
            size="icon"
            aria-label="Start over"
            onClick={() => {
              setMessages([]);
              resetScene();
            }}
          >
            <RotateCcw className="size-4" />
          </Button>
        )}
      </header>

      {messages.length === 0 ? (
        <div className="space-y-2">
          {SUGGESTIONS.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => ask(suggestion)}
              className="border-border bg-card hover:border-foreground/25 focus-visible:ring-ring flex w-full items-center gap-2.5 rounded-xl border p-3 text-left text-sm transition-colors focus-visible:ring-2 focus-visible:outline-none"
            >
              <Sparkles className="text-primary size-4 shrink-0" />
              {suggestion}
            </button>
          ))}
        </div>
      ) : (
        <div className="flex-1 space-y-4">
          {messages.map((message) => (
            <Message key={message.id} message={message} />
          ))}
          {status === "submitted" && (
            <p className="text-muted-foreground text-sm">Thinking…</p>
          )}
        </div>
      )}

      <div ref={endRef} />

      {/* -- ask ---------------------------------------------------------- */}
      <form
        className="bg-card sticky bottom-0 mt-4 pt-2"
        onSubmit={(event) => {
          event.preventDefault();
          ask(input);
        }}
      >
        <div className="border-border focus-within:border-foreground/30 flex items-end gap-2 rounded-2xl border p-2 transition-colors">
          <Textarea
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
            className="max-h-32 min-h-9 resize-none border-0 bg-transparent p-1.5 text-sm shadow-none focus-visible:ring-0"
          />
          <Button
            type={busy ? "button" : "submit"}
            size="icon"
            aria-label={busy ? "Stop" : "Ask"}
            disabled={!busy && !input.trim()}
            onClick={busy ? () => stop() : undefined}
            className="size-9 shrink-0 rounded-xl"
          >
            {busy ? <Square className="size-3.5" /> : <ArrowUp className="size-4" />}
          </Button>
        </div>
        <p className="text-muted-foreground mt-2 text-[11px] leading-relaxed">
          Route alignments are community contributions and unverified. Check the
          loading point before you rely on it.
        </p>
      </form>
    </div>
  );
}

function Message({ message }: { message: { role: string; parts: readonly unknown[] } }) {
  const isUser = message.role === "user";

  return (
    <div className={cn("flex", isUser ? "justify-end" : "justify-start")}>
      <div className={cn("max-w-[92%] min-w-0", isUser && "max-w-[85%]")}>
        {message.parts.map((raw, index) => {
          const part = raw as { type: string; text?: string; state?: string };

          if (part.type === "text" && part.text) {
            return (
              <div
                key={index}
                className={cn(
                  "text-sm leading-relaxed",
                  isUser
                    ? "bg-ink text-ink-foreground rounded-2xl rounded-br-sm px-3.5 py-2.5"
                    : "text-foreground",
                )}
              >
                <Prose text={part.text} />
              </div>
            );
          }

          // Tool work, shown as what it is rather than as raw JSON.
          if (part.type.startsWith("tool-")) {
            const name = part.type.slice(5);
            const done = part.state === "output-available";
            return (
              <p
                key={index}
                className="text-muted-foreground mb-1.5 flex items-center gap-1.5 text-[11px]"
              >
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    done ? "bg-live" : "bg-primary animate-pulse",
                  )}
                />
                {TOOL_LABEL[name] ?? name}
                {done ? " ✓" : "…"}
              </p>
            );
          }

          return null;
        })}
      </div>
    </div>
  );
}

/** Just enough markdown for the shapes the assistant actually uses. */
function Prose({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/);
  return (
    <>
      {blocks.map((block, i) => {
        const lines = block.split("\n");
        const isList = lines.every((line) => /^\s*[-*]\s+/.test(line));
        if (isList) {
          return (
            <ul key={i} className="my-2 space-y-1.5">
              {lines.map((line, j) => (
                <li key={j} className="flex gap-2">
                  <span className="text-primary mt-1.5 size-1 shrink-0 rounded-full bg-current" />
                  <span className="min-w-0">{inline(line.replace(/^\s*[-*]\s+/, ""))}</span>
                </li>
              ))}
            </ul>
          );
        }
        return (
          <p key={i} className={cn(i > 0 && "mt-2")}>
            {inline(block)}
          </p>
        );
      })}
    </>
  );
}

function inline(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((chunk, i) =>
    chunk.startsWith("**") && chunk.endsWith("**") ? (
      <strong key={i} className="font-semibold">
        {chunk.slice(2, -2)}
      </strong>
    ) : (
      <span key={i}>{chunk}</span>
    ),
  );
}
