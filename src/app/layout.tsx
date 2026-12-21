import type { Metadata } from "next";
import { getSettingsMap } from "@/lib/repositories";
import "./globals.css";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSettingsMap();
  return {
    title: `${settings.event_name} | ${settings.iedc_name}`,
    description: settings.event_tagline || settings.event_description,
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans antialiased">{children}</body>
    </html>
  );
}
