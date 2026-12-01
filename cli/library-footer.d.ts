import type { JSX } from "react";

export interface LibraryPublisher {
  label?: string;
  url?: string;
  credit?: boolean;
}

export function LibraryFooter(props: {
  publisher?: LibraryPublisher;
}): JSX.Element | null;
