import { strict as assert } from "node:assert";
import { Schema } from "@antelopejs/interface-database";
import type { StagedObject } from "@antelopejs/interface-database/common";
import { GetModel } from "@antelopejs/interface-database-decorators";
import { User } from "@antelopejs/interface-dms/auth/db";
import { runSavedQueryAction } from "../automation/savedQuery";
import { SavedQueryModel } from "../db";
import { DatabaseQueryController } from "../routes/query";
import type { JsonObject, JsonValue } from "../types/json";
import { refusal } from "./refusal";
import { encode } from "./stagedWire";

interface Order {
  _id: string;
  status: string;
  total: number;
  tags: string[];
}

const SCHEMA = "query-callback-values";
const USER = Object.assign(new User(), { _id: "query-callback-values-user" });
const schema = new Schema<{ orders: Order; statuses: { _id: string } }>(
  SCHEMA,
  {
    orders: {
      fields: {
        _id: "string",
        status: "string",
        total: "number",
        tags: ["string"],
      },
      indexes: { status: {} },
    },
    statuses: { fields: { _id: "string" }, indexes: {} },
  },
);
const orders = () => schema.instance().table("orders");
const statuses = () => schema.instance().table("statuses");

function send(query: JsonObject) {
  return new DatabaseQueryController().execute(USER, {
    query,
    source: "callback",
    language: "aql",
  });
}

async function rowsOf(staged: StagedObject) {
  const { rows } = await send(encode(staged));
  return rows;
}

async function savedRowsOf(staged: StagedObject) {
  const now = new Date();
  const [queryId] = await GetModel(SavedQueryModel).insert({
    userId: USER._id,
    name: "callback",
    description: "",
    query: encode(staged),
    source: "callback",
    language: "aql",
    shared: false,
    createdAt: now,
    updatedAt: now,
  });
  assert.ok(queryId);
  const { rows } = await runSavedQueryAction.execute(
    { queryId },
    {
      procedureId: "query-callback-values",
      runId: "run",
      nodeId: "query",
      log: () => undefined,
    },
  );
  return rows;
}

function withCallbacks(stage: string, ...args: JsonValue[]): JsonObject {
  return {
    __cls: "Stream",
    stages: [
      { stage: "schema", options: { id: SCHEMA }, args: [] },
      { stage: "instance", options: {}, args: [] },
      { stage: "table", options: { id: "orders" }, args: [] },
      { stage, options: { innerOnly: true }, args },
    ],
  };
}

function callback(body: JsonValue): JsonObject {
  return { stage: "func", args: [[0, 1], body] };
}

describe("[integration] the values a callback of a query returns", () => {
  beforeEach(async () => {
    await orders().delete().run();
    await statuses().delete().run();
    await orders()
      .insert([
        { _id: "a", status: "paid", total: 3, tags: ["x", "y"] },
        { _id: "b", status: "paid", total: 5, tags: [] },
      ])
      .run();
    await statuses().insert({ _id: "paid" }).run();
  });

  it("answers the records a map writes, from the console and from a saved query", async () => {
    const ids = orders()
      .orderBy("_id")
      .map((row) => ({ id: row.key("_id") }));
    const rows = [{ id: "a" }, { id: "b" }];
    assert.deepEqual(await rowsOf(ids), rows);
    assert.deepEqual(await savedRowsOf(ids), rows);
  });

  it("answers nested records and arrays, and keeps a text that starts with $ as text", async () => {
    const nested = orders()
      .getAll("a")
      .map((row) => ({
        order: { id: row.key("_id"), kind: "$total" },
        both: [row.key("_id"), [row.key("total"), 1, true]],
      }));
    const rows = [
      { order: { id: "a", kind: "$total" }, both: ["a", [3, 1, true]] },
    ];
    assert.deepEqual(await rowsOf(nested), rows);
    assert.deepEqual(await savedRowsOf(nested), rows);
    assert.deepEqual(
      await rowsOf(
        orders()
          .getAll("a")
          .map((row) => [row.key("_id"), row.key("total")]),
      ),
      [{ value: ["a", 3] }],
    );
  });

  it("answers the records of every other callback that answers a value: group, join, do, a list's map and an update", async () => {
    assert.deepEqual(
      await rowsOf(
        orders().group("status", (group, status) => ({
          status,
          orders: group.count(),
        })),
      ),
      [{ status: "paid", orders: 2 }],
    );
    assert.deepEqual(
      await rowsOf(
        statuses().joinInner(
          orders().getAll("b"),
          (status, order) => status.key("_id").eq(order.key("status")),
          (status, order) => ({ status: status.key("_id"), order }),
        ),
      ),
      [
        {
          status: "paid",
          order: {
            _id: "b",
            _instance: null,
            status: "paid",
            total: 5,
            tags: [],
          },
        },
      ],
    );
    assert.deepEqual(
      await rowsOf(
        orders()
          .get("a")
          .do((row) => ({
            tags: row.key("tags").map((tag) => ({ tag })),
          })),
      ),
      [{ tags: [{ tag: "x" }, { tag: "y" }] }],
    );
    const update = await send(
      encode(orders().update((row) => ({ total: row.key("total").mul(2) }))),
    );
    assert.equal(update.rowCount, 2);
    assert.equal(await orders().sum("total").run(), 16);
  });
});

describe("[integration] the values a callback of a query cannot return", () => {
  it("refuses a record where a callback answers true or false, and a body that is not a value of a query", async () => {
    const paid = { paid: true };
    const right = encode(statuses());
    const row: JsonObject = {
      __cls: "ValueProxy",
      stages: [{ stage: "arg", args: [0] }],
    };
    const filtered: JsonObject = {
      __cls: "ValueProxy",
      stages: [
        { stage: "arg", args: [0] },
        { stage: "obj_index", args: ["tags"] },
        { stage: "arr_filter", args: [callback(paid)] },
      ],
    };
    const queries = [
      withCallbacks("filter", callback(paid)),
      withCallbacks("filter", callback([row])),
      withCallbacks("join", right, callback(paid), callback(row)),
      withCallbacks("map", callback(filtered)),
      withCallbacks("map", callback({ total: { $add: [40, 2] } })),
      withCallbacks("map", callback([{ $add: [40, 2] }])),
      withCallbacks("map", callback({ id: { __cls: "ValueProxy" } })),
      withCallbacks("map", callback({ __cls: "NoSuchClass", stages: [] })),
      withCallbacks("map", callback({ id: { stages: [] } })),
    ];
    for (const query of queries) {
      const { status, message } = await refusal(send(query));
      assert.equal(status, 400);
      assert.match(message, /Malformed query: invalid function body/);
    }
  });
});
