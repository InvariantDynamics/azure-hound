import type { Metadata } from "next";
import { Space_Grotesk, IBM_Plex_Mono } from "next/font/google";
import { TopNav } from "../components/nav";
import "./globals.css";

const displayFont = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-display",
});

const monoFont = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: "Threat Hound | Invariant Dynamics",
  description: "Provider-aware security posture, SRE health, and risk assessment with Azure as the baseline provider",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${displayFont.variable} ${monoFont.variable}`}>
        <div className="bg-grid" />
        <div className="bg-glow" />
        <TopNav />
        <div className="app-shell">
          <section className="page-content">{children}</section>
        </div>
      </body>
    </html>
  );
}
