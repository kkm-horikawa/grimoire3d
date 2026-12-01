export const THEME_NAMES = ["grimoire", "handbook"];
export const SURFACE_MODES = ["light", "dark"];
export const UI_TONES = ["classic", "docs"];
export const COVER_FITS = ["full", "panel", "inset"];

export const BACKGROUND_PRESETS = {
  "studio-light": { surface: "light", color: "#f4f5f7" },
  "slate-dark": { surface: "dark", color: "#141923" },
  "warm-desk": { surface: "light", color: "#efece6" },
};

const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const SAFE_CSS_COLOR =
  /^(?:#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})|rgba?\([^;{}<>]{1,64}\)|hsla?\([^;{}<>]{1,64}\)|[a-z]{1,24})$/i;

/** @param {unknown} value */
export function isHexColor(value) {
  return typeof value === "string" && HEX_COLOR.test(value.trim());
}

/** @param {unknown} value */
export function isSafeCssColor(value) {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed || /url\(|var\(|expression|;|[{}<>]/i.test(trimmed)) {
    return false;
  }
  return SAFE_CSS_COLOR.test(trimmed);
}

/** @param {string} [theme] */
export function resolveTheme(theme) {
  return theme === "handbook" ? "handbook" : "grimoire";
}

/** @param {string} [theme] @param {{ tone?: string }} [ui] */
export function resolveTone(theme, ui) {
  if (ui?.tone === "classic" || ui?.tone === "docs") return ui.tone;
  return resolveTheme(theme) === "handbook" ? "docs" : "classic";
}

/** @param {string} [theme] @param {{ preset?: string; surface?: string }} [background] */
export function resolveSurface(theme, background) {
  if (background?.surface === "light" || background?.surface === "dark") {
    return background.surface;
  }
  if (
    background?.preset &&
    Object.hasOwn(BACKGROUND_PRESETS, background.preset)
  ) {
    return BACKGROUND_PRESETS[background.preset].surface;
  }
  return resolveTheme(theme) === "handbook" ? "light" : "dark";
}

/**
 * Resolve the effective base background color for the active theme/background config.
 * @param {string} [theme]
 * @param {{ preset?: string; surface?: string; color?: string }} [background]
 */
export function resolveBackgroundColor(theme, background) {
  if (background?.color && isSafeCssColor(background.color)) {
    return background.color.trim();
  }
  if (
    background?.preset &&
    Object.hasOwn(BACKGROUND_PRESETS, background.preset)
  ) {
    return BACKGROUND_PRESETS[background.preset].color;
  }
  if (resolveTheme(theme) === "handbook") {
    return resolveSurface(theme, background) === "dark" ? "#141923" : "#f4f5f7";
  }
  return undefined;
}

/** @param {{ theme?: string; background?: object }} [manifest] */
export function hasCustomBackground(manifest) {
  const bg = manifest?.background;
  if (!bg) return false;
  return Boolean(
    bg.preset ||
      bg.surface ||
      bg.color ||
      bg.image ||
      bg.shelfImage ||
      bg.readerImage
  );
}

/** @param {string} value */
function escapeCssString(value) {
  return value
    .replaceAll("\\", "\\\\")
    .replaceAll('"', '\\"')
    .replaceAll("<", "")
    .replaceAll(">", "")
    .replace(/[\r\n]/g, "");
}

/**
 * @param {string | undefined} raw
 * @param {string} prefix
 * @param {(path: string) => string} [resolveHref]
 */
function resolveCssImageValue(raw, prefix, resolveHref) {
  if (!raw) return undefined;
  const href = resolveHref
    ? resolveHref(raw)
    : raw.startsWith("./")
      ? `${prefix}${raw.slice(2)}`
      : raw;
  return `url("${escapeCssString(href)}")`;
}

/**
 * Build CSS variable declarations defining surface colors and custom background images.
 * @param {{ theme?: string; background?: { preset?: string; surface?: string; color?: string; image?: string; shelfImage?: string; readerImage?: string } }} [manifest]
 * @param {string} [prefix]
 * @param {(path: string) => string} [resolveHref]
 */
export function appearanceCssRules(manifest, prefix = "./", resolveHref) {
  const bg = manifest?.background;
  const declarations = [];
  const color = resolveBackgroundColor(manifest?.theme, bg);
  if (color) declarations.push(`--site-bg-color:${color}`);
  const shared = resolveCssImageValue(bg?.image, prefix, resolveHref);
  if (shared) declarations.push(`--site-bg-image:${shared}`);
  const shelf = resolveCssImageValue(bg?.shelfImage, prefix, resolveHref);
  if (shelf) declarations.push(`--shelf-bg-image:${shelf}`);
  const reader = resolveCssImageValue(bg?.readerImage, prefix, resolveHref);
  if (reader) declarations.push(`--reader-bg-image:${reader}`);
  if (!declarations.length) return "";
  return `:root{${declarations.join(";")}}`;
}

/**
 * Build an inline style tag containing site appearance variables when non-default.
 * @param {Parameters<typeof appearanceCssRules>[0]} [manifest]
 * @param {string} [prefix]
 */
export function appearanceStyleTag(manifest, prefix = "./") {
  const rules = appearanceCssRules(manifest, prefix);
  return rules ? `<style id="grimoire-appearance">${rules}</style>` : "";
}

/**
 * Format root `<html>` attributes while keeping legacy default HTML unchanged.
 * @param {{ locale?: string; theme?: string; background?: object }} [manifest]
 */
export function themeHtmlAttributes(manifest) {
  const locale = manifest?.locale ?? "en";
  const theme = resolveTheme(manifest?.theme);
  const customBg = hasCustomBackground(manifest);
  if (theme === "grimoire" && !customBg) return `lang="${locale}"`;
  const surface = resolveSurface(theme, manifest?.background);
  const bgAttr = customBg ? ' data-custom-bg="true"' : "";
  return `lang="${locale}" data-theme="${theme}" data-surface="${surface}"${bgAttr}`;
}

const HANDBOOK_ONLY_ASSET =
  /^(?:open-handbook-|resting-handbook-|cover-handbook-plate(?:-mobile)?-|hall-spine-handbook-|shelf-ledge-handbook(?:-dark)?-).+\.(?:glb|avif|webp)$/;
const GRIMOIRE_ONLY_ASSET =
  /^(?:open-(?!handbook-)|resting-(?!handbook-)|cover-(?!handbook-)|hall-spine-(?!handbook-)|alcove-|catalog-|mobile-cabinet(?:-sm)?-|mobile-paper(?:-sm)?-|search-stage(?:-mobile)?-|shelf-plate-|shelf-screw-|hall-alcove(?:-mobile(?:-sm)?)?-).+\.(?:glb|avif|webp)$/;

/**
 * Determine whether a built template file relative path (POSIX) should be copied for `theme`.
 * @param {string} relativePath
 * @param {string} [theme]
 */
export function shouldCopyTemplateAsset(relativePath, theme) {
  const clean = relativePath.replace(/\\/g, "/").replace(/^\.\//, "");
  if (!clean.startsWith("assets/")) return true;
  const filename = clean.slice("assets/".length);
  const resolved = resolveTheme(theme);
  if (resolved === "handbook") return !GRIMOIRE_ONLY_ASSET.test(filename);
  return !HANDBOOK_ONLY_ASSET.test(filename);
}
