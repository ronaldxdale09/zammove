"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { JeepneyGlyph, LoadingBayGlyph } from "@/components/map/jeepney-icon";
import { useAuth, type Role } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

/** The same two glyphs the map uses: a commuter waiting in a bay, and a unit. */
const ROLES: {
  value: Role;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    value: "commuter",
    label: "I ride",
    hint: "Plan trips, pin loading points",
    icon: LoadingBayGlyph,
  },
  {
    value: "driver",
    label: "I drive",
    hint: "Share your route while in service",
    icon: JeepneyGlyph,
  },
];

export function AuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
  const router = useRouter();
  const params = useSearchParams();
  const { signIn, signUp } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<Role>("commuter");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === "sign-in") await signIn(email, password);
      else await signUp({ email, password, name, role });
      router.replace(params.get("next") ?? (role === "driver" ? "/drive" : "/"));
    } catch (caught) {
      // Convex prefixes server errors with the function path; commuters don't
      // need to read that.
      setError(
        (caught as Error).message
          .replace(/^\[.*?\]\s*/, "")
          .replace(/^Uncaught Error:\s*/, "")
          .split("\n")[0],
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <h1 className="display-wide text-2xl leading-tight">
          {mode === "sign-in" ? "Welcome back" : "Join ZamMove"}
        </h1>
        <p className="text-muted-foreground mt-1.5 text-sm leading-relaxed">
          {mode === "sign-in"
            ? "Sign in to pin stops, confirm them, and drive."
            : "One account to map your city — and to share your route if you drive one."}
        </p>
      </div>

      {mode === "sign-up" && (
        <>
          <div>
            <Label htmlFor="name" className="eyebrow text-muted-foreground mb-1.5 block">
              Name
            </Label>
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              autoComplete="name"
              placeholder="What other commuters will see"
              className="border-input bg-card h-12 rounded-xl text-base"
            />
          </div>

          <fieldset>
            <legend className="eyebrow text-muted-foreground mb-1.5">
              I&apos;m here to
            </legend>
            <div className="grid grid-cols-2 gap-2">
              {ROLES.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setRole(option.value)}
                  aria-pressed={role === option.value}
                  className={cn(
                    "rounded-xl border p-3 text-left transition-colors",
                    role === option.value
                      ? "border-primary bg-primary/10"
                      : "border-border hover:border-foreground/30",
                  )}
                >
                  <span
                    className={cn(
                      "mb-2 grid h-8 w-9 place-items-center rounded-lg transition-colors",
                      role === option.value
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground",
                    )}
                  >
                    <option.icon
                      className={option.value === "driver" ? "w-6" : "h-4.5"}
                    />
                  </span>
                  <span className="block text-sm font-semibold">{option.label}</span>
                  <span className="text-muted-foreground mt-0.5 block text-[11px] leading-snug">
                    {option.hint}
                  </span>
                </button>
              ))}
            </div>
          </fieldset>
        </>
      )}

      <div>
        <Label htmlFor="email" className="eyebrow text-muted-foreground mb-1.5 block">
          Email
        </Label>
        <Input
          id="email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
          className="border-input bg-card h-12 rounded-xl text-base"
        />
      </div>

      <div>
        <Label htmlFor="password" className="eyebrow text-muted-foreground mb-1.5 block">
          Password
        </Label>
        <Input
          id="password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={8}
          autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
          className="border-input bg-card h-12 rounded-xl text-base"
        />
        {mode === "sign-up" && (
          <p className="text-muted-foreground mt-1.5 text-[11px]">
            At least 8 characters.
          </p>
        )}
      </div>

      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}

      <Button type="submit" disabled={busy} className="h-12 w-full rounded-xl text-base">
        {busy && <Loader2 className="size-4 animate-spin" />}
        {mode === "sign-in" ? "Sign in" : "Create account"}
      </Button>

      <p className="text-muted-foreground text-center text-sm">
        {mode === "sign-in" ? (
          <>
            No account yet?{" "}
            <Link href="/sign-up" className="text-primary font-semibold">
              Create one
            </Link>
          </>
        ) : (
          <>
            Already have one?{" "}
            <Link href="/sign-in" className="text-primary font-semibold">
              Sign in
            </Link>
          </>
        )}
      </p>
    </form>
  );
}
