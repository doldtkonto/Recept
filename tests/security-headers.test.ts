import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, createNonce } from "../lib/security-headers.ts";

describe("CSP", () => {
  it("nonce är slumpmässig och 128 bitar", () => {
    const a = createNonce(), b = createNonce();
    expect(a).not.toBe(b);
    expect(atob(a)).toHaveLength(16);
  });
  it("strikt policy utan unsafe-inline/unsafe-eval", () => {
    const csp = contentSecurityPolicy("abc", true);
    expect(csp).toContain("script-src 'self' 'nonce-abc'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'none'");
    expect(csp).toContain("img-src 'self' blob:");
    expect(csp).toContain("upgrade-insecure-requests");
    expect(csp).not.toMatch(/unsafe-inline|unsafe-eval|\*/);
  });
  it("upgrade-insecure-requests bara över https", () => {
    expect(contentSecurityPolicy("abc", false)).not.toContain("upgrade-insecure-requests");
  });
});
