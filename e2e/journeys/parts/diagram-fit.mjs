import { check } from "../../database.mjs";
import { box, byName, drag, focusPane, nodes, openDiagram, ready, tables, tablesUntil, near, zoomPercent } from "./diagram-page.mjs";
import { startView } from "./diagram-read.mjs";

/**
 * @typedef {import("../../database.mjs").Tab} Tab
 * @typedef {{ id: string, title: string, entryPoint: string, run: (ctx: import("../../database.mjs").Ctx) => Promise<void> }} JourneyDef
 */

/** The floating bars the fit keeps tables clear of, by selector. */
const BARS = {
  "the search bar": ".diagram-float:has(input)",
  "the toolbar of the schema": ".diagram-float:not(:has(input))",
  "the legend": ".diagram-legend",
  "the view toolbar": "[role=toolbar]",
  "the minimap": ".vue-flow__minimap",
};

const FIT_SIZES = [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
];

/** The schemas the fit is read on: dms-core is too large for a readable zoom and opens on its top-left corner, so only the fit after zooming in is read. */
const FIT_SCHEMAS = [
  { schema: "dms-core", fitsAtLoad: false, sizes: FIT_SIZES.slice(1) },
  { schema: "links", fitsAtLoad: true, sizes: FIT_SIZES },
  { schema: "shop", fitsAtLoad: true, sizes: FIT_SIZES },
  { schema: "demo", fitsAtLoad: true, sizes: FIT_SIZES },
];

/**
 * Reads where the tables and the floating bars are.
 *
 * @param {Tab} tab The tab
 * @returns {Promise<{ total: number, found: string[], out: string[] }>} The tables drawn, the bars found and the tables outside the canvas or under a bar
 */
async function clearOfBars(tab) {
  const canvas = await tab.page.locator(".vue-flow").first().boundingBox();
  const drawn = (await nodes(tab)).filter((entry) => entry.kind === "tableNode");
  const boxes = [];
  for (const entry of drawn) boxes.push({ name: entry.name, ...(await box(tab, entry.id)) });
  /** @type {{ name: string, x: number, y: number, width: number, height: number }[]} */
  const bars = [];
  /** @type {string[]} */
  const found = [];
  for (const [name, selector] of Object.entries(BARS)) {
    for (const handle of await tab.page.locator(selector).all()) {
      const rect = await handle.boundingBox();
      if (!rect || rect.width <= 0 || rect.height <= 0) continue;
      bars.push({ name, ...rect });
      if (!found.includes(name)) found.push(name);
    }
  }
  /** @param {{ x: number, y: number, width: number, height: number }} entry A table's box */
  const under = (entry) => bars.find((bar) => entry.x < bar.x + bar.width && entry.x + entry.width > bar.x && entry.y < bar.y + bar.height && entry.y + entry.height > bar.y);
  /** @param {{ x: number, y: number, width: number, height: number }} entry A table's box */
  const outside = (entry) => entry.x < (canvas?.x ?? 0) - 1 || entry.y < (canvas?.y ?? 0) - 1 || entry.x + entry.width > (canvas?.x ?? 0) + (canvas?.width ?? 0) + 1 || entry.y + entry.height > (canvas?.y ?? 0) + (canvas?.height ?? 0) + 1;
  const out = boxes.flatMap((entry) => {
    if (outside(entry)) return [`${entry.name} outside`];
    const bar = under(entry);
    return bar ? [`${entry.name} under ${bar.name}`] : [];
  });
  return { total: boxes.length, found, out };
}

/** @type {JourneyDef} */
const fitInside = {
  id: "fit-view-keeps-every-table-inside-the-canvas",
  title: "a large schema opens at 20 % on its top-left corner, the others open fitted, and Shift+1 and the Fit the view button bring every table back inside the canvas and clear of the search bar, the legend, the toolbars and the minimap, on links, shop, demo and a large schema at 1440x900 and 1280x720",
  entryPoint: "/modules/database/diagram Shift+1",
  async run(ctx) {
    const everyBar = Object.keys(BARS);
    const tab = await ctx.tab();
    await tab.signIn("admin");
    for (const { schema, fitsAtLoad, sizes } of FIT_SCHEMAS) {
      for (const size of sizes) {
        const label = `${schema} at ${size.width}x${size.height}`;
        await openDiagram(ctx, `?schema=${schema}`, tab, size);
        const loaded = await clearOfBars(tab);
        const startZoom = await zoomPercent(tab);
        if (schema === "dms-core") await startView(ctx, tab);
        await focusPane(tab);
        await tab.page.keyboard.press("Shift+Digit0");
        await ready(tab);
        const zoomed = await clearOfBars(tab);
        await tab.page.keyboard.press("Shift+Digit1");
        await ready(tab);
        const fitted = await clearOfBars(tab);
        await tab.page.keyboard.press("Shift+Digit0");
        await ready(tab);
        await tab.page.getByRole("button", { name: "Fit the view", exact: true }).click();
        await ready(tab);
        const button = await clearOfBars(tab);
        await ctx.verify(`fit view, ${label}`, [
          check("every floating bar is on screen", everyBar.every((name) => fitted.found.includes(name)), fitted.found),
          check("the schema has tables", fitted.total > 0, fitted),
          ...(fitsAtLoad ? [check("the load fit keeps every table inside and clear of the bars", loaded.out.length === 0, loaded), check("it opens at a readable zoom", startZoom > 20 && startZoom <= 100, startZoom)] : []),
          ...(schema === "dms-core" ? [check("at 100 % some of the tables are outside the canvas", zoomed.out.length > 0, zoomed)] : []),
          check("Shift+1 brings all of them inside and clear of the bars", fitted.total === zoomed.total && fitted.out.length === 0, fitted),
          check("the button does the same", button.total === zoomed.total && button.out.length === 0, button),
        ]);
      }
    }
  },
};

/**
 * Whether the canvas has the focus, and which tool the toolbar shows.
 *
 * @param {Tab} tab The tab
 * @returns {Promise<{ onCanvas: boolean, hand: boolean }>} The focus and the Hand tool
 */
async function focusState(tab) {
  const onCanvas = await tab.page.evaluate(() => document.activeElement?.classList.contains("dms-flow-canvas") === true);
  const hand = (await tab.page.getByRole("button", { name: "Hand", exact: true }).getAttribute("aria-pressed")) === "true";
  return { onCanvas, hand };
}

/**
 * Presses H then V and reports the Hand tool after each: the canvas reads them only while it has the focus.
 *
 * @param {Tab} tab The tab
 * @returns {Promise<{ afterH: boolean, afterV: boolean }>} Whether the Hand tool was on after H and after V
 */
async function toolKeysWork(tab) {
  await tab.page.keyboard.press("h");
  await tab.page.waitForTimeout(300);
  const afterH = (await focusState(tab)).hand;
  await tab.page.keyboard.press("v");
  await tab.page.waitForTimeout(300);
  const afterV = (await focusState(tab)).hand;
  return { afterH, afterV };
}

/** @type {JourneyDef} */
const focusReturns = {
  id: "the-canvas-keeps-the-focus-after-a-button-disables-itself",
  title: "after a real click on Undo or Redo that disables itself, and on Auto layout, Discard and Keep layout, the canvas has the focus again so H, V and Ctrl+Z work",
  entryPoint: "/modules/database/diagram Undo, Redo, Auto layout",
  async run(ctx) {
    const tab = await openDiagram(ctx, "?schema=shop");
    const start = byName(await tables(tab), "orders");
    await drag(tab, "shop::orders", { x: 170, y: 120 });
    const moved = byName(await tablesUntil(tab, (drawn) => !near(byName(drawn, "orders"), start, 1)), "orders");

    await tab.page.getByRole("button", { name: "Undo", exact: true }).click();
    await tab.page.waitForTimeout(400);
    const undone = await focusState(tab);
    const afterUndo = await toolKeysWork(tab);
    await ctx.verify("a click on Undo that disables it", [
      check("the canvas has the focus", undone.onCanvas, undone),
      check("H picks the Hand tool and V the Select tool", afterUndo.afterH && !afterUndo.afterV, afterUndo),
    ]);

    await tab.page.getByRole("button", { name: "Redo", exact: true }).click();
    await tab.page.waitForTimeout(400);
    const redone = await focusState(tab);
    const redoneAt = byName(await tables(tab), "orders");
    const afterRedo = await toolKeysWork(tab);
    await tab.page.keyboard.press("Control+z");
    const back = byName(await tablesUntil(tab, (drawn) => near(byName(drawn, "orders"), start, 1)), "orders");
    await ctx.verify("a click on Redo that disables it", [
      check("the canvas has the focus", redone.onCanvas, redone),
      check("Redo put the table back where it was moved", near(redoneAt, moved, 1), [redoneAt, moved]),
      check("H picks the Hand tool and V the Select tool", afterRedo.afterH && !afterRedo.afterV, afterRedo),
      check("Ctrl+Z undoes the move", near(back, start, 1), [back, start]),
    ]);

    for (const [name, stays] of [["Auto layout", "Discard"], ["Auto layout", "Keep layout"]]) {
      await tab.page.getByRole("button", { name, exact: true }).click();
      await tab.page.waitForTimeout(1000);
      const previewing = await focusState(tab);
      const duringPreview = await toolKeysWork(tab);
      await tab.page.getByRole("button", { name: stays, exact: true }).click();
      await tab.page.waitForTimeout(800);
      const decided = await focusState(tab);
      const afterDecision = await toolKeysWork(tab);
      await ctx.verify(`${name} then ${stays}`, [
        check(`the canvas has the focus after ${name}`, previewing.onCanvas, previewing),
        check(`H and V work after ${name}`, duringPreview.afterH && !duringPreview.afterV, duringPreview),
        check(`the canvas has the focus after ${stays}`, decided.onCanvas, decided),
        check(`H and V work after ${stays}`, afterDecision.afterH && !afterDecision.afterV, afterDecision),
      ]);
    }
    await tab.page.keyboard.press("Control+z");
    await tab.page.waitForTimeout(500);
  },
};

export const fitJourneys = [fitInside, focusReturns];
