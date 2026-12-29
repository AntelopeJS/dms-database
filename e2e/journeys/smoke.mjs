/** @typedef {import("../database.mjs").Ctx} Ctx */

/** The introduction's path: sign in through the form, read the Overview and open Schemas from the sidebar. */
export const journeys = [
  {
    id: "smoke",
    tag: "@smoke",
    title: "the owner signs in through the form, reads a healthy connection on the Overview, opens Schemas from the sidebar and finds shop.products",
    entryPoint: "/modules/database/overview, /schemas",
    async run(/** @type {Ctx} */ ctx) {
      const tab = await ctx.tab();
      await tab.signInWithForm("admin");
      await tab.goto("/modules/database/overview");
      await ctx.verify("the Overview reads the connection", [
        tab.visible({ role: "heading", name: "Overview", level: 1 }, { timeoutMs: 30_000 }),
        tab.shows(/Healthy/),
      ]);
      await tab.click({ role: "link", name: "Schemas", exact: true });
      await tab.fill({ role: "textbox", name: "Find a table or column" }, "products");
      await ctx.verify("Schemas finds the table", [tab.visible({ role: "cell", name: "products Copy" })]);
    },
  },
];
