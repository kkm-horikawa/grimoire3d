import { cp, realpath, stat } from "node:fs/promises";
import { extname, isAbsolute, posix, relative, resolve, sep } from "node:path";
import { shouldCopyTemplateAsset } from "./theme.js";

export async function copyTemplateForTheme(templateDir, destination, theme) {
  await cp(templateDir, destination, {
    recursive: true,
    filter: (source) => {
      const rel = relative(templateDir, source);
      return !rel || shouldCopyTemplateAsset(rel, theme);
    },
  });
}

const IMAGE_EXTENSIONS = new Set([
  ".avif",
  ".gif",
  ".jpeg",
  ".jpg",
  ".png",
  ".svg",
  ".webp",
]);

function inside(parent, path) {
  const fromParent = relative(parent, path);
  return (
    fromParent !== ".." &&
    !fromParent.startsWith(`..${sep}`) &&
    !isAbsolute(fromParent)
  );
}

function absoluteWebUrl(value) {
  try {
    const url = new URL(value);
    if (
      ["http:", "https:"].includes(url.protocol) &&
      !url.username &&
      !url.password
    )
      return url;
  } catch {}
  return undefined;
}

function encodePath(path) {
  return path.split("/").map(encodeURIComponent).join("/");
}

/**
 * Resolve local project/docs paths inside `background` into site `./content/_background/...` assets.
 * @param {string} cwd
 * @param {string | undefined} docs
 * @param {import("./theme.js").BackgroundSettings | undefined} background
 * @param {Map<string, string>} assets
 */
export async function resolveBackgroundAssets(cwd, docs, background, assets) {
  if (!background) return undefined;
  const hasImages =
    background.image || background.shelfImage || background.readerImage;
  if (!hasImages) return background;
  const rootReal = await realpath(cwd);
  const next = { ...background };
  for (const key of ["image", "shelfImage", "readerImage"]) {
    const raw = background[key];
    if (!raw) continue;
    const remote = absoluteWebUrl(raw);
    if (remote) {
      next[key] = remote.href;
      continue;
    }
    if (raw.startsWith("/") && !raw.startsWith("//")) {
      next[key] = raw;
      continue;
    }
    if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(raw)) {
      throw new Error(
        `grimoire.yml: background.${key} "${raw}" must be a local file or HTTP(S) URL.`
      );
    }
    const cleanPath = raw.split(/[?#]/, 1)[0];
    const extension = extname(cleanPath).toLowerCase();
    if (!IMAGE_EXTENSIONS.has(extension)) {
      throw new Error(
        `grimoire.yml: background.${key} "${raw}" must point to an AVIF, GIF, JPEG, PNG, SVG, or WebP file.`
      );
    }
    const candidates = [resolve(rootReal, cleanPath)];
    if (docs) candidates.push(resolve(docs, cleanPath));
    let resolvedFile;
    for (const candidate of candidates) {
      let real;
      try {
        real = await realpath(candidate);
      } catch (error) {
        if (["ENOENT", "ENOTDIR"].includes(error.code)) continue;
        throw error;
      }
      if (inside(rootReal, real) && (await stat(real)).isFile()) {
        resolvedFile = real;
        break;
      }
    }
    if (!resolvedFile) {
      throw new Error(
        `grimoire.yml: background.${key} "${raw}" must be a readable local image inside the project directory.`
      );
    }
    const safeRel = relative(rootReal, resolvedFile)
      .split(sep)
      .filter((segment) => segment && segment !== "." && segment !== "..")
      .join("/");
    const assetKey = posix.join("_background", safeRel);
    assets.set(assetKey, resolvedFile);
    next[key] = `./content/${encodePath(assetKey)}`;
  }
  return next;
}
