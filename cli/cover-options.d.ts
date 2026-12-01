import type { ThemeName } from "./theme.js";

export interface CoverOption {
  base: "red" | "green" | "blue";
  filter: string;
  edge: string;
  mobile: string;
  hue: string;
  dye: string;
  light: string;
  lettering?: string;
  handbookSpine: string;
}
export const coverOptions: Readonly<Record<string, CoverOption>> & {
  red: CoverOption;
  navy: CoverOption;
};

export function selectCover(
  id: string,
  requested?: string,
  theme?: ThemeName | string
): string;
export function spineColorFor(binding: string): string;
