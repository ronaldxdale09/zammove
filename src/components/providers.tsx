"use client";

import { Component, Fragment, type ReactNode } from "react";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import { ThemeProvider } from "next-themes";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";
import { AuthProvider } from "@/lib/auth-client";

const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;

if (!convexUrl) {
  throw new Error(
    "NEXT_PUBLIC_CONVEX_URL is not set. Run `npx convex dev` to create the deployment.",
  );
}

const convex = new ConvexReactClient(convexUrl);

const MISSING_FUNCTION = /Could not find public function/;
const MAX_AUTO_RETRIES = 8;

/**
 * Root queries (auth, map, nav) all throw when Convex's registry is empty for
 * a moment — typically mid-push. That used to take down RootLayout. Remount
 * until the functions are there again.
 */
class ConvexQueryBoundary extends Component<
  { children: ReactNode },
  { error: Error | null; generation: number; attempts: number }
> {
  state = { error: null as Error | null, generation: 0, attempts: 0 };
  retryTimer: ReturnType<typeof setTimeout> | undefined;

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    if (!MISSING_FUNCTION.test(error.message) || this.state.attempts >= MAX_AUTO_RETRIES) {
      return;
    }
    this.retryTimer = setTimeout(() => {
      this.setState((current) => ({
        error: null,
        generation: current.generation + 1,
        attempts: current.attempts + 1,
      }));
    }, Math.min(2000, 250 * 2 ** this.state.attempts));
  }

  componentWillUnmount() {
    if (this.retryTimer) clearTimeout(this.retryTimer);
  }

  retry = () => {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.setState((current) => ({
      error: null,
      generation: current.generation + 1,
      attempts: 0,
    }));
  };

  render() {
    if (this.state.error) {
      if (!MISSING_FUNCTION.test(this.state.error.message)) {
        throw this.state.error;
      }
      return (
        <div className="bg-background text-foreground fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 px-6 text-center">
          <p className="font-display text-lg tracking-tight">Waiting for the live network</p>
          <p className="text-muted-foreground max-w-xs text-sm">
            Can&apos;t reach jeepney data right now. This usually comes back on its own.
          </p>
          <Button type="button" variant="outline" onClick={this.retry}>
            Try again
          </Button>
        </div>
      );
    }
    return <Fragment key={this.state.generation}>{this.props.children}</Fragment>;
  }
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ConvexProvider client={convex}>
      {/* Light by default: most commuting happens outdoors in daylight. Dark
          stays available from the account screen for night shifts. */}
      <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} disableTransitionOnChange>
        <ConvexQueryBoundary>
          <AuthProvider>
            <TooltipProvider delayDuration={200}>
              {children}
              <Toaster position="top-center" richColors closeButton />
            </TooltipProvider>
          </AuthProvider>
        </ConvexQueryBoundary>
      </ThemeProvider>
    </ConvexProvider>
  );
}
