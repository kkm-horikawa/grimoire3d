import {
  appearanceCssRules,
  hasCustomBackground,
  resolveSurface,
  resolveTheme,
} from "../../cli/theme.js";
import { assetHref } from "./navigation";
import type { BackgroundConfig, ThemeName } from "./types";

interface AppearanceManifest {
  theme?: ThemeName;
  background?: BackgroundConfig;
}

const STYLE_ELEMENT_ID = "grimoire-appearance";

/**
 * Synchronize document theme attributes and custom background CSS variables
 * with the active site manifest.
 */
export function applySiteAppearance(manifest: AppearanceManifest): void {
  const root = document.documentElement;
  const theme = resolveTheme(manifest.theme);
  const customBg = hasCustomBackground(manifest);
  if (theme === "grimoire" && !customBg) {
    delete root.dataset.theme;
    delete root.dataset.surface;
    delete root.dataset.customBg;
    document.getElementById(STYLE_ELEMENT_ID)?.remove();
    return;
  }
  root.dataset.theme = theme;
  root.dataset.surface = resolveSurface(theme, manifest.background);
  if (customBg) root.dataset.customBg = "true";
  else delete root.dataset.customBg;

  const rules = appearanceCssRules(manifest, "./", assetHref);
  const existing = document.getElementById(STYLE_ELEMENT_ID);
  if (!rules) {
    existing?.remove();
    return;
  }
  const styleTag =
    existing instanceof HTMLStyleElement
      ? existing
      : document.createElement("style");
  styleTag.id = STYLE_ELEMENT_ID;
  styleTag.textContent = rules;
  if (!existing) document.head.append(styleTag);
}
