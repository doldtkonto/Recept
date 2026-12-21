import type { NextConfig } from "next";

// Säkerhetsrubriker för alla svar från appen.
const securityHeaders = [
  // Webbläsaren ska aldrig gissa filtyp (t.ex. tolka en "bild" som HTML).
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Sidan får inte visas inbäddad i en annan sajt (skydd mot clickjacking).
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  // Skicka inte adresser vidare till andra sajter.
  { key: "Referrer-Policy", value: "same-origin" },
  // Kokboken behöver ingen kamera, mikrofon eller position.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  // Privat sajt – ska inte indexeras av sökmotorer.
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
  // Använd alltid https (verkar bara när sajten nås över https, dvs. i produktion).
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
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
