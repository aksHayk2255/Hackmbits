import { NeonNavbar } from "./NeonNavbar";
import { NeonFooter } from "./NeonFooter";
import { fetchPublicSsrData } from "@/lib/public-ssr";

export async function PublicShell({ children }: { children: React.ReactNode }) {
  const { settings } = await fetchPublicSsrData();

  return (
    <div className="flex min-h-screen flex-col bg-[#020617] text-white">
      <NeonNavbar />

      <main className="relative flex-1 nm-grid-bg py-8 sm:py-12">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 left-1/4 h-72 w-72 rounded-full bg-[#0057FF]/15 blur-[110px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-10 right-1/4 h-64 w-64 rounded-full bg-[#00E5FF]/10 blur-[110px]"
        />
        <div className="relative mx-auto w-full max-w-6xl px-4 sm:px-6">
          <div className="overflow-hidden rounded-3xl bg-slate-50 text-slate-900 shadow-[0_0_60px_rgba(0,87,255,0.18)] ring-1 ring-[#00E5FF]/25">
            {children}
          </div>
        </div>
      </main>

      <NeonFooter settings={settings} />
    </div>
  );
}
