import {
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  List,
  Sparkles,
  X,
} from "lucide-react";
import {
  type AnimationEvent,
  type CSSProperties,
  type JSX,
  lazy,
  type MouseEvent,
  type PointerEvent,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { resolveTheme } from "../../cli/theme.js";
import { coverFor, restingImage } from "./covers";
import {
  bookHref,
  initialPaper,
  navigate,
  readLocation,
  resolveHref,
  shelfHref,
} from "./navigation";
import {
  pageTurnAnchor,
  planPageTurn,
  spreadStart,
  type TurnDirection,
  type TurnPanel,
} from "./pageTurn";
import { readFrame } from "./projection";
import "./page-turn.css";
import { SearchControl } from "./SearchControl";
import { playSpellInk } from "./spellInk";
import {
  type Book,
  type Copy,
  chapterPageIndex,
  type Library,
  type Locale,
  type Page,
  type Section,
} from "./types";

const loadPageMarkdown = () => import("./PageMarkdown");
const PageMarkdown = lazy(loadPageMarkdown);
const wideQuery = "(min-width: 700px)";
const reducedQuery = "(prefers-reduced-motion: reduce)";
const pageTurnDuration = 460;

interface ReaderTurn {
  from: number;
  fromAnchor: string | null;
  to: number;
  targetAnchor: string | null;
  href: string;
  wide: boolean;
  direction: TurnDirection;
}

type ReaderPanel = TurnPanel & { face?: "departing" | "arriving" };

function useMedia(query: string): boolean {
  const [enabled, setEnabled] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const media = matchMedia(query);
    const onChange = (): void => setEnabled(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [query]);
  return enabled;
}

function offsetFromRoot(element: HTMLElement): number {
  let top = 0;
  let node: HTMLElement | null = element;
  while (node) {
    top += node.offsetTop;
    const parent: HTMLElement | null =
      node.offsetParent instanceof HTMLElement ? node.offsetParent : null;
    if (parent) top += parent.clientTop;
    node = parent;
  }
  return top;
}

/**
 * Measures an element's vertical offset inside a scroll container in layout
 * pixels so 3D page-entry transforms do not skew scrollTop.
 */
export function layoutOffsetTop(
  target: HTMLElement,
  container: HTMLElement
): number {
  return Math.max(
    0,
    offsetFromRoot(target) - offsetFromRoot(container) - container.clientTop
  );
}

function Sheet({
  page,
  number,
  side,
  anchor,
  bookTitle,
  text,
  locale,
  face,
  turning,
}: {
  page: Page | undefined;
  number: number;
  side: "left" | "right";
  anchor: string | null;
  bookTitle: string;
  text: Copy;
  locale: Locale;
  face?: ReaderPanel["face"];
  turning: boolean;
}): JSX.Element {
  const article = useRef<HTMLElement>(null);
  const scrollToAnchor = useCallback(() => {
    if (!article.current) return;
    article.current.scrollTop = 0;
    if (!anchor) return;
    const target = Array.from(
      article.current.querySelectorAll<HTMLElement>("[id]")
    ).find((element) => element.id === anchor);
    if (target) {
      // Scroll the paper without shifting the surrounding book.
      article.current.scrollTop = layoutOffsetTop(target, article.current);
    }
  }, [anchor]);
  useLayoutEffect(() => scrollToAnchor(), [scrollToAnchor]);
  const contentReady = useCallback(() => {
    scrollToAnchor();
    article.current?.dispatchEvent(
      new Event("grimoire-content", { bubbles: true })
    );
  }, [scrollToAnchor]);

  function followFootnote(event: MouseEvent<HTMLElement>): void {
    if (!(event.target instanceof Element)) return;
    const link = event.target.closest<HTMLAnchorElement>(
      "a[data-footnote-ref], a[data-footnote-backref]"
    );
    if (
      !link ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const id = decodeURIComponent(new URL(link.href).hash.slice(1));
    const target = Array.from(
      article.current?.querySelectorAll<HTMLElement>("[id]") ?? []
    ).find((element) => element.id === id);
    if (!target || !article.current) return;
    event.preventDefault();
    article.current.scrollTop = layoutOffsetTop(target, article.current);
    target.focus({ preventScroll: true });
  }

  return (
    <div
      className={`book-sheet book-sheet--${side}`}
      data-sheet={side}
      data-turn-face={face}
      inert={turning}
      data-page-id={page?.id}
      data-section-id={page?.section?.id}
    >
      {page && (
        <>
          {page.preparedHtml !== undefined ? (
            // biome-ignore lint/a11y/useKeyWithClickEvents: Native footnote links dispatch click for Enter; this delegates their navigation.
            <article
              ref={article}
              onClick={followFootnote}
              aria-label={page.section?.title || page.title}
              className="page-text"
              // biome-ignore lint/security/noDangerouslySetInnerHtml: The static builder sanitizes author HTML before rendering trusted math and code markup.
              dangerouslySetInnerHTML={{ __html: page.preparedHtml }}
            />
          ) : (
            // biome-ignore lint/a11y/useKeyWithClickEvents: Native footnote links dispatch click for Enter; this delegates their navigation.
            <article
              ref={article}
              onClick={followFootnote}
              aria-label={page.section?.title || page.title}
              className="page-text"
            >
              {side === "left" && page.group && (
                <p className="page-running-head">{bookTitle}</p>
              )}
              <Suspense
                fallback={
                  <p data-markdown-loading aria-busy="true">
                    {text.loading}
                  </p>
                }
              >
                <PageMarkdown
                  page={page}
                  text={text}
                  locale={locale}
                  onReady={contentReady}
                />
              </Suspense>
            </article>
          )}
          <span aria-hidden="true" className="folio-number">
            {number}
          </span>
        </>
      )}
    </div>
  );
}

interface CatalogEntry {
  id: string;
  label: string;
  first: number;
  sections: { section: Section; position: number }[];
}

function catalogEntries(pages: Page[], cover: string): CatalogEntry[] {
  const entries: CatalogEntry[] = [];
  for (const [position, page] of pages.entries()) {
    let entry = entries.at(-1);
    if (entry?.id !== page.id) {
      entry = {
        id: page.id,
        label: position === 0 && page.id === "index" ? cover : page.title,
        first: position,
        sections: [],
      };
      entries.push(entry);
    }
    if (page.section) entry.sections.push({ section: page.section, position });
  }
  return entries;
}

interface ReaderProps {
  library: Library;
  text: Copy;
  book: Book;
  pageId: string | undefined;
  anchor: string | null;
  onPaperReady?: (paper: HTMLElement) => void;
  onReturn?: (event: MouseEvent<HTMLAnchorElement>) => void;
}

export function BookReader({
  library,
  text,
  book,
  pageId,
  anchor,
  onPaperReady,
  onReturn,
}: ReaderProps): JSX.Element {
  const [pageTurn, setPageTurn] = useState<ReaderTurn | null>(null);
  const [queuedDestination, setQueuedDestination] = useState<number>();
  const activeTurn = useRef<ReaderTurn | null>(null);
  const queuedPages = useRef<number[]>([]);
  const [opened, setOpened] = useState(false);
  const [magic, setMagic] = useState(library.magicMode ?? false);
  const swipe = useRef<{ id: number; x: number; y: number } | undefined>(
    undefined
  );
  const [collapsed, setCollapsed] = useState(() => new Set<string>());
  const catalog = useRef<HTMLDialogElement>(null);
  const contentsButton = useRef<HTMLButtonElement>(null);
  const appendixButton = useRef<HTMLButtonElement>(null);
  const appendicesSection = useRef<HTMLElement>(null);
  const contentsTrigger = useRef<"contents" | "appendix">("contents");
  const savedScrollTops = useRef(new Map<string, number>());
  const stage = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const initialPaperSlot = useRef<HTMLDivElement>(null);
  const keptPaper =
    initialPaper?.dataset.initialBook === book.id ? initialPaper : null;
  const wide = useMedia(wideQuery);
  const reducedMotion = useMedia(reducedQuery);
  const fittedRead = wide && !opened;
  const { pages } = book;
  const theme = resolveTheme(library.theme);
  const appendices = book.appendices ?? [];
  const hasAppendices = appendices.length > 0;
  const { binding, style } = coverFor(
    book.id,
    book.cover ??
      (library.shelf ? undefined : theme === "grimoire" ? "red" : undefined),
    theme
  );
  const entries = useMemo(
    () => (opened ? catalogEntries(pages, text.cover) : []),
    [opened, pages, text.cover]
  );
  const requestedIndex = chapterPageIndex(pages, pageId, anchor);
  const turn =
    pageTurn?.wide === wide &&
    !reducedMotion &&
    !onPaperReady &&
    pageTurn.href === location.href
      ? pageTurn
      : null;
  const index = turn ? turn.from : requestedIndex;
  const start = spreadStart(index, wide);
  const activeAnchor = turn ? turn.fromAnchor : anchor;
  const step = wide ? 2 : 1;
  const navigationStart = spreadStart(
    turn ? (queuedDestination ?? turn.to) : requestedIndex,
    wide
  );
  const previous = navigationStart - step;
  const following = navigationStart + step;

  useLayoutEffect(() => {
    if (!pageTurn || turn) return;
    activeTurn.current = null;
    queuedPages.current = [];
    setQueuedDestination(undefined);
    setPageTurn(null);
  }, [pageTurn, turn]);

  const beginTurn = useCallback(
    (from: number, fromAnchor: string | null, to: number): void => {
      const target = pages[to];
      if (!target) return;
      const targetAnchor = pageTurnAnchor(pages, to) ?? null;
      const href = bookHref(book.id, target.id, targetAnchor ?? undefined);
      if (!reducedMotion) {
        const next: ReaderTurn = {
          from,
          fromAnchor,
          to,
          targetAnchor,
          wide,
          direction: to > from ? 1 : -1,
          href: new URL(href, location.href).href,
        };
        activeTurn.current = next;
        setPageTurn(next);
      }
      navigate(href);
    },
    [book.id, pages, reducedMotion, wide]
  );

  const requestTurn = useCallback(
    (direction: TurnDirection): boolean => {
      if (opened || onPaperReady) return false;
      const current =
        activeTurn.current?.href === location.href ? activeTurn.current : null;
      if (!current) queuedPages.current = [];
      // Preview hash changes reach React asynchronously, including between two inputs.
      const route = readLocation();
      const from =
        route.book === book.id
          ? chapterPageIndex(pages, route.page, route.anchor)
          : requestedIndex;
      const position = queuedPages.current.at(-1) ?? current?.to ?? from;
      const to = spreadStart(position, wide) + step * direction;
      if (!pages[to]) return false;
      if (current) {
        queuedPages.current.push(to);
        setQueuedDestination(to);
      } else {
        setQueuedDestination(undefined);
        beginTurn(from, route.book === book.id ? route.anchor : anchor, to);
      }
      return true;
    },
    [
      anchor,
      beginTurn,
      book.id,
      onPaperReady,
      opened,
      pages,
      requestedIndex,
      step,
      wide,
    ]
  );

  const finishTurn = useCallback(
    (finished: ReaderTurn): void => {
      if (activeTurn.current !== finished) return;
      activeTurn.current = null;
      const to = queuedPages.current.shift();
      setQueuedDestination(queuedPages.current.at(-1));
      if (to === undefined) setPageTurn(null);
      else beginTurn(finished.to, finished.targetAnchor, to);
    },
    [beginTurn]
  );

  useEffect(() => {
    if (!turn) return;
    // Browsers can suppress animation events in background tabs.
    const timer = window.setTimeout(
      () => finishTurn(turn),
      pageTurnDuration + 80
    );
    return () => window.clearTimeout(timer);
  }, [finishTurn, turn]);

  function finishOnAnimation(event: AnimationEvent<HTMLDivElement>): void {
    if (
      !turn ||
      event.nativeEvent.pseudoElement ||
      !(event.target instanceof HTMLElement)
    )
      return;
    const finalFace = wide || turn.direction === -1 ? "arriving" : "departing";
    if (
      event.target.parentElement === event.currentTarget &&
      event.target.dataset.turnFace === finalFace
    ) {
      finishTurn(turn);
    }
  }

  const lastSpell = useRef<number | undefined>(undefined);
  useLayoutEffect(() => {
    if (!magic) {
      lastSpell.current = undefined;
      return;
    }
    const host = stage.current;
    if (
      !host ||
      reducedMotion ||
      onPaperReady ||
      opened ||
      turn ||
      lastSpell.current === start
    )
      return;
    let cleanup: (() => void) | undefined;
    let frame = 0;
    let disposed = false;
    const schedule = (): void => {
      if (disposed || frame || lastSpell.current === start) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (host.querySelector(":scope > .book-sheet [data-markdown-loading]"))
          return;
        lastSpell.current = start;
        cleanup = playSpellInk(host);
      });
    };
    host.addEventListener("grimoire-content", schedule);
    schedule();
    return () => {
      disposed = true;
      host.removeEventListener("grimoire-content", schedule);
      cancelAnimationFrame(frame);
      cleanup?.();
    };
  }, [magic, opened, onPaperReady, reducedMotion, start, turn]);

  useLayoutEffect(() => {
    if (!turn) return;
    for (const video of stage.current?.querySelectorAll<HTMLVideoElement>(
      ":scope > .book-sheet video"
    ) ?? []) {
      video.pause();
    }
  }, [turn]);

  useLayoutEffect(() => {
    const host = stage.current;
    if (!host || !fittedRead) return;
    const layout = (): void => {
      const frame = readFrame(host.clientWidth, host.clientHeight);
      host.style.setProperty("--read-paper-width", `${frame.width}px`);
      host.style.setProperty("--read-paper-height", `${frame.height}px`);
    };
    const observer = new ResizeObserver(layout);
    layout();
    observer.observe(host);
    return () => {
      observer.disconnect();
      host.style.removeProperty("--read-paper-width");
      host.style.removeProperty("--read-paper-height");
    };
  }, [fittedRead]);

  useLayoutEffect(() => {
    const target = initialPaperSlot.current;
    if (!(keptPaper instanceof HTMLDivElement) || !target) return;
    target.append(keptPaper);
    paper.current = keptPaper;
    return () => {
      keptPaper.remove();
      paper.current = null;
    };
  }, [keptPaper]);

  useLayoutEffect(() => {
    if (onPaperReady && paper.current) onPaperReady(paper.current);
  }, [onPaperReady]);

  const paired = wide && start + 1 < pages.length;
  const activePage = pages[index];
  const label = activePage?.title || book.title;

  useEffect(() => {
    if (!opened) return;
    const dialog = catalog.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    if (contentsTrigger.current === "appendix" && appendicesSection.current) {
      appendicesSection.current.scrollIntoView?.({ block: "start" });
    } else {
      dialog
        .querySelector<HTMLElement>("[aria-current=page]")
        ?.scrollIntoView?.({ block: "nearest" });
    }
  }, [opened]);

  useLayoutEffect(() => {
    const handler = (event: KeyboardEvent): void => {
      if (
        opened ||
        onPaperReady ||
        (event.repeat && queuedPages.current.length > 0) ||
        document.querySelector(".diagram-viewer[open]") ||
        event.altKey ||
        event.metaKey ||
        event.ctrlKey ||
        event.defaultPrevented
      )
        return;
      if (
        event.target instanceof HTMLElement &&
        event.target.closest(
          "input,textarea,select,video,[contenteditable],.paper-table,.paper-embed"
        )
      )
        return;
      if (event.key === "ArrowLeft" && requestTurn(-1)) event.preventDefault();
      if (event.key === "ArrowRight" && requestTurn(1)) event.preventDefault();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onPaperReady, opened, requestTurn]);

  function startSwipe(event: PointerEvent<HTMLDivElement>): void {
    swipe.current = undefined;
    if (
      wide ||
      opened ||
      onPaperReady ||
      event.pointerType !== "touch" ||
      !event.isPrimary
    )
      return;
    if (
      event.target instanceof Element &&
      event.target.closest(
        "a,button,summary,input,select,textarea,video,iframe,pre,.paper-table,.paper-embed,[contenteditable]"
      )
    )
      return;
    swipe.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
  }

  function endSwipe(event: PointerEvent<HTMLDivElement>): void {
    const start = swipe.current;
    swipe.current = undefined;
    if (!start || start.id !== event.pointerId || opened || wide) return;
    const x = event.clientX - start.x;
    const y = event.clientY - start.y;
    if (Math.abs(x) < 48 || Math.abs(x) <= 1.4 * Math.abs(y)) return;
    requestTurn(x < 0 ? 1 : -1);
  }

  function handlePaginationClick(
    event: MouseEvent<HTMLAnchorElement>,
    direction: TurnDirection
  ): void {
    if (
      event.button ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    )
      return;
    event.preventDefault();
    requestTurn(direction);
  }

  function openCatalog(trigger: "contents" | "appendix"): void {
    const positions = new Map<string, number>();
    const host = stage.current;
    if (host) {
      for (const sheet of host.querySelectorAll<HTMLElement>(
        ":scope > .book-sheet"
      )) {
        const side = sheet.dataset.sheet;
        const article = sheet.querySelector<HTMLElement>(".page-text");
        if (side && article) positions.set(side, article.scrollTop);
      }
    }
    savedScrollTops.current = positions;
    contentsTrigger.current = trigger;
    setOpened(true);
  }

  function closeForNavigation(): void {
    savedScrollTops.current.clear();
    catalog.current?.close();
  }

  function confirmClose(): void {
    const returnTarget =
      contentsTrigger.current === "appendix"
        ? appendixButton.current
        : contentsButton.current;
    setOpened(false);
    requestAnimationFrame(() => {
      const host = stage.current;
      if (host && savedScrollTops.current.size) {
        for (const sheet of host.querySelectorAll<HTMLElement>(
          ":scope > .book-sheet"
        )) {
          const side = sheet.dataset.sheet;
          const article = sheet.querySelector<HTMLElement>(".page-text");
          const saved = side ? savedScrollTops.current.get(side) : undefined;
          if (article && saved !== undefined) article.scrollTop = saved;
        }
        savedScrollTops.current.clear();
      }
      returnTarget?.focus();
    });
  }

  const restingArt = restingImage(binding, theme);
  const plan = turn?.wide ? planPageTurn(turn.from, turn.to) : null;
  let panels: ReaderPanel[];
  if (turn && plan) {
    panels = [
      plan.panels.left,
      plan.panels.right,
      {
        ...plan.panels.front,
        face: turn.direction === 1 ? "departing" : "arriving",
      },
      {
        ...plan.panels.back,
        face: turn.direction === 1 ? "arriving" : "departing",
      },
    ];
  } else if (turn) {
    panels =
      turn.direction === 1
        ? [
            { index: turn.to, side: "right" },
            { index: turn.from, side: "right", face: "departing" },
          ]
        : [
            { index: turn.from, side: "right" },
            { index: turn.to, side: "right", face: "arriving" },
          ];
  } else {
    panels = wide
      ? [
          { index: start, side: "left" },
          { index: start + 1, side: "right" },
        ]
      : [{ index: start, side: "right" }];
  }

  const searchControl = (
    <SearchControl key="search" text={text} book={book} disabled={!!turn} />
  );
  const contentsControl = (
    <button
      key="contents"
      type="button"
      ref={contentsButton}
      className="contents-button"
      aria-haspopup="dialog"
      disabled={!!turn}
      onClick={() => openCatalog("contents")}
    >
      <List size={22} aria-hidden />
      {text.contents}
    </button>
  );
  const appendixControl = hasAppendices ? (
    <button
      key="appendix"
      type="button"
      ref={appendixButton}
      className="appendix-bookmark"
      data-binding={binding}
      style={style}
      aria-haspopup="dialog"
      disabled={!!turn}
      onClick={() => openCatalog("appendix")}
    >
      <span className="appendix-bookmark-leather" aria-hidden="true">
        <span className="appendix-bookmark-seam" />
      </span>
      <span className="appendix-bookmark-label">{text.appendix}</span>
    </button>
  ) : null;
  return (
    <main
      tabIndex={-1}
      data-magic={magic || undefined}
      className={`reader ${opened ? "reader--catalog" : ""}`}
    >
      <header
        className={`reader-header reader-header--search${hasAppendices ? " reader-header--appendices" : ""}`}
      >
        {library.shelf ? (
          <a href={shelfHref} className="brand" onClick={onReturn}>
            <ChevronLeft size={23} aria-hidden />
            {text.library}
          </a>
        ) : (
          <span className="brand">
            <BookOpen size={26} aria-hidden />
            {library.title}
          </span>
        )}
        {!wide && appendixControl}
        <div className="reader-actions">
          {library.magicMode && (
            <button
              className="magic-mode"
              type="button"
              aria-pressed={magic}
              onClick={() => setMagic(!magic)}
            >
              <Sparkles size={18} aria-hidden /> {text.magic}
            </button>
          )}
          {wide
            ? [contentsControl, searchControl]
            : [searchControl, contentsControl]}
        </div>
      </header>
      <div
        className="reader-stage"
        ref={stage}
        data-binding={binding}
        style={
          {
            ...style,
            "--reader-resting-art": `url("${restingArt}")`,
            "--page-turn-duration": `${pageTurnDuration}ms`,
          } as CSSProperties
        }
        data-wide={wide}
        data-frame={fittedRead ? "reading" : undefined}
        data-page-turn={!!turn}
        onAnimationEnd={finishOnAnimation}
        onPointerDown={startSwipe}
        onPointerUp={endSwipe}
        onPointerCancel={() => {
          swipe.current = undefined;
        }}
      >
        {wide && appendixControl}
        {keptPaper ? (
          <div
            className="resting-art-slot"
            ref={initialPaperSlot}
            aria-hidden="true"
          />
        ) : (
          <div className="book-fallback" ref={paper} aria-hidden="true">
            {wide && (
              <div
                className="book-resting"
                style={{
                  backgroundImage: `url("${restingArt}")`,
                }}
              />
            )}
          </div>
        )}
        {panels.map((panel) => (
          <Sheet
            key={`${panel.side}:${panel.index}`}
            page={pages[panel.index]}
            side={panel.side}
            number={panel.index + 1}
            anchor={
              panel.index === index
                ? activeAnchor
                : panel.index === turn?.to
                  ? turn.targetAnchor
                  : null
            }
            bookTitle={book.title}
            text={text}
            locale={library.locale}
            face={panel.face}
            turning={!!turn}
          />
        ))}
      </div>
      <nav className="reader-pagination" aria-label={text.contents}>
        {pages[previous] ? (
          <a
            className="turn-button"
            href={bookHref(
              book.id,
              pages[previous].id,
              pageTurnAnchor(pages, previous)
            )}
            aria-label={text.previous}
            onClick={(event) => handlePaginationClick(event, -1)}
          >
            <ChevronLeft aria-hidden size={24} />
          </a>
        ) : (
          <button
            type="button"
            className="turn-button"
            aria-label={text.previous}
            disabled
          >
            <ChevronLeft size={24} />
          </button>
        )}
        <div className="reading-position" aria-live="polite">
          <span title={label}>{label}</span>
          <span>
            {paired ? `${start + 1}–${start + 2}` : start + 1} / {pages.length}
          </span>
        </div>
        {pages[following] ? (
          <a
            className="turn-button"
            href={bookHref(
              book.id,
              pages[following].id,
              pageTurnAnchor(pages, following)
            )}
            aria-label={text.next}
            onClick={(event) => handlePaginationClick(event, 1)}
          >
            <ChevronRight aria-hidden size={24} />
          </a>
        ) : (
          <button
            type="button"
            className="turn-button"
            aria-label={text.next}
            disabled
          >
            <ChevronRight size={24} />
          </button>
        )}
      </nav>
      <dialog
        className="catalog"
        ref={catalog}
        onPointerDown={(event) => {
          if (event.target === event.currentTarget) catalog.current?.close();
        }}
        onClose={confirmClose}
        aria-labelledby={opened ? "catalog-title" : undefined}
      >
        {opened && (
          <div className="catalog-paper">
            <div className="catalog-header">
              <h2 id="catalog-title">{text.contents}</h2>
              <button
                type="button"
                aria-label={text.close}
                onClick={() => catalog.current?.close()}
              >
                <X aria-hidden size={24} />
              </button>
            </div>
            <div className="catalog-body">
              <ol
                className="catalog-pages"
                style={
                  {
                    "--folio-digits": String(pages.length).length,
                  } as CSSProperties
                }
              >
                {entries.map((entry) => {
                  const active = activePage?.id === entry.id;
                  const nested = entry.sections;
                  const showPages =
                    nested.length > 0 && !collapsed.has(entry.id);
                  const activeSection =
                    active && showPages && (index > entry.first || activeAnchor)
                      ? activePage.section?.id
                      : undefined;
                  return (
                    <li key={entry.id}>
                      <div
                        className="catalog-row"
                        data-expandable={nested.length > 0 || undefined}
                      >
                        <a
                          href={bookHref(book.id, entry.id)}
                          aria-current={
                            active && !activeSection ? "page" : undefined
                          }
                          onClick={closeForNavigation}
                        >
                          <span className="catalog-label">{entry.label}</span>
                          <span className="catalog-leader" aria-hidden="true" />
                          <span className="catalog-folio">
                            {entry.first + 1}
                          </span>
                        </a>
                        {nested.length > 0 && (
                          <button
                            type="button"
                            className="catalog-expand"
                            aria-label={text.chapterPages(entry.label)}
                            aria-expanded={showPages}
                            onClick={() =>
                              setCollapsed((current) => {
                                const next = new Set(current);
                                if (next.has(entry.id)) next.delete(entry.id);
                                else next.add(entry.id);
                                return next;
                              })
                            }
                          >
                            <ChevronDown aria-hidden size={15} />
                          </button>
                        )}
                      </div>
                      {showPages && (
                        <ol className="catalog-nested">
                          {nested.map(({ section, position }) => (
                            <li key={section.id}>
                              <a
                                href={bookHref(book.id, entry.id, section.id)}
                                aria-current={
                                  activeSection === section.id
                                    ? "page"
                                    : undefined
                                }
                                onClick={closeForNavigation}
                              >
                                <span className="catalog-label">
                                  {section.title}
                                </span>
                                <span
                                  className="catalog-leader"
                                  aria-hidden="true"
                                />
                                <span className="catalog-folio">
                                  {position + 1}
                                </span>
                              </a>
                            </li>
                          ))}
                        </ol>
                      )}
                    </li>
                  );
                })}
              </ol>
              {hasAppendices && (
                <section
                  ref={appendicesSection}
                  className="catalog-appendices"
                  aria-labelledby="catalog-appendices-title"
                >
                  <h3 id="catalog-appendices-title">{text.appendices}</h3>
                  <ul className="catalog-appendix-list">
                    {appendices.map((appendix) => (
                      <li key={`${appendix.href}\0${appendix.title}`}>
                        <a
                          className="catalog-appendix-link"
                          href={resolveHref(appendix.href)}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <FileText
                            className="catalog-appendix-icon"
                            size={20}
                            aria-hidden="true"
                          />
                          <span className="catalog-appendix-title">
                            {appendix.title}
                          </span>
                          <span className="catalog-appendix-format">PDF</span>
                          <ExternalLink
                            className="catalog-appendix-external"
                            size={18}
                            aria-hidden="true"
                          />
                          <span className="sr-only">
                            {" "}
                            ({text.opensInNewTab})
                          </span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          </div>
        )}
      </dialog>
    </main>
  );
}
