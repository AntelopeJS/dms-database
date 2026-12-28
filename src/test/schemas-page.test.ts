import { strict as assert } from "node:assert";
import { mock } from "node:test";
import { Schema } from "@antelopejs/interface-database";
import {
  RegisterSchema,
  RegisterTable,
  Table,
} from "@antelopejs/interface-database-decorators";
import { User } from "@antelopejs/interface-dms/auth/db";
import { DatabaseTablesController } from "../routes/tables";
import {
  decodeInstanceParam,
  parseHasFlags,
  readSchemaFilters,
} from "../service/schemaFilters";
import { SEED_HOOK_TIMEOUT_MS } from "./helpers/timeouts";
import { readsOf } from "./ownDatabase";

const SCHEMA = "schemas-page-shop";
const CACHES_EXPIRED_MS = 60_000;
const USER = Object.assign(new User(), {
  _id: "schemas-page-user",
  language: "en",
});

@RegisterTable("invoices", SCHEMA)
class SchemasPageInvoice extends Table {
  declare _id: string;
  declare number: string;
  declare coupon_id: string | null;
}

/** Keeps the decorated class referenced: the decorator registers it. */
const TABLES = [SchemasPageInvoice];

function shop() {
  const schema = Schema.get(SCHEMA);
  assert.ok(schema, "the test schema is registered");
  return schema;
}

async function seed(): Promise<void> {
  assert.equal(TABLES.length, 1);
  await RegisterSchema(SCHEMA);
  await shop()
    .instance()
    .table("invoices")
    .insert([
      { _id: "inv-1", number: "F-1", coupon_id: "cpn_SPRING5" },
      { _id: "inv-2", number: "F-2", coupon_id: null },
    ])
    .run();
}

async function cleanUp(): Promise<void> {
  await shop().instance().table("invoices").delete().run();
}

describe("[integration] Schemas page", () => {
  before(async function () {
    this.timeout(SEED_HOOK_TIMEOUT_MS);
    await seed();
  });
  after(cleanUp);

  function listed(q: string) {
    return new DatabaseTablesController().source(
      USER,
      `is:${SCHEMA}`,
      undefined,
      `is:${q}`,
      undefined,
    );
  }

  it("samples no table the filter or the asked row leaves out", async () => {
    mock.timers.enable({ apis: ["Date"], now: Date.now() + CACHES_EXPIRED_MS });
    try {
      const reads = await readsOf(/dms-core/, async () => {
        assert.equal((await listed("coupon")).total, 1);
        await new DatabaseTablesController().sourceRow(
          USER,
          `${SCHEMA}::invoices`,
        );
      });
      assert.equal(reads, 0);
    } finally {
      mock.timers.reset();
    }
  });
});

describe("Schemas filter bar parameters", () => {
  it("reads the default instance, every instance and named ones", () => {
    assert.deepEqual(decodeInstanceParam(undefined), { kind: "default" });
    assert.deepEqual(decodeInstanceParam(""), { kind: "default" });
    assert.deepEqual(decodeInstanceParam("all"), { kind: "all" });
    assert.deepEqual(decodeInstanceParam("default"), {
      kind: "named",
      id: "default",
    });
    assert.deepEqual(decodeInstanceParam("eu"), { kind: "named", id: "eu" });
  });

  it("keeps known structure flags, once each", () => {
    assert.deepEqual(parseHasFlags("empty, relations,bogus,empty"), [
      "relations",
      "empty",
    ]);
    assert.deepEqual(parseHasFlags(undefined), []);
  });

  it("reads the hidden filters the table view sends", () => {
    const filters = readSchemaFilters({
      scope: "is:shop",
      instance: "is:",
      q: "is: invoice ",
      has: undefined,
    });
    assert.equal(filters.scope, "shop");
    assert.deepEqual(filters.instance, { kind: "default" });
    assert.equal(filters.q, "invoice");
    assert.deepEqual(filters.has, []);
  });
});
