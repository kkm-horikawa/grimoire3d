import { createElement as element } from "react";

export function LibraryFooter({ publisher }) {
  const showCredit = publisher?.credit !== false;
  const label = publisher?.label
    ? element(
        publisher.url ? "a" : "span",
        { className: "library-publisher", href: publisher.url },
        publisher.label
      )
    : null;
  const credit = showCredit
    ? element(
        "a",
        { href: "https://github.com/kkm-horikawa/grimoire3d" },
        "Grimoire3D"
      )
    : null;
  if (!label && !credit) return null;
  return element("footer", { className: "library-footer" }, label, credit);
}
