import type { NextConfig } from "next";

// Säkerhetsrubriker för alla svar från appen.
const securityHeaders = [
  // Webbläsaren ska aldrig gissa filtyp (t.ex. tolka en "bild" som HTML).
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Sidan får inte visas inbäddad i en annan sajt (skydd mot clickjacking).
  // (Content-Security-Policy med nonce sätts per förfrågan i proxy.ts.)
  { key: "X-Frame-Options", value: "DENY" },
  // Skicka inte adresser vidare till andra sajter.
  { key: "Referrer-Policy", value: "same-origin" },
  // Kokboken behöver inga känsliga webbläsarfunktioner. (Filväljaren för bilder påverkas inte.)
  {
    key: "Permissions-Policy",
    value:
      "camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), hid=(), bluetooth=(), midi=(), display-capture=(), accelerometer=(), gyroscope=(), magnetometer=(), browsing-topics=()",
  },
  // Isolera sidan från andra sajter (inga popup-fönster, inga resurser från andra domäner).
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
  // Äldre Adobe-klienter (PDF/Flash) får inte läsa data från sajten.
  { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
  // Ingen förhandsuppslagning av DNS för länkar.
  { key: "X-DNS-Prefetch-Control", value: "off" },
  // Privat sajt – ska inte indexeras av sökmotorer.
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
  // Använd alltid https. På recept.skyddas.se ersätts värdet av zonens HSTS-inställning.
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      // Admin-formuläret skickar receptbilden via en Server Action.
      // Bilder får vara högst 8 MB (kontrolleras i lib/image.ts) + receptdata.
      bodySizeLimit: "10mb",
    },
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Receptbilder: strängare policy – bara bilden visas, inga skript eller inbäddningar.
      { source: "/bilder/:path*", headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; sandbox; frame-ancestors 'none'" }] },
    ];
  },
};

export default nextConfig;
