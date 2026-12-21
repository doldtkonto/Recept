// Säkerhetsrelaterade headers som byggs per förfrågan (CSP med nonce).
// Statiska headers för alla svar finns i next.config.ts.

/** Ny slumpmässig nonce (128 bitar) per förfrågan. */
export function createNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

/**
 * Strikt Content-Security-Policy. Inbäddade skript (vinext/React) tillåts bara med nonce.
 * blob: behövs för förhandsvisning av vald bild i admin-formuläret.
 */
export function contentSecurityPolicy(nonce: string, https: boolean): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'`,
    "style-src 'self'",
    "img-src 'self' blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "object-src 'none'",
    "worker-src 'none'",
    "manifest-src 'self'",
    ...(https ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}
