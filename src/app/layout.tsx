import type { Metadata, Viewport } from "next";
import { Archivo, Instrument_Sans } from "next/font/google";
import { Providers } from "@/components/providers";
import "./globals.css";

/** Display: wide, heavy, signboard-like — the way a route is painted on glass. */
const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  axes: ["wdth"],
  display: "swap",
});

const instrumentSans = Instrument_Sans({
  variable: "--font-instrument-sans",
  subsets: ["latin"],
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
  themeColor: "#072a33",
  width: "device-width",
  initialScale: 1,
  // The map fills the screen; letting it pinch-zoom the page as well is chaos.
  maximumScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${archivo.variable} ${instrumentSans.variable} h-full antialiased`}
    >
      <body className="bg-background text-foreground h-full overflow-hidden">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
