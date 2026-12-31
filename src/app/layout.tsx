import type { Metadata } from "next";
import { HackMbitsPreloader } from "@/components/HackMbitsPreloader";
import { getSettingsMap } from "@/lib/repositories";
import "./globals.css";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSettingsMap().catch(() => ({} as Record<string, string>));
  const titleName = settings.event_name || "HACKMBITS";
  const org = settings.iedc_name || "IEDC MBITS";
  return {
    title: `${titleName} 2027 | ${org}`,
    description:
      settings.event_tagline ||
      "Where the night compiles. 13-hour overnight inter-college hackathon organised by IEDC MBITS.",
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600;700&family=Sora:wght@400;600;700;800&family=Space+Grotesk:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-[#020617] text-white antialiased selection:bg-[#00E5FF]/30 selection:text-white">
        <HackMbitsPreloader />
        {children}
      </body>
    </html>
  );
}
