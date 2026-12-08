import { readdir, readFile } from "node:fs/promises";
import { basename, dirname, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { mergeProcessCovs, type ProcessCov } from "@bcoe/v8-coverage";
import { test } from "@playwright/test";
import { createCoverageMap } from "@vitest/istanbul-lib-coverage";
import { createAsync, createContext } from "@vitest/istanbul-lib-report";
import { convert } from "ast-v8-to-istanbul";
import { parseAstAsync } from "vite";

const siteSources = resolve("src/site") + sep;

async function reportBrowserCoverage(runs: ProcessCov[]): Promise<void> {
  const coverageMap = createCoverageMap({});
  const assets = resolve("dist/site/assets");
  const files = new Set(await readdir(assets));
  for (const script of mergeProcessCovs(runs).result) {
    if (!URL.canParse(script.url)) continue;
    const url = new URL(script.url);
    if (url.hostname !== "127.0.0.1" || !url.pathname.startsWith("/assets/"))
      continue;
    const name = basename(url.pathname);
    // Some generated libraries ship only a compiled bundle.
    if (!files.has(`${name}.map`)) continue;
    const file = resolve(assets, name);
    const sourceMap = JSON.parse(await readFile(`${file}.map`, "utf8"));
    if (
      !sourceMap.sources.some((source: string) =>
        resolve(dirname(file), source).startsWith(siteSources)
      )
    )
      continue;
    const code = await readFile(file, "utf8");
    coverageMap.merge(
      await convert({
        ast: await parseAstAsync(code),
        code,
        sourceMap,
        coverage: { ...script, url: pathToFileURL(file).href },
        wrapperLength: 0,
      })
    );
  }
  coverageMap.filter((file) => file.startsWith(siteSources));
  if (!coverageMap.files().length)
    throw new Error("No site browser coverage collected");
  const context = createContext({
    dir: "coverage/reader-browser",
    coverageMap,
  });
  const lcov = await createAsync("lcovonly", { projectRoot: process.cwd() });
  lcov.execute(context);
}

if (process.env.GRIMOIRE_BROWSER_COVERAGE === "1") {
  const runs: ProcessCov[] = [];
  test.beforeEach(({ page }) =>
    page.coverage.startJSCoverage({ resetOnNavigation: false })
  );
  test.afterEach(async ({ page }) => {
    runs.push({ result: await page.coverage.stopJSCoverage() });
  });
  test.afterAll(() => reportBrowserCoverage(runs));
}
