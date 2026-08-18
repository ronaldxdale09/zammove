import Link from "next/link";
import { ZamMoveLogo, VintaEdge } from "@/components/brand/vinta";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="bg-background text-foreground flex h-dvh flex-col overflow-y-auto">
      <VintaEdge className="h-1.5" />
      <div className="flex flex-1 flex-col justify-center px-6 py-10">
        <div className="mx-auto w-full max-w-sm">
          <Link href="/" className="mb-8 inline-block">
            <ZamMoveLogo className="text-foreground" />
          </Link>
          {children}
        </div>
      </div>
      <footer className="px-6 pb-8 text-center">
        <p className="text-muted-foreground text-[11px] leading-relaxed">
          ZamMove is a community project for Zamboanga City. Map data ©
          OpenStreetMap contributors.
        </p>
      </footer>
    </div>
  );
}
