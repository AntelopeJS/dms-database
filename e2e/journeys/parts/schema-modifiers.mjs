import { check, text } from "../../database.mjs";
import { ids, source } from "./schema-api.mjs";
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
    const kept = await source(ctx, "modifiers everywhere", { has: "modifiers" });
    const plain = await source(ctx, "no flag, in mods", { scope: "mods" });
    await ctx.verify("the API", [
      check("every kept table has a modifier and the four of the playground are among them", kept.rows.every((row) => Array.isArray(row.modifiers) && row.modifiers.length > 0) && Object.keys(EXPECTED).every((id) => ids(kept.rows).includes(id)), ids(kept.rows)),
      check("no table without a modifier is kept", !ids(kept.rows).some((id) => id.startsWith("mods::plain") || id === "shop::orders" || id === "vault::plain_notes"), ids(kept.rows)),
      ...Object.entries(EXPECTED).map(([id, modifiers]) => check(`${id} flags ${modifiers.join(", ")}`, JSON.stringify(kept.rows.find((row) => text(row, "id") === id)?.modifiers) === JSON.stringify(modifiers), kept.rows.find((row) => text(row, "id") === id))),
      check("mods registers three tables, all of them kept", plain.rows.length === 3 && Object.keys(EXPECTED).filter((id) => id.startsWith("mods::")).every((id) => ids(kept.rows).includes(id)), [plain.total, ids(plain.rows)]),
    ]);
    const tab = await openSchemas(ctx, "?has=modifiers");
    const rows = await listUntil(tab, (found) => found.length === kept.rows.length);
    const byName = (/** @type {string} */ schema, /** @type {string} */ name) => rows.find((row) => row.schema === schema && row.name === name);
    await ctx.verify("the list", [
      check("the list keeps the same tables as the API", JSON.stringify(rows.map((row) => `${row.schema}::${row.name}`).sort()) === JSON.stringify(ids(kept.rows).sort()), rows.map((row) => `${row.schema}.${row.name}`)),
      check("the hashed-only table shows Hashed alone", JSON.stringify(byName("mods", "hashed_only")?.modifiers) === JSON.stringify(["Hashed"]), byName("mods", "hashed_only")),
      check("the localized-only table shows Localized alone", JSON.stringify(byName("mods", "localized_only")?.modifiers) === JSON.stringify(["Localized"]), byName("mods", "localized_only")),
      check("the encrypted-only table shows Encrypted alone", JSON.stringify(byName("mods", "encrypted_only")?.modifiers) === JSON.stringify(["Encrypted"]), byName("mods", "encrypted_only")),
      check("accounts shows all three", JSON.stringify(byName("vault", "accounts")?.modifiers) === JSON.stringify(["Hashed", "Encrypted", "Localized"]), byName("vault", "accounts")),
    ]);
    await pickFrom(tab, "Schema", "mods");
    const scoped = await listUntil(tab, (found) => found.length === 3 && found.every((row) => row.schema === "mods"));
    await ctx.verify("the chip with a schema", [check("the three tables of mods", scoped.map((row) => row.name).sort().join() === "encrypted_only,hashed_only,localized_only", scoped.map((row) => row.name))]);
  },
};

export const modifierJourneys = [orRule];
