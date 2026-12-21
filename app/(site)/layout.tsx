import { LiveRefresh } from "@/components/live-refresh";
import { SiteNav } from "@/components/site-nav";

// Alla sidor visar aktuell data ur databasen och får aldrig återanvändas från en cache.
// Utan detta klassar vinext sidor som bara läser D1 som statiska, och webbläsaren visar
// då förhämtade, inaktuella versioner (upp till 5 minuter) när man navigerar i appen –
// t.ex. ett recept som just ändrats på en annan enhet.
export const dynamic = "force-dynamic";

export default function SiteLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <SiteNav />
      <LiveRefresh />
      {/* Utrymme i botten för flikraden i mobilen */}
      <main className="mx-auto max-w-6xl px-5 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-8 sm:px-8 md:pb-20 md:pt-12">
        {children}
      </main>
    </>
  );
}
