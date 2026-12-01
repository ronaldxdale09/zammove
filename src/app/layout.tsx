import type { Metadata, Viewport } from "next";
import { Figtree } from "next/font/google";
import { Providers } from "@/components/providers";
import "./globals.css";

/** One rounded geometric family, bold for headings, the way the city's signs read. */
const figtree = Figtree({
  variable: "--font-figtree",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800", "900"],
  display: "swap",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "ZamMove — know which jeepney to take",
    template: "%s · ZamMove",
  },
  description:
    "Enter where you are and where you're going. ZamMove tells you which jeepney to ride in Zamboanga City, where to board, what it costs, and how long until the next one arrives.",
  applicationName: "ZamMove",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "ZamMove", statusBarStyle: "black-translucent" },
  keywords: ["Zamboanga", "jeepney", "public transport", "commute", "route map", "Chavacano"],
  openGraph: {
    title: "ZamMove — know which jeepney to take",
    description:
      "Routes, loading points and live arrivals for Zamboanga City's jeepneys, mapped by the people who ride them.",
    locale: "en_PH",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#7d1631",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${figtree.variable} h-full antialiased`}
    >
      <body className="bg-background text-foreground h-full overflow-hidden">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
