"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Håller sidan aktuell när andra enheter ändrar något: hämtar sidans data på nytt när
 * appen/fliken visas igen, när nätet kommer tillbaka och vid bakåt/framåt i webbläsaren
 * (som annars visar sidan så som den såg ut när man lämnade den).
 * Det man håller på att skriva i ett formulär påverkas inte.
 */
export function LiveRefresh() {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible" && navigator.onLine) router.refresh();
    };
    // Låt routern först visa sidan från historiken, hämta sedan aktuell data.
    const onHistory = () => window.setTimeout(refresh, 0);
    const onPageShow = (e: PageTransitionEvent) => e.persisted && refresh();
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    window.addEventListener("popstate", onHistory);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
      window.removeEventListener("popstate", onHistory);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [router]);
  return null;
}
