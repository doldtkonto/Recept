import { SiteNav } from "@/components/site-nav";

export default function SiteLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <SiteNav />
      {/* Utrymme i botten för flikraden i mobilen */}
      <main className="mx-auto max-w-6xl px-5 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-8 sm:px-8 md:pb-20 md:pt-12">
        {children}
      </main>
    </>
  );
}
