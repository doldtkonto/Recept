"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { SearchSync, linkClickSearchQuery, searchQueryAt } from "@/lib/form-sync";
import { SearchIcon } from "./icons";

/** Sökfält som filtrerar medan man skriver (och fungerar som vanligt formulär utan JavaScript). */
export function SearchField({ initialQuery, category }: { initialQuery: string; category?: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [value, setValue] = useState(initialQuery);
  const [pending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  /** Vilka sökningar som är rutans egna (se SearchSync i lib/form-sync.ts). */
  const sync = useRef<SearchSync | null>(null);
  sync.current ??= new SearchSync();

  useEffect(() => () => clearTimeout(timer.current), []);

  // Verklig navigering – Bakåt/Framåt och länkar som stannar på sidan – visas i rutan direkt.
  // En sökning som väntar på att skickas avbryts, så att den inte tar tillbaka navigeringen.
  useEffect(() => {
    function show(query: string | null) {
      if (query === null) return;
      sync.current!.navigated(query);
      clearTimeout(timer.current);
      setValue(query);
    }
    const page = window.location.href;
    function onPopState() {
      show(searchQueryAt(window.location.href, page));
    }
    function onClick(e: MouseEvent) {
      const a = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (!(a instanceof HTMLAnchorElement)) return;
      const modified = e.metaKey || e.ctrlKey || e.shiftKey || e.altKey;
      show(linkClickSearchQuery({ href: a.href, target: a.target, download: a.hasAttribute("download"), button: e.button, modified }, window.location.href));
    }
    window.addEventListener("popstate", onPopState);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("popstate", onPopState);
      document.removeEventListener("click", onClick, true);
    };
  }, []);

  // Adressens sökning ändrades. Egna sökningar och redan visade navigeringar känns igen och skriver
  // aldrig över rutan, i vilken ordning svaren än kommer. Bara en okänd ändring tas över.
  useEffect(() => {
    if (!sync.current!.urlChanged(initialQuery)) return;
    clearTimeout(timer.current);
    setValue(initialQuery);
  }, [initialQuery]);

  function navigate(query: string) {
    sync.current!.sent(query.trim());
    const params = new URLSearchParams(searchParams.toString());
    if (query.trim()) params.set("q", query.trim());
    else params.delete("q");
    const qs = params.toString();
    startTransition(() => router.replace(qs ? `/?${qs}` : "/", { scroll: false }));
  }

  function onChange(next: string) {
    setValue(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => navigate(next), 250);
  }

  return (
    <form
      role="search"
      action="/"
      onSubmit={(e) => {
        e.preventDefault();
        clearTimeout(timer.current);
        navigate(value);
      }}
      className="relative"
    >
      <label htmlFor="search" className="sr-only">
        Sök recept
      </label>
      <span className={`pointer-events-none absolute left-5 top-1/2 -translate-y-1/2 transition-colors ${pending ? "text-brass" : "text-muted"}`}>
        <SearchIcon size={19} />
      </span>
      <input
        id="search"
        name="q"
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Sök recept eller ingrediens"
        autoComplete="off"
        enterKeyHint="search"
        className="block w-full rounded-full border border-line bg-panel py-3.5 pl-13 pr-5 text-base text-cream outline-none transition-colors placeholder:text-muted/70 focus:border-brass/70 [&::-webkit-search-cancel-button]:hidden"
      />
      {category ? <input type="hidden" name="kategori" value={category} /> : null}
      {value ? (
        <button
          type="button"
          onClick={() => {
            clearTimeout(timer.current);
            setValue("");
            navigate("");
          }}
          className="absolute right-1.5 top-1/2 flex h-11 -translate-y-1/2 items-center rounded-full px-4 text-xs uppercase tracking-[0.15em] text-muted hover:text-cream"
        >
          Rensa
        </button>
      ) : null}
    </form>
  );
}
