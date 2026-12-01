"use client";

/**
 * Client half of ZamMove's own authentication.
 *
 * The session token lives in localStorage and is passed explicitly to every
 * protected Convex function. That keeps Convex's reactive queries working the
 * same way they do for public data: revoke a session and every open screen
 * updates on its own.
 */
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
} from "react";
import { useAction, useMutation, useQuery_experimental } from "convex/react";
import { api } from "@convex/_generated/api";

const TOKEN_KEY = "zammove.session";

export type Role = "commuter" | "driver" | "admin";

export type SessionUser = {
  _id: string;
  email: string;
  name: string;
  role: Role;
  points: number;
  createdAt: number;
};

type AuthValue = {
  token: string | null;
  user: SessionUser | null;
  /** Distinguishes "signed out" from "we don't know yet". */
  status: "loading" | "authenticated" | "anonymous";
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (input: {
    email: string;
    password: string;
    name: string;
    role?: Role;
  }) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

/* The stored session is external state, so React subscribes to it rather than
   copying it into a state variable on mount. This also gives cross-tab sign-out
   for free: writing the key in one tab re-renders every other one. */
const listeners = new Set<() => void>();

function subscribe(onChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === TOKEN_KEY) onChange();
  };
  window.addEventListener("storage", onStorage);
  listeners.add(onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    listeners.delete(onChange);
  };
}

const readToken = () => window.localStorage.getItem(TOKEN_KEY);
/** On the server there is no session; the client re-reads on hydration. */
const readTokenOnServer = () => null;

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const token = useSyncExternalStore(subscribe, readToken, readTokenOnServer);
  const restored = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );

  // Object-form query so a Convex "function not found" blip (empty registry
  // during a push) becomes an error status instead of crashing RootLayout.
  const session = useQuery_experimental({
    query: api.auth.me,
    args: restored ? { token } : "skip",
  });
  const user =
    session.status === "success" ? ((session.data as SessionUser | null) ?? null) : null;
  const signInAction = useAction(api.auth.signIn);
  const signUpAction = useAction(api.auth.signUp);
  const signOutMutation = useMutation(api.auth.signOut);

  const persist = useCallback((next: string | null) => {
    if (next) window.localStorage.setItem(TOKEN_KEY, next);
    else window.localStorage.removeItem(TOKEN_KEY);
    // `storage` events don't fire in the tab that wrote them.
    for (const notify of listeners) notify();
  }, []);

  const value = useMemo<AuthValue>(
    () => ({
      token,
      user,
      status:
        !restored || session.status === "pending"
          ? "loading"
          : user
            ? "authenticated"
            : "anonymous",
      signIn: async (email, password) => {
        const { token: next } = await signInAction({ email, password });
        persist(next);
      },
      signUp: async (input) => {
        const { token: next } = await signUpAction(input);
        persist(next);
      },
      signOut: async () => {
        const current = token;
        persist(null);
        if (current) await signOutMutation({ token: current }).catch(() => {});
      },
    }),
    [token, user, restored, session.status, persist, signInAction, signUpAction, signOutMutation],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside <AuthProvider>.");
  return context;
}

/** Convenience for the many queries that take an optional token argument. */
export function useAuthArgs(): { token: string | null } {
  const { token } = useAuth();
  return { token };
}
