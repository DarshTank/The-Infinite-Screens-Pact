import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Bodoni_Moda, Inter, JetBrains_Mono } from "next/font/google";
import type { ReactNode } from "react";
import { FilmGrain } from "@/components/cinema/FilmGrain";
import { ServiceWorker } from "@/components/shell/ServiceWorker";
import { APP_FULL_NAME } from "@/config/pact";
import { SessionProvider } from "@/lib/session";
import "./globals.css";

const bodoni = Bodoni_Moda({ subsets: ["latin"], variable: "--font-bodoni", display: "swap" });
const barlow = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["500", "600"],
  variable: "--font-barlow",
  display: "swap",
});
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
// Timecodes only (Booth); not needed for the first paint of the lobby.
const mono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  title: { default: APP_FULL_NAME, template: `%s · Screens Pact` },
  description: "A private projection booth for two.",
  applicationName: "Screens Pact",
  robots: { index: false, follow: false },
  icons: {
    icon: [
      { url: "/brand/mark-small.svg", type: "image/svg+xml" },
      { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: "/icons/apple-touch-icon.png",
  },
  appleWebApp: { capable: true, title: "Screens Pact", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#0A0A0B",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${bodoni.variable} ${barlow.variable} ${inter.variable} ${mono.variable}`}
    >
      <body className="min-h-dvh antialiased">
        <SessionProvider>{children}</SessionProvider>
        <div aria-hidden className="vignette" />
        <FilmGrain />
        <ServiceWorker />
      </body>
    </html>
  );
}
