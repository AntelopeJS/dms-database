import { list, runQuery, tableQuery } from "../../database.mjs";

/**
 * @typedef {import("../../database.mjs").Ctx} Ctx
 * @typedef {import("../../database.mjs").Answer} Answer
 * @typedef {import("../../database.mjs").Row} Row
 */

/**
 * The stored row of a table, read through the query console's route (a second view next to browse/get).
 *
 * @param {Ctx} ctx The journey
 * @param {string} schema The schema
 * @param {string} table The table
 * @param {string} id The row id
 * @param {string} [instance] The instance
 * @returns {Promise<Row | undefined>} The row, undefined when it does not exist
 */
export async function queryRow(ctx, schema, table, id, instance) {
  const source = `schemas.${schema}.instance(${instance ? JSON.stringify(instance) : ""}).table("${table}").get("${id}")`;
  const answer = await runQuery(ctx, source, {
    ...tableQuery(schema, table, [{ stage: "get", args: [id] }], instance),
    __cls: "SingleSelection",
  });
  return list(answer.body, "rows")[0];
}

/**
 * Deletes a row through the query console's route, as a writer outside the data browser.
 *
 * @param {Ctx} ctx The journey
 * @param {string} schema The schema
 * @param {string} table The table
 * @param {string} id The row id
 * @param {string} [instance] The instance
 * @returns {Promise<Answer>} The answer
 */
export function queryDelete(ctx, schema, table, id, instance) {
  const source = `schemas.${schema}.instance(${instance ? JSON.stringify(instance) : ""}).table("${table}").get("${id}").delete()`;
  return runQuery(ctx, source, {
    ...tableQuery(
      schema,
      table,
      [
        { stage: "get", args: [id] },
        { stage: "delete", args: [] },
      ],
      instance,
    ),
    __cls: "Query",
  });
}
