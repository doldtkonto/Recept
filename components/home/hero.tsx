// Startsidans hero: riktiga HTML-element (rubrik, text och sökning) ovanpå en dekorativ bild.
// Bilden paketeras av Vite (offentlig, som typsnitten) och finns i flera storlekar och en egen
// beskärning för mobil. Kontrasten säkras av toningarna över bilden.
import hero960 from "@/app/images/hero-960.webp";
import hero1440 from "@/app/images/hero-1440.webp";
import hero1920 from "@/app/images/hero-1920.webp";
import hero2560 from "@/app/images/hero-2560.webp";
import heroMobile480 from "@/app/images/hero-mobil-480.webp";
import heroMobile768 from "@/app/images/hero-mobil-768.webp";
import heroMobile1080 from "@/app/images/hero-mobil-1080.webp";

type ImageImport = string | { src: string };
const url = (image: ImageImport) => (typeof image === "string" ? image : image.src);
const srcSet = (images: [ImageImport, number][]) => images.map(([image, w]) => `${url(image)} ${w}w`).join(", ");

export function Hero({ children }: { children?: React.ReactNode }) {
  return (
    <section aria-labelledby="hero-title" className="relative left-1/2 -mt-8 w-screen -translate-x-1/2 overflow-hidden md:-mt-12">
      <div className="relative aspect-[5/4] w-full sm:aspect-[16/10] md:absolute md:inset-y-0 md:right-0 md:aspect-auto lg:w-[76%]">
        <picture>
          <source
            media="(max-width: 767px)"
            type="image/webp"
            width={1080}
            height={864}
            sizes="100vw"
            srcSet={srcSet([[heroMobile480, 480], [heroMobile768, 768], [heroMobile1080, 1080]])}
          />
          <img
            src={url(hero1920)}
            srcSet={srcSet([[hero960, 960], [hero1440, 1440], [hero1920, 1920], [hero2560, 2560]])}
            sizes="(min-width: 1024px) 76vw, 100vw"
            width={2560}
            height={1119}
            alt=""
            fetchPriority="high"
            loading="eager"
            decoding="async"
            className="h-full w-full object-cover object-center md:object-[8%_50%] lg:object-[18%_50%]"
          />
        </picture>
        {/* Toningar mot bakgrunden: nedåt på mobil, åt vänster och nedåt från surfplatta. */}
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-ink from-5% via-ink/45 via-40% to-ink/5 md:from-0% md:via-transparent md:to-transparent" />
        <div aria-hidden="true" className="absolute inset-0 hidden bg-gradient-to-r from-ink from-20% via-ink/90 via-50% to-ink/0 md:block lg:from-0% lg:via-ink/85 lg:via-35%" />
        <div aria-hidden="true" className="absolute inset-x-0 top-0 hidden h-24 bg-gradient-to-b from-ink/70 to-transparent md:block" />
      </div>

      <div className="relative mx-auto -mt-8 max-w-6xl px-5 pb-4 sm:-mt-16 sm:px-8 md:mt-0 md:flex md:min-h-[600px] md:items-center md:py-20 lg:min-h-[660px]">
        <div className="max-w-xl">
          <p className="flex items-center gap-4 text-[0.72rem] font-medium uppercase tracking-[0.32em] text-brass">
            <span aria-hidden="true" className="h-px w-10 bg-brass/60" />
            Min matlagning
          </p>
          <h1 id="hero-title" className="mt-5 font-serif text-[2.9rem] font-medium leading-[1.02] text-cream sm:text-6xl lg:text-[5.4rem]">
            Vad blir det för gott idag?
          </h1>
          <p className="mt-5 max-w-md text-base leading-relaxed text-cream/85 md:text-lg">
            Hitta inspiration bland dina favoriter och upptäck något gott att laga.
          </p>
          {children ? (
            <div className="mt-8 space-y-5 md:mt-10 [&_input]:border-brass/60 [&_input]:bg-ink/55 [&_input]:py-4 [&_input]:placeholder:text-muted">
              {children}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
