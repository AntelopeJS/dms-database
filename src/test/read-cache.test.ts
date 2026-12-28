import { strict as assert } from "node:assert";
import { mock } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import {
  Query,
  Schema,
  type SchemaDefinition,
} from "@antelopejs/interface-database";
import { OWN_DATABASE } from "../service/database";
import { getStorageStats } from "../service/health";
import {
  getTableElementCount,
  listSchemaSummaries,
  listSchemaSummariesWithStats,
} from "../service/introspect";
import { listSchemaCards } from "../service/overview";
import { listRowReferences } from "../service/references";
import { ReadCache } from "../utils/readCache";
import { readsOf } from "./ownDatabase";

const LONG_MS = 60_000;
const SHORT_MS = 20;

function hung(): Promise<string> {
  return new Promise(() => undefined);
}

describe("reads shared by the requests that ask at the same time", () => {
  it("answers a request that joins a hung read from a read of its own", async () => {
    const cache = new ReadCache<string>(LONG_MS, SHORT_MS);
    void cache.read("rows", hung);
    assert.equal(
      await cache.read("rows", () => Promise.resolve("second")),
      "second",
    );
  });

  it("takes the slow read's answer when it comes before the newer one's", async () => {
    const cache = new ReadCache<string>(LONG_MS, SHORT_MS);
    void cache.read("rows", () => sleep(SHORT_MS * 4, "slow"));
    assert.equal(await cache.read("rows", hung), "slow");
  });

  it("reads again after a failed read, which it does not keep", async () => {
    const cache = new ReadCache<string>(LONG_MS, LONG_MS);
    await assert.rejects(
      cache.read("rows", () => Promise.reject(new Error("refused"))),
    );
    assert.equal(
      await cache.read("rows", () => Promise.resolve("back")),
      "back",
    );
  });

  it("keeps an answer from the start of its read, not from its end", async () => {
    const cache = new ReadCache<string>(SHORT_MS, LONG_MS);
    await cache.read("rows", () => sleep(SHORT_MS * 2, "old"));
    assert.equal(await cache.read("rows", () => Promise.resolve("new")), "new");
  });
});

describe("[integration] a table two requests describe at the same time", () => {
  const shared = new Schema<{ events: { _id: string } }>("shared-reads", {
    events: { fields: { _id: "string" }, indexes: {} },
  });
  const databaseNamed = (connection: string) => ({
    ...OWN_DATABASE,
    connection,
    schemas: () => new Map([["shared-reads", shared]]),
  });

  before(() => shared.instance().table("events").insert({ _id: "e1" }).run());

  after(() => shared.instance().table("events").delete().run());

  it("is sampled once and counted once", async () => {
    const db = databaseNamed("shared-reads");
    const reads = await readsOf(/shared-reads/, async () => {
      const describe = () =>
        Promise.all([
          listSchemaSummaries(db),
          getTableElementCount(db, "shared-reads", "events"),
        ]);
      const [first, second] = await Promise.all([describe(), describe()]);
      assert.deepEqual(first, second);
      assert.equal(first[1], 1);
    });
    assert.equal(reads, 2);
  });

  it("is counted, not sampled, for what shows none of its columns", async () => {
    const db = databaseNamed("counted-only");
    const reads = await readsOf(/shared-reads/, async () => {
      const { totalRows } = await getStorageStats(db);
      assert.equal(totalRows, 1);
      assert.equal((await listSchemaCards(db)).length, 1);
      const row = new Map([["_id", "e1"]]);
      await listRowReferences(db, "shared-reads", "events", row, undefined);
    });
    assert.equal(reads, 1);
  });

  it("is counted again after a count that failed, on its own and in the figures of its schema", async () => {
    const db = databaseNamed("failed-counts");
    const figures = async () => {
      const [summary] = await listSchemaSummariesWithStats(db);
      const rows = await getTableElementCount(db, "shared-reads", "events");
      return { rows, total: summary?.stats.elementCount };
    };
    const refused = mock.method(Query.prototype, "run", () =>
      Promise.reject(new Error("connection closed")),
    );
    try {
      assert.deepEqual(await figures(), { rows: 0, total: 0 });
    } finally {
      refused.mock.restore();
    }
    assert.deepEqual(await figures(), { rows: 1, total: 1 });
  });
});

describe("[integration] the totals of a database of many schemas", () => {
  const original = Object.getOwnPropertyDescriptor(Query.prototype, "run");
  assert.ok(original);
  let running = 0;
  let most = 0;

  before(() => {
    Query.prototype.run = async function () {
      running += 1;
      most = Math.max(most, running);
      await sleep(SHORT_MS);
      running -= 1;
      return 0;
    };
  });

  after(() => Object.defineProperty(Query.prototype, "run", original));

  const tablesOf = (count: number) =>
    Array.from({ length: count }, (_, index) => `t${index}`);

  async function totals(connection: string, sizes: number[]) {
    const schemas = new Map(
      sizes.map((size, at) => {
        const id = `${connection}-${at}`;
        const definition: SchemaDefinition = {};
        for (const name of tablesOf(size))
          definition[name] = { fields: { _id: "string" }, indexes: {} };
        return [id, new Schema(id, definition)];
      }),
    );
    most = 0;
    const { storage } = await getStorageStats({
      ...OWN_DATABASE,
      connection,
      schemas: () => schemas,
    });
    return {
      most,
      listed: storage.map(({ schema, table }) => `${schema}.${table}`),
    };
  }

  it("count 20 tables at once across schemas, which one schema after another or every table at once gets wrong, listed as declared", async () => {
    assert.deepEqual(await totals("small-schemas", [15, 15, 15]), {
      most: 20,
      listed: [0, 1, 2].flatMap((at) =>
        tablesOf(15).map((name) => `small-schemas-${at}.${name}`),
      ),
    });
  });

  it("count a schema of more tables at once, which a limit of 20 on every database slows down", async () => {
    assert.equal((await totals("large-schema", [30, 5])).most, 30);
  });
});
