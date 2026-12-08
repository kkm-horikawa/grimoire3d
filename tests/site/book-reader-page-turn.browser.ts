import { expect, type Page, test } from "@playwright/test";
import "./reader-browser-coverage";

const readerPath = "/read/writing/";
const nextPage = "Next page";
const previousPage = "Previous page";
const sectionTitle = "Titles, links, and covers";

function reader(page: Page) {
  return page.locator(".reader:not(.static-reader)");
}

function position(page: Page) {
  return reader(page).locator(".reading-position");
}

async function watchPaper(page: Page) {
  return reader(page).evaluate((book) => {
    const motion: string[] = [];
    (book as HTMLElement & { motion?: string[] }).motion = motion;
    book.addEventListener("animationstart", (event) => {
      if (event.target instanceof HTMLElement && !event.pseudoElement) {
        const article = event.target.querySelector("article");
        if (article) motion.push(article.getAttribute("aria-label") ?? "");
      }
    });
  });
}

async function turnedSheets(page: Page): Promise<string[]> {
  return reader(page).evaluate(
    (book) => (book as HTMLElement & { motion: string[] }).motion
  );
}

async function swipe(page: Page, from: [number, number], to: [number, number]) {
  const session = await page.context().newCDPSession(page);
  const [x0, y0] = from;
  const [x1, y1] = to;
  await session.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: x0, y: y0 }],
  });
  for (const fraction of [0.25, 0.5, 0.75, 1]) {
    await session.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [
        {
          x: x0 + (x1 - x0) * fraction,
          y: y0 + (y1 - y0) * fraction,
        },
      ],
    });
  }
  await session.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await session.detach();
}

test("reads forward twice during the first turn, then revisits the right section", async ({
  page,
}) => {
  await page.goto(readerPath);
  await expect(position(page)).toContainText("1–2 / 25");
  await watchPaper(page);

  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(position(page)).toContainText("5–6 / 25", { timeout: 4000 });
  expect(await turnedSheets(page)).toEqual([
    "Chapters and sections",
    sectionTitle,
    "Categories and publication dates",
    "Custom cover artwork",
  ]);
  await reader(page).getByRole("link", { name: previousPage }).click();
  await expect(position(page)).toContainText("3–4 / 25");
  await expect(
    reader(page).getByRole("heading", { name: sectionTitle })
  ).toBeVisible();

  await page.reload();
  await expect(position(page)).toContainText("3–4 / 25");
  await expect(
    reader(page).getByRole("heading", { name: sectionTitle })
  ).toBeVisible();
  await page.keyboard.press("ArrowLeft");
  await expect(position(page)).toContainText("1–2 / 25");
  await expect(
    reader(page).getByRole("button", { name: previousPage })
  ).toBeDisabled();
  await page.goBack();
  await expect(position(page)).toContainText("3–4 / 25");
  await page.goForward();
  await expect(position(page)).toContainText("1–2 / 25");
});

test.describe("single-sheet reader", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });

  test("uses buttons, swipes, and vertical scrolling without skipping a sheet", async ({
    page,
  }) => {
    await page.goto(readerPath);
    await expect(position(page)).toContainText("1 / 25");
    await reader(page).getByRole("link", { name: nextPage }).tap();
    await expect(position(page)).toContainText("2 / 25");
    await reader(page).getByRole("link", { name: previousPage }).tap();
    await expect(position(page)).toContainText("1 / 25");

    await swipe(page, [310, 650], [85, 650]);
    await expect(position(page)).toContainText("2 / 25");
    await swipe(page, [85, 650], [310, 650]);
    await expect(position(page)).toContainText("1 / 25");

    await reader(page).getByRole("link", { name: nextPage }).tap();
    await expect(position(page)).toContainText("2 / 25");
    const text = reader(page).getByRole("article", {
      name: "Chapters and sections",
    });
    const paragraph = await text.locator("p").first().boundingBox();
    if (!paragraph) throw new Error("The chapter text is not visible");
    const y = paragraph.y + paragraph.height / 2;
    await swipe(page, [195, y], [195, y - 120]);
    await expect
      .poll(() => text.evaluate((article) => article.scrollTop))
      .toBeGreaterThan(0);
    await expect(position(page)).toContainText("2 / 25");
    await reader(page).getByRole("link", { name: previousPage }).tap();
    await expect(position(page)).toContainText("1 / 25");

    await watchPaper(page);
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(position(page)).toContainText("3 / 25");
    expect(await turnedSheets(page)).toEqual([
      "Writing Books",
      "Chapters and sections",
    ]);
  });

  test("turns the same sheet back when the reader changes direction mid-turn", async ({
    page,
  }) => {
    await page.goto(readerPath);
    await expect(position(page)).toContainText("1 / 25");
    await watchPaper(page);
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowLeft");
    await expect
      .poll(() => turnedSheets(page))
      .toEqual(["Writing Books", "Writing Books"]);
    await expect(position(page)).toContainText("1 / 25");
  });
});

test("jumps to the last section via contents and can turn back from the final sheet", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .locator(".library:not(.static-library)")
    .getByRole("link", { name: "Writing Books" })
    .click();
  await reader(page).getByRole("button", { name: "Contents" }).click();
  await page
    .getByRole("dialog", { name: "Contents" })
    .getByRole("link", { name: /Mermaid diagrams/ })
    .click();
  await expect(position(page)).toContainText("25 / 25");
  await expect(
    reader(page).getByRole("heading", { name: "Mermaid diagrams" })
  ).toBeVisible();
  await expect(
    reader(page).getByRole("button", { name: nextPage })
  ).toBeDisabled();
  await page.keyboard.press("ArrowRight");
  await expect(position(page)).toContainText("25 / 25");
  await reader(page).getByRole("link", { name: previousPage }).click();
  await expect(position(page)).toContainText("23–24 / 25");
  const next = await reader(page)
    .getByRole("link", { name: nextPage })
    .boundingBox();
  const previous = await reader(page)
    .getByRole("link", { name: previousPage })
    .boundingBox();
  if (!next || !previous) throw new Error("Page controls are not visible");
  const initialHistoryLength = await page.evaluate(() => history.length);
  for (const control of [next, previous, next]) {
    await page.mouse.click(
      control.x + control.width / 2,
      control.y + control.height / 2
    );
  }
  await expect
    .poll(() => page.evaluate(() => history.length))
    .toBe(initialHistoryLength + 3);
  await expect(reader(page).locator(".reader-stage")).toHaveAttribute(
    "data-page-turn",
    "false"
  );
  await expect(position(page)).toContainText("25 / 25");
  await expect(
    reader(page).getByRole("button", { name: nextPage })
  ).toBeDisabled();
});

test("reads the first pages in the author preview and in reduced motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("http://127.0.0.1:43118/");
  await page.getByRole("link", { name: "Writing Books" }).click();
  await expect(position(page)).toContainText("1–2 / 25");
  await reader(page).getByRole("link", { name: nextPage }).click();
  await expect(position(page)).toContainText("3–4 / 25");
  await expect(
    reader(page).getByRole("heading", { name: sectionTitle })
  ).toBeVisible();
  await page.goBack();
  await expect(position(page)).toContainText("1–2 / 25");
});
