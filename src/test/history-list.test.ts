import { strict as assert } from "node:assert";
import { CROSS_INSTANCE, Schema } from "@antelopejs/interface-database";
import { GetModel } from "@antelopejs/interface-database-decorators";
import { User } from "@antelopejs/interface-dms/auth/db";
import { QueryHistoryModel, type QueryHistoryRow } from "../db";
import { DatabaseQueryController } from "../routes/query";
import { storedQueryTarget } from "../service/queryInspection";
import type { QueryTarget } from "../service/types";
import type { JsonObject } from "../types/json";
import { encode } from "./stagedWire";

function run(userId: string, query: JsonObject): Omit<QueryHistoryRow, "_id"> {
  return {
    userId,
    executedAt: new Date(),
    query,
    source: "a run",
    language: "aql",
    durationMs: 1,
    rowCount: 0,
  };
}

describe("[integration] the runs the history lists", () => {
  const READER = Object.assign(new User(), { _id: "history-list-user" });
  const controller = new DatabaseQueryController();
  const shop = new Schema<{ orders: { _id: string }; users: { _id: string } }>(
    "history-list-shop",
    {
      orders: { fields: { _id: "string" }, indexes: {} },
      users: { fields: { _id: "string" }, indexes: {} },
    },
  );
  const orders = (instance?: string | typeof CROSS_INSTANCE) =>
    shop.instance(instance).table("orders");
  const at = (instance: string, table = "orders") => ({
    schema: "history-list-shop",
    instance,
    table,
  });

  const RUNS: [string, JsonObject, QueryTarget][] = [
    ["the default instance", encode(orders()), at("")],
    ["a named instance", encode(orders("eu").slice(0, 5)), at("eu")],
    ["every instance", encode(orders(CROSS_INSTANCE).count()), at("*")],
    [
      "the table the chain starts from, not the last one its text names",
      encode(
        orders("eu").joinInner(
          shop.instance("us").table("users"),
          (left, right) => left.key("_id").eq(right.key("_id")),
          (left) => left,
        ),
      ),
      at("eu"),
    ],
    [
      "a query that no longer decodes",
      {
        __cls: "Retired",
        stages: [
          null,
          { stage: "schema", options: { id: "history-list-shop" } },
          { stage: "table", options: { id: "orders" } },
        ],
      },
      { schema: "history-list-shop", instance: undefined, table: "orders" },
    ],
    [
      "nothing",
      {},
      { schema: undefined, instance: undefined, table: undefined },
    ],
  ];

  afterEach(() => GetModel(QueryHistoryModel).clearForUser(READER._id));

  it("tells nothing of a row stored without a query, and still lists it", () => {
    assert.deepEqual(storedQueryTarget(null), {
      schema: undefined,
      instance: undefined,
      table: undefined,
    });
  });

  for (const [name, query, target] of RUNS) {
    it(`tells where a run pointed: ${name}`, async () => {
      await GetModel(QueryHistoryModel).insert(run(READER._id, query));
      const { items } = await controller.listHistory(
        READER,
        undefined,
        undefined,
      );
      const [listed] = items;
      assert.ok(listed);
      assert.deepEqual(listed.target, target);
      assert.equal("query" in listed, false, "a listed run has no query");
      const alone = await controller.getHistoryEntry(READER, listed.id);
      assert.deepEqual(alone.query, query, "a run read alone keeps it");
    });
  }
});
