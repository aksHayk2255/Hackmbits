"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Keeps server-rendered Admin Dashboard metrics synchronized with Supabase.
 * Refreshes whenever the browser tab regains focus and periodically while
 * visible so edits or deletions made directly in Supabase reflect live.
 */
export function AdminLiveSync({ intervalMs = 10_000 }: { intervalMs?: number }) {
  const router = useRouter();

  useEffect(() => {
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") {
        router.refresh();
      }
    };

    const onFocus = () => refreshIfVisible();
    const onVisibility = () => refreshIfVisible();

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    const timer = window.setInterval(refreshIfVisible, intervalMs);

    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearInterval(timer);
    };
  }, [router, intervalMs]);

  return null;
}
