/// <reference types="vite/client" />
import type { CSSProperties } from "react";
import {
  coverOptions,
  selectCover,
  spineColorFor,
} from "../../cli/cover-options.js";
import type { ThemeName } from "../../cli/theme.js";

// Visible cover bounds in each 600 × 760 shelf image, excluding transparent padding.
const art = {
  red: {
    src: new URL("./art/cover-red.avif", import.meta.url).href,
    compact: new URL("./art/cover-red-mobile.avif", import.meta.url).href,
    opaqueBounds: [40, 29, 531, 689],
  },
  blue: {
    src: new URL("./art/cover-blue.avif", import.meta.url).href,
    compact: new URL("./art/cover-blue-mobile.avif", import.meta.url).href,
    opaqueBounds: [8, 4, 582, 715],
  },
  green: {
    src: new URL("./art/cover-green.avif", import.meta.url).href,
    compact: new URL("./art/cover-green-mobile.avif", import.meta.url).href,
    opaqueBounds: [49, 42, 507, 637],
  },
} as const;
const spineArt = {
  red: new URL("./art/hall-spine-red.webp", import.meta.url).href,
  blue: new URL("./art/hall-spine-blue.webp", import.meta.url).href,
  green: new URL("./art/hall-spine-green.webp", import.meta.url).href,
} as const;

const handbookPlate = {
  src: new URL("./art/cover-handbook-plate.avif", import.meta.url).href,
  compact: new URL("./art/cover-handbook-plate-mobile.avif", import.meta.url)
    .href,
  opaqueBounds: [28, 15, 548, 722] as const,
};
const handbookSpine = new URL("./art/hall-spine-handbook.webp", import.meta.url)
  .href;

export const hallAlcoveArt = {
  desktop: new URL("./art/hall-alcove.webp", import.meta.url).href,
  mobile: new URL("./art/hall-alcove-mobile.webp", import.meta.url).href,
  mobileSm: new URL("./art/hall-alcove-mobile-sm.webp", import.meta.url).href,
} as const;

export type BindingColor = string;

export function coverFor(
  id: string,
  requested?: string,
  theme: ThemeName = "grimoire"
) {
  const binding = selectCover(id, requested, theme);
  const option = coverOptions[binding] ?? coverOptions.red;
  const spineColor = spineColorFor(binding);
  if (theme === "handbook") {
    const style = {
      "--cover-spine": spineColor,
      "--leather-edge": spineColor,
    } as CSSProperties;
    return {
      ...handbookPlate,
      spineSrc: handbookSpine,
      ...option,
      spineColor,
      binding,
      style,
    };
  }
  const style = {
    "--cover-filter": option.filter,
    "--cover-lettering": option.lettering,
    "--cover-title-shadow": option.lettering
      ? "0 1px 1px #fbe9c6b0"
      : undefined,
    "--leather-edge": option.edge,
    "--leather-filter": option.mobile,
  } as CSSProperties;
  return {
    ...art[option.base],
    spineSrc: spineArt[option.base],
    ...option,
    spineColor,
    binding,
    style,
  };
}

const resting = import.meta.glob<string>("./art/resting-*.avif", {
  eager: true,
  query: "?url",
  import: "default",
});

export function restingImage(
  binding: string,
  theme: ThemeName = "grimoire"
): string | undefined {
  if (theme === "handbook") {
    return resting["./art/resting-handbook.avif"];
  }
  return (
    resting[`./art/resting-${binding}.avif`] ??
    resting["./art/resting-red.avif"]
  );
}
