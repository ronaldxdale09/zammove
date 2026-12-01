/**
 * First-run onboarding.
 *
 * Remembered per device: someone who has seen the welcome on this phone or
 * browser is not shown it again, signed in or not. Storage that throws
 * (private mode, blocked cookies) counts as "seen", so nobody gets trapped in
 * a loop of welcomes.
 */
const KEY = "zammove:onboarded";

export function hasOnboarded(): boolean {
  try {
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return true;
  }
}

export function markOnboarded(): void {
  try {
    window.localStorage.setItem(KEY, "1");
  } catch {
    // Nothing to remember it in; the welcome simply won't come back this visit.
  }
}
