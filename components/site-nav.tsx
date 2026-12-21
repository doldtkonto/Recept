"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookIcon, HeartIcon, ListIcon, LogoutIcon, PenIcon } from "./icons";

const items = [
  { href: "/", label: "Recept", Icon: BookIcon },
  { href: "/favoriter", label: "Favoriter", Icon: HeartIcon },
  { href: "/inkopslista", label: "Inköpslista", Icon: ListIcon },
  { href: "/admin", label: "Admin", Icon: PenIcon },
] as const;

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/" || pathname.startsWith("/recept");
  return pathname === href || pathname.startsWith(`${href}/`);
}

function LogoutButton({ className, formClassName }: { className: string; formClassName?: string }) {
  return (
    <form action="/api/auth/logout" method="post" className={formClassName}>
      <button type="submit" className={className} aria-label="Logga ut" title="Logga ut">
        <LogoutIcon size={20} />
      </button>
    </form>
  );
}

export function SiteNav() {
  const pathname = usePathname();

  return (
    <>
      {/* Sidhuvud – alla skärmstorlekar */}
      <header className="border-b border-line/70">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-8 md:h-20">
          <Link href="/" className="font-serif text-[1.65rem] font-medium tracking-wide text-cream md:text-3xl">
            Min kokbok
          </Link>

          <nav aria-label="Huvudmeny" className="hidden items-center gap-9 md:flex">
            {items.map(({ href, label }) => {
              const active = isActive(pathname, href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`relative py-2 text-[0.8rem] uppercase tracking-[0.18em] transition-colors ${
                    active ? "text-cream" : "text-muted hover:text-cream"
                  }`}
                >
                  {label}
                  <span
                    className={`absolute inset-x-0 -bottom-0.5 h-px bg-brass transition-opacity ${active ? "opacity-100" : "opacity-0"}`}
                  />
                </Link>
              );
            })}
            <LogoutButton className="-mr-2 rounded-full p-2 text-muted transition-colors hover:text-brass" />
          </nav>

          <LogoutButton formClassName="md:hidden" className="-mr-2 rounded-full p-2 text-muted transition-colors hover:text-brass" />
        </div>
      </header>

      {/* Flikrad – mobil */}
      <nav
        aria-label="Huvudmeny"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line/80 bg-ink/92 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        <ul className="mx-auto grid max-w-md grid-cols-4">
          {items.map(({ href, label, Icon }) => {
            const active = isActive(pathname, href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`flex flex-col items-center gap-1 pb-2 pt-2.5 text-[0.68rem] tracking-wide transition-colors ${
                    active ? "text-brass" : "text-muted"
                  }`}
                >
                  <Icon size={23} />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
