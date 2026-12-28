import { check, db } from "../database.mjs";

/** @typedef {import("../database.mjs").Ctx} Ctx */

/** What the module does in a project without the automation module. */
export const journeys = [
  {
    id: "without-the-automation-module-the-trigger-registration-is-a-silent-no-op",
    title: "the module starts and answers without @antelopejs/dms-automation, and its start logs no error and no mention of the table-watch trigger",
    entryPoint: "the backend log of the run, GET /api/database/health",
    async run(/** @type {Ctx} */ ctx) {
      await ctx.restartBackend();
      const log = ctx.backendLog();
      const mine = log.split("\n").filter((line) => /dms-database|table-watch|database\.table/i.test(line));
      const health = await db(ctx, "health", "GET", "/health");
      await ctx.verify("a quiet start", [
        check("the module answers", health.status === 200, health.status),
        check("no log line of the module is an error or a warning", !mine.some((line) => /\[(ERROR|WARN)\]/.test(line)), mine.slice(0, 5)),
        check("the trigger is not mentioned", !log.includes("table-watch"), "table-watch"),
      ]);
    },
  },
];
