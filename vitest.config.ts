// Separat från vite.config.ts så att testerna inte laddar vinext/Workers-pluginen.
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    testTimeout: 60_000,
  },
});
