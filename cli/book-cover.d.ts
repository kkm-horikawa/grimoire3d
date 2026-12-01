import type { JSX, Ref } from "react";
import type { CoverFit, ThemeName } from "./theme.js";

export function BookCover(props: {
  title: string;
  src?: string;
  compact?: string;
  artwork?: string;
  loading?: "eager" | "lazy";
  titleRef?: Ref<HTMLSpanElement>;
  theme?: ThemeName;
  code?: string;
  fit?: CoverFit;
  overlay?: boolean;
  spineColor?: string;
}): JSX.Element;
