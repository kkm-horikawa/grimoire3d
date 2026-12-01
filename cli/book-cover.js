import { createElement as element } from "react";

function bindingImage(src, compact, loading) {
  return element(
    "picture",
    null,
    compact &&
      element("source", { media: "(max-width: 699px)", srcSet: compact }),
    element("img", {
      className: "volume-render",
      src,
      width: 600,
      height: 760,
      alt: "",
      loading,
      fetchPriority: "low",
      decoding: "async",
    })
  );
}

function artworkImage(className, src, loading) {
  return element("img", {
    className,
    src,
    alt: "",
    loading,
    decoding: "async",
    fetchPriority: "low",
  });
}

export function BookCover({
  title,
  src,
  compact,
  artwork,
  loading,
  titleRef,
  theme,
  code,
  fit,
  overlay,
  spineColor,
}) {
  if (theme === "handbook") {
    const resolvedFit = fit ?? "inset";
    const showOverlay = overlay !== false;
    const lettering = element(
      "span",
      {
        className: showOverlay
          ? "volume-title"
          : "volume-title volume-title--hidden",
        ref: titleRef,
        "aria-hidden": showOverlay ? undefined : true,
      },
      title
    );
    const codeLabel =
      showOverlay && code
        ? element("span", { className: "volume-handbook-code" }, code)
        : null;
    const isFullArtwork = resolvedFit === "full" && Boolean(artwork);
    const boardChildren = isFullArtwork
      ? [
          artworkImage(
            "volume-cover-image volume-cover-image--full",
            artwork,
            loading
          ),
          element("span", {
            className: "volume-handbook-crease",
            "aria-hidden": true,
          }),
          element(
            "span",
            { className: "volume-handbook-meta" },
            codeLabel,
            lettering
          ),
        ]
      : [
          element("span", {
            className: "volume-handbook-spine",
            "aria-hidden": true,
          }),
          element(
            "span",
            { className: "volume-handbook-sheet" },
            element(
              "span",
              { className: "volume-handbook-header" },
              codeLabel,
              lettering
            ),
            (!artwork || resolvedFit === "inset") &&
              element("span", {
                className: "volume-handbook-rule",
                "aria-hidden": true,
              }),
            artwork &&
              artworkImage(
                resolvedFit === "panel"
                  ? "volume-cover-image volume-cover-image--panel"
                  : "volume-cover-image volume-cover-image--inset",
                artwork,
                loading
              )
          ),
        ];
    const board = element(
      "span",
      { className: "volume-handbook-board" },
      ...boardChildren
    );
    return element(
      "span",
      {
        className: "volume-face volume-handbook-face",
        "data-fit": resolvedFit,
        "data-overlay": showOverlay ? "true" : "false",
        style: spineColor ? { "--cover-spine": spineColor } : undefined,
      },
      src && bindingImage(src, compact, loading),
      board
    );
  }

  const lettering = element(
    "span",
    { className: "volume-title", ref: titleRef },
    title
  );
  const binding = src && bindingImage(src, compact, loading);
  if (!artwork)
    return element("span", { className: "volume-face" }, binding, lettering);

  return element(
    "span",
    { className: "volume-face" },
    binding,
    src &&
      element(
        "span",
        { className: "volume-unmarked", "aria-hidden": true },
        bindingImage(src, compact, loading)
      ),
    element(
      "span",
      { className: "volume-cover-content" },
      lettering,
      artworkImage("volume-cover-image", artwork, loading)
    )
  );
}
