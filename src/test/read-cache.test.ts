import { strict as assert } from "node:assert";
import { setTimeout as sleep } from "node:timers/promises";
import { Schema } from "@antelopejs/interface-database";
import { OWN_DATABASE } from "../service/database";
import {
  getTableElementCount,
  listSchemaSummaries,
} from "../service/introspect";
import { ReadCache } from "../utils/readCache";
import { withOwnDatabase } from "./ownDatabase";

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
  const db = {
    ...OWN_DATABASE,
    connection: "shared-reads",
    schemas: () => new Map([["shared-reads", shared]]),
  };

  before(() => shared.instance().table("events").insert({ _id: "e1" }).run());

  after(() => shared.instance().table("events").delete().run());

  it("is sampled once and counted once", async () => {
    const reads = await withOwnDatabase(async (own) => {
      await own.command({ profile: 0 });
      await own.dropCollection("system.profile");
      await own.command({ profile: 2 });
      try {
        const describe = () =>
          Promise.all([
            listSchemaSummaries(db),
            getTableElementCount(db, "shared-reads", "events"),
          ]);
        const [first, second] = await Promise.all([describe(), describe()]);
        assert.deepEqual(first, second);
        assert.equal(first[1], 1);
      } finally {
        await own.command({ profile: 0 });
      }
      return own
        .collection("system.profile")
        .countDocuments({ ns: /shared-reads/ });
    });
    assert.equal(reads, 2);
  });
});
