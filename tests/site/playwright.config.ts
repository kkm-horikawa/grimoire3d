import { defineConfig } from "@playwright/test";

export default defineConfig({
  testMatch: "book-reader-page-turn.browser.ts",
  outputDir: "../../node_modules/.cache/grimoire-browser-tests",
  use: {
    baseURL: "http://127.0.0.1:43117",
    channel: process.env.GRIMOIRE_TEST_CHROME ? "chrome" : undefined,
  },
  webServer: [
    {
      command:
        "npx vite preview --host 127.0.0.1 --outDir dist-site --port 43117 --strictPort",
      url: "http://127.0.0.1:43117",
      cwd: "../..",
    },
    {
      command: "node cli/cli.js serve --port 43118",
      url: "http://127.0.0.1:43118",
      cwd: "../..",
    },
  ],
});
