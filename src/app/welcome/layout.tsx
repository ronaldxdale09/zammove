import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Welcome",
  description:
    "Find the right jeepney, track it in real time, and help map Zamboanga City's routes.",
};

export default function WelcomeLayout({ children }: { children: React.ReactNode }) {
  return children;
}
