export type ThemeName = "grimoire" | "handbook";
export type SurfaceMode = "light" | "dark";
export type UiTone = "classic" | "docs";
export type CoverFit = "full" | "panel" | "inset";
export type BackgroundPreset = "studio-light" | "slate-dark" | "warm-desk";

export interface BackgroundSettings {
  preset?: BackgroundPreset;
  surface?: SurfaceMode;
  color?: string;
  image?: string;
  shelfImage?: string;
  readerImage?: string;
}

export interface UiSettings {
  tone?: UiTone;
}

export const THEME_NAMES: readonly ThemeName[];
export const SURFACE_MODES: readonly SurfaceMode[];
export const UI_TONES: readonly UiTone[];
export const COVER_FITS: readonly CoverFit[];
export const BACKGROUND_PRESETS: Readonly<
  Record<BackgroundPreset, { surface: SurfaceMode; color: string }>
>;

export function isHexColor(value: unknown): value is string;
export function isSafeCssColor(value: unknown): value is string;
export function resolveTheme(theme?: string): ThemeName;
export function resolveTone(theme?: string, ui?: UiSettings): UiTone;
export function resolveSurface(
  theme?: string,
  background?: BackgroundSettings
): SurfaceMode;
export function resolveBackgroundColor(
  theme?: string,
  background?: BackgroundSettings
): string | undefined;
export function hasCustomBackground(manifest?: {
  theme?: string;
  background?: BackgroundSettings;
}): boolean;
export function appearanceCssRules(
  manifest?: {
    theme?: string;
    background?: BackgroundSettings;
  },
  prefix?: string,
  resolveHref?: (path: string) => string
): string;
export function appearanceStyleTag(
  manifest?: {
    theme?: string;
    background?: BackgroundSettings;
  },
  prefix?: string
): string;
export function themeHtmlAttributes(manifest?: {
  locale?: string;
  theme?: string;
  background?: BackgroundSettings;
}): string;
export function shouldCopyTemplateAsset(
  relativePath: string,
  theme?: ThemeName | string
): boolean;
