import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      // Admin-formuläret skickar receptbilden via en Server Action.
      // Bilder får vara högst 8 MB (kontrolleras i lib/image.ts) + receptdata.
      bodySizeLimit: "10mb",
    },
  },
};

export default nextConfig;
