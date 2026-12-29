import { check, db, list, text } from "../../database.mjs";
import { openSchemas, listUntil, pickFrom } from "./schema-page.mjs";

/**
 * @typedef {import("../../database.mjs").Ctx} Ctx
 * @typedef {{ id: string, title: string, entryPoint: string, run: (ctx: Ctx) => Promise<void> }} JourneyDef
 */

const EXPECTED = {
  "mods::hashed_only": ["Hashed"],
  "mods::localized_only": ["Localized"],
  "mods::encrypted_only": ["Encrypted"],
  "vault::accounts": ["Hashed", "Encrypted", "Localized"],
};

/** @type {JourneyDef} */
const orRule = {
  id: "with-modifiers-keeps-a-table-with-only-a-hashed-only-a-localized-or-only-an-encrypted-column",
  title: "With modifiers keeps the tables with hashed, localized or encrypted columns: a table with just one of the three stays, in the API and in the list, and each row flags exactly its own modifiers",
  entryPoint: "GET /api/database/tables/source?filter_has=modifiers, /modules/database/schemas",
  async run(ctx) {
    const kept = list((await db(ctx, "modifiers everywhere", "GET", "/tables/source?filter_has=is:modifiers")).body, "results");
    const keptIds = kept.map((row) => text(row, "id"));
    await ctx.verify("the API", [
      check("every kept table has a modifier and the four of the playground are among them", kept.every((row) => Array.isArray(row.modifiers) && row.modifiers.length > 0) && Object.keys(EXPECTED).every((id) => keptIds.includes(id)), keptIds),
      check("no table without a modifier is kept", !keptIds.some((id) => id.startsWith("mods::plain") || id === "shop::orders" || id === "vault::plain_notes"), keptIds),
      ...Object.entries(EXPECTED).map(([id, modifiers]) => check(`${id} flags ${modifiers.join(", ")}`, JSON.stringify(kept.find((row) => text(row, "id") === id)?.modifiers) === JSON.stringify(modifiers), kept.find((row) => text(row, "id") === id))),
    ]);
    const tab = await openSchemas(ctx, "?has=modifiers");
    const rows = await listUntil(tab, (found) => found.length === kept.length);
    await ctx.verify("the list", [
      check("the list keeps the same tables as the API", JSON.stringify(rows.map((row) => `${row.schema}::${row.name}`).sort()) === JSON.stringify([...keptIds].sort()), rows.map((row) => `${row.schema}.${row.name}`)),
      ...Object.entries(EXPECTED).map(([id, modifiers]) => {
        const row = rows.find((entry) => `${entry.schema}::${entry.name}` === id);
        return check(`${id} shows ${modifiers.join(", ")}`, JSON.stringify(row?.modifiers) === JSON.stringify(modifiers), row);
      }),
    ]);
    await pickFrom(tab, "Schema", "mods");
    const scoped = await listUntil(tab, (found) => found.length === 3 && found.every((row) => row.schema === "mods"));
    await ctx.verify("the chip with a schema", [check("the three tables of mods", scoped.map((row) => row.name).sort().join() === "encrypted_only,hashed_only,localized_only", scoped.map((row) => row.name))]);
  },
};

export const modifierJourneys = [orRule];
