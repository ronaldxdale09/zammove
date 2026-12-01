"use client";

/**
 * Onboarding — what ZamMove does, in four steps, shown once per device.
 *
 * Phone: one step per screen, swiped or stepped through, with the dots and the
 * button at the thumb. Desktop: the whole story at once on a single card — the
 * welcome on the left, the three things you can do on the right — with a
 * stepper that walks the eye across them.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { JeepneyMark, ZamMoveBrand } from "@/components/brand/vinta";
import { EventLabel } from "@/components/brand/event-label";
import { ArrowRightIcon } from "@/components/icons/animated-icons";
import { markOnboarded } from "@/lib/onboarding";
import { cn } from "@/lib/utils";

const FEATURES = [
  {
    key: "find",
    label: "Find Route",
    title: "Find the right route.",
    body: "Type where you’re going and we’ll show you which jeepney to take, where to board, transfer, and get off.",
    image: "/brand/onboard-find.png",
    alt: "A search card with a starting point, a destination and a search button",
  },
  {
    key: "track",
    label: "Track Live",
    title: "Track in real time.",
    body: "See jeepneys moving on the map, know the fare, and when the next one will arrive.",
    image: "/brand/onboard-track.png",
    alt: "A map with a jeepney moving along its route toward a destination pin",
  },
  {
    key: "community",
    label: "Community",
    title: "Be part of the community.",
    body: "Add loading points, ask route questions, and help improve jeepney transportation in Zamboanga City.",
    image: "/brand/onboard-community.png",
    alt: "Speech bubbles and a map pin being added",
  },
] as const;

const STEPS = ["Welcome", ...FEATURES.map((feature) => feature.label)];
const LAST = STEPS.length - 1;

export default function WelcomePage() {
  const router = useRouter();
  const [step, setStep] = useState(0);

  const finish = useCallback(() => {
    markOnboarded();
    // Back to the link they first opened, if it was one of ours.
    const next = new URLSearchParams(window.location.search).get("next");
    router.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : "/");
  }, [router]);

  const next = useCallback(() => {
    if (step >= LAST) finish();
    else setStep(step + 1);
  }, [step, finish]);

  const back = useCallback(() => setStep((s) => Math.max(0, s - 1)), []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") next();
      else if (event.key === "ArrowLeft") back();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, back]);

  return (
    <main className="bg-background text-foreground relative h-dvh overflow-hidden">
      <Decor />
      <PhoneOnboarding step={step} setStep={setStep} next={next} finish={finish} />
      <DesktopOnboarding step={step} setStep={setStep} next={next} back={back} finish={finish} />
    </main>
  );
}

/* --------------------------------------------------------------- decor -- */

/** Maroon and gold sweeps in two corners, like the brand ribbon grown up. */
function Decor() {
  return (
    <div className="pointer-events-none absolute inset-0 opacity-50" aria-hidden>
      <svg
        className="absolute -top-6 -left-24 w-[17rem] -scale-x-100 md:-right-10 md:left-auto md:w-[34rem] md:scale-x-100"
        viewBox="0 0 400 260"
        fill="none"
      >
        <path d="M120 0h280v210C330 150 270 170 210 120 160 78 170 30 120 0Z" fill="var(--maroon)" opacity="0.92" />
        <path d="M250 0h150v120c-40-20-60-60-90-80-25-17-45-24-60-40Z" fill="var(--gold)" />
      </svg>
      <svg
        className="absolute -bottom-8 -left-10 w-[20rem] md:w-[42rem]"
        viewBox="0 0 520 220"
        fill="none"
      >
        <path d="M0 40c70 10 140 70 230 90s170 0 290 70v20H0Z" fill="var(--gold)" />
        <path d="M0 90c80 10 150 60 240 78 90 18 170 8 280 52H0Z" fill="var(--maroon)" opacity="0.92" />
      </svg>
      <svg className="absolute top-7 right-24 w-16 md:hidden" viewBox="0 0 96 48" fill="var(--gold)" opacity="0.45">
        {Array.from({ length: 12 }).map((_, i) => (
          <circle key={i} cx={8 + (i % 6) * 16} cy={8 + Math.floor(i / 6) * 16} r="2.4" />
        ))}
      </svg>
    </div>
  );
}

/* --------------------------------------------------------------- phone -- */

function PhoneOnboarding({
  step,
  setStep,
  next,
  finish,
}: {
  step: number;
  setStep: (step: number) => void;
  next: () => void;
  finish: () => void;
}) {
  const swipe = useRef<number | null>(null);

  const onPointerDown = (event: React.PointerEvent) => {
    swipe.current = event.clientX;
  };
  const onPointerUp = (event: React.PointerEvent) => {
    if (swipe.current === null) return;
    const dx = event.clientX - swipe.current;
    swipe.current = null;
    if (dx < -50) next();
    else if (dx > 50 && step > 0) setStep(step - 1);
  };

  const cta = step === 0 ? "Get Started" : step === LAST ? "Continue" : "Next";

  return (
    <section
      className="relative flex h-full flex-col pt-[env(safe-area-inset-top,0px)] pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] md:hidden"
      aria-roledescription="carousel"
      aria-label="Welcome to ZamMove"
    >
      <div className="flex h-14 shrink-0 items-center justify-end px-5">
        {step < LAST && (
          <button
            type="button"
            onClick={finish}
            className="text-primary focus-visible:ring-ring rounded-lg px-2 py-1 text-[0.9375rem] font-semibold focus-visible:ring-2 focus-visible:outline-none"
          >
            Skip
          </button>
        )}
      </div>

      <div
        className="relative min-h-0 flex-1 touch-pan-y overflow-hidden"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (swipe.current = null)}
      >
        <div
          className="flex h-full transition-transform duration-500 ease-[cubic-bezier(0.32,0.72,0.24,1)]"
          style={{ transform: `translateX(-${step * 100}%)` }}
        >
          {/* -- welcome --------------------------------------------------- */}
          <div className="flex h-full w-full shrink-0 flex-col" aria-hidden={step !== 0}>
            <div className="group flex flex-col items-center px-6 text-center">
              <JeepneyMark className="h-16 w-24" />
              <span className="wordmark mt-2 text-[2.75rem]">
                Zam<b>Move</b>
              </span>
              <span className="text-foreground/85 mt-1.5 text-sm font-medium">
                Zamboanga City Jeepney Guide
              </span>
            </div>
            <div className="relative mt-4 min-h-0 flex-1">
              <Image
                src="/brand/city-hall-banner.png"
                alt="Illustration of Zamboanga City Hall"
                fill
                priority
                sizes="100vw"
                className="object-cover object-[22%_100%] mix-blend-multiply dark:mix-blend-normal"
              />
            </div>
            <h1 className="section-title mx-auto mt-5 max-w-[17rem] text-center text-[1.875rem]">
              Your Jeepney Guide in Zamboanga City
            </h1>
          </div>

          {/* -- features -------------------------------------------------- */}
          {FEATURES.map((feature, i) => (
            <div
              key={feature.key}
              className="flex h-full w-full shrink-0 flex-col items-center justify-center px-7 text-center"
              aria-hidden={step !== i + 1}
            >
              <div className="relative aspect-square w-full max-w-[19rem]">
                <span className="bg-maroon-soft absolute inset-[6%] rounded-[42%_58%_55%_45%/48%_44%_56%_52%]" aria-hidden />
                <Image src={feature.image} alt={feature.alt} fill sizes="19rem" className="object-contain p-2" />
                {feature.key === "track" && (
                  <span className="bg-card absolute top-[12%] right-[4%] rounded-xl px-3.5 py-2 text-left shadow-(--shadow-card)">
                    <span className="block text-xs font-medium">Next jeepney</span>
                    <span className="text-live block text-xl leading-tight font-extrabold">≈ 4 min</span>
                  </span>
                )}
              </div>
              <h2 className="section-title mt-8 text-[1.75rem]">{feature.title}</h2>
              <p className="text-foreground/80 mt-3 max-w-[19rem] text-[0.9375rem] leading-relaxed">
                {feature.body}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div className="shrink-0 px-6 pt-5">
        <Dots step={step} onPick={setStep} />
        <button
          type="button"
          onClick={next}
          className="group bg-primary text-primary-foreground hover:bg-maroon-deep focus-visible:ring-ring mt-5 flex h-14 w-full items-center justify-center gap-2.5 rounded-xl text-lg font-bold shadow-[0_8px_20px_-10px_rgb(92_15_35/0.7)] transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          {cta}
          {step < LAST && <ArrowRightIcon size={20} strokeWidth={2.4} />}
        </button>
        <div className="mt-3 flex justify-center">
          <EventLabel />
        </div>
      </div>
    </section>
  );
}

function Dots({ step, onPick }: { step: number; onPick: (step: number) => void }) {
  return (
    <div className="flex justify-center gap-2.5" aria-label="Onboarding steps">
      {STEPS.map((label, i) => (
        <button
          key={label}
          type="button"
          aria-current={i === step ? "step" : undefined}
          aria-label={label}
          onClick={() => onPick(i)}
          className={cn(
            "h-2 rounded-full transition-all duration-300",
            i === step ? "bg-primary w-6" : "bg-border w-2 hover:bg-muted-foreground/40",
          )}
        />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------- desktop -- */

function DesktopOnboarding({
  step,
  setStep,
  next,
  back,
  finish,
}: {
  step: number;
  setStep: (step: number) => void;
  next: () => void;
  back: () => void;
  finish: () => void;
}) {
  return (
    <section className="relative hidden h-full flex-col px-10 pt-6 pb-10 md:flex" aria-label="Welcome to ZamMove">
      <ZamMoveBrand className="relative shrink-0" />

      <div className="surface relative mt-6 flex min-h-0 flex-1 flex-col overflow-hidden rounded-[1.75rem] px-12 pt-8 pb-10">
        {/* -- stepper ------------------------------------------------------- */}
        <div className="relative flex items-start justify-center">
          <ol className="flex items-start">
            {STEPS.map((label, i) => (
              <li key={label} className="flex items-start">
                {i > 0 && (
                  <span
                    className={cn(
                      "mt-[0.6875rem] h-0.5 w-20 transition-colors duration-300 lg:w-28",
                      i <= step ? "bg-primary" : "bg-border",
                    )}
                    aria-hidden
                  />
                )}
                <button
                  type="button"
                  onClick={() => setStep(i)}
                  aria-current={i === step ? "step" : undefined}
                  className="group focus-visible:ring-ring flex w-24 flex-col items-center gap-2 rounded-lg focus-visible:ring-2 focus-visible:outline-none"
                >
                  <span
                    className={cn(
                      "grid size-6 place-items-center rounded-full border-2 transition-colors duration-300",
                      i < step && "border-primary bg-primary",
                      i === step && "border-primary bg-primary ring-primary/15 ring-4",
                      i > step && "border-muted-foreground/40 bg-card group-hover:border-primary/60",
                    )}
                  />
                  <span
                    className={cn(
                      "text-sm whitespace-nowrap transition-colors",
                      i === step ? "text-primary font-bold" : "text-foreground/75 font-medium",
                    )}
                  >
                    {label}
                  </span>
                </button>
              </li>
            ))}
          </ol>
          <button
            type="button"
            onClick={finish}
            className="text-primary hover:bg-maroon-soft focus-visible:ring-ring absolute top-0 right-0 rounded-lg px-3 py-1.5 text-[0.9375rem] font-semibold focus-visible:ring-2 focus-visible:outline-none"
          >
            Skip
          </button>
        </div>

        {/* -- body ---------------------------------------------------------- */}
        <div className="relative z-10 mt-10 grid min-h-0 flex-1 grid-cols-[minmax(16rem,0.9fr)_auto_minmax(0,2.6fr)] gap-x-10">
          <div className="relative flex flex-col">
            <span className="bg-gold h-1.5 w-16 rounded-full" aria-hidden />
            <h1 className="section-title mt-8 text-[2.75rem] leading-[1.02] lg:text-[3.25rem]">
              Welcome to ZamMove
            </h1>
            <p className="mt-4 text-xl leading-snug font-medium">
              Your jeepney guide in Zamboanga City.
            </p>
            <p className="text-foreground/75 mt-5 text-base leading-relaxed">
              Find routes, track jeepneys in real time, and get around the city with ease.
            </p>
          </div>

          <span className="bg-border w-px self-stretch" aria-hidden />

          <ul className="grid grid-cols-3 gap-7">
            {FEATURES.map((feature, i) => {
              const current = step === i + 1;
              const dim = step > 0 && !current;
              return (
                <li key={feature.key}>
                  <button
                    type="button"
                    onClick={() => setStep(i + 1)}
                    className={cn(
                      "group focus-visible:ring-ring flex w-full flex-col rounded-2xl text-left transition-opacity duration-300 focus-visible:ring-2 focus-visible:outline-none",
                      dim ? "opacity-45 hover:opacity-80" : "opacity-100",
                    )}
                  >
                    <span
                      className={cn(
                        "bg-maroon-soft/70 relative aspect-[6/5] w-full overflow-hidden rounded-2xl transition-shadow duration-300",
                        current && "ring-primary/30 shadow-(--shadow-card) ring-2",
                      )}
                    >
                      <Image
                        src={feature.image}
                        alt={feature.alt}
                        fill
                        sizes="18rem"
                        className="object-contain p-3 transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                      />
                    </span>
                    <span className="section-title mt-5 block text-[1.375rem]">{feature.title}</span>
                    <span className="text-foreground/80 mt-2 block text-[0.9375rem] leading-relaxed">
                      {feature.body}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        {/* -- landmark, bottom-left, under everything ----------------------- */}
        <div
          className="pointer-events-none absolute bottom-0 left-0 z-0 h-[44%] w-[min(30%,26rem)] mix-blend-multiply [mask-composite:intersect] [mask-image:linear-gradient(to_top,#000_65%,transparent),linear-gradient(to_left,transparent,#000_35%)] opacity-50 dark:mix-blend-normal"
          aria-hidden
        >
          <Image
            src="/brand/city-hall-banner.png"
            alt=""
            fill
            sizes="34vw"
            className="object-cover object-[10%_100%]"
          />
        </div>

        {/* -- actions ------------------------------------------------------- */}
        <div className="relative z-10 mt-6 flex items-center justify-end gap-4">
          <EventLabel className="mr-2" />
          <button
            type="button"
            onClick={back}
            disabled={step === 0}
            className="border-border bg-card hover:bg-muted focus-visible:ring-ring h-13 w-36 rounded-xl border text-base font-semibold transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50"
          >
            Back
          </button>
          <button
            type="button"
            onClick={next}
            className="group bg-primary text-primary-foreground hover:bg-maroon-deep focus-visible:ring-ring flex h-13 w-56 items-center justify-center gap-2.5 rounded-xl text-base font-bold shadow-[0_8px_20px_-10px_rgb(92_15_35/0.7)] transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            {step === LAST ? "Get Started" : "Next"}
            <ArrowRightIcon size={20} strokeWidth={2.4} />
          </button>
        </div>
      </div>
    </section>
  );
}
