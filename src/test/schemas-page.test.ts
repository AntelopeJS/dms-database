import { strict as assert } from "node:assert";
import { mock } from "node:test";
import { Schema } from "@antelopejs/interface-database";
import {
  RegisterSchema,
  RegisterTable,
  Table,
} from "@antelopejs/interface-database-decorators";
import { User } from "@antelopejs/interface-dms/auth/db";
import { DatabaseSchemasPage } from "../pages/schemas";
import { DatabaseTablesController } from "../routes/tables";
import { OWN_DATABASE } from "../service/database";
import { listSchemaSummaries } from "../service/introspect";
import {
  decodeInstanceParam,
  parseHasFlags,
  readSchemaFilters,
} from "../service/schemaFilters";
import { SEED_HOOK_TIMEOUT_MS } from "./helpers/timeouts";
import { readsOf } from "./ownDatabase";

/**
 * The Schemas page: rows counted across instances (S-7), columns holding
 * `null` shown nullable (S-8), and the filter bar's filters on the source.
 */
const SCHEMA = "schemas-page-shop";
const REGIONS = ["eu", "us"];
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

/** A schema whose rows all live in a named instance, one per tenant. */
const TENANTED = "schemas-page-tenanted";
const TENANT = "tenant-1";

@RegisterTable("credit_notes", TENANTED)
class SchemasPageCreditNote extends Table {
  declare _id: string;
  declare amount: number;
}

/** Keeps the decorated classes referenced: the decorator registers them. */
const TABLES = [SchemasPageInvoice, SchemasPageCreditNote];

function shop() {
  const schema = Schema.get(SCHEMA);
  assert.ok(schema, "the test schema is registered");
  return schema;
}

async function seed(): Promise<void> {
  assert.equal(TABLES.length, 2);
  await RegisterSchema(SCHEMA);
  await shop()
    .instance()
    .table("invoices")
    .insert([
      { _id: "inv-1", number: "F-1", coupon_id: "cpn_SPRING5" },
      { _id: "inv-2", number: "F-2", coupon_id: null },
    ])
    .run();
  for (const region of REGIONS) {
    await shop()
      .createInstance(region)
      .run()
      .catch(() => undefined);
    const rows = [1, 2].map((index) => ({
      _id: `${region}-inv-${index}`,
      number: `F-${region}-${index}`,
      coupon_id: index === 1 ? "cpn_AUTUMN10" : null,
    }));
    await shop().instance(region).table("invoices").insert(rows).run();
  }
}

async function cleanUp(): Promise<void> {
  for (const region of REGIONS) await shop().destroyInstance(region).run();
  await shop().instance().table("invoices").delete().run();
}

describe("[integration] Schemas page", () => {
  before(async function () {
    this.timeout(SEED_HOOK_TIMEOUT_MS);
    await seed();
  });
  after(cleanUp);

  function listed(bar: { instance?: string; q?: string; has?: string } = {}) {
    const asFilter = (value?: string) => (value ? `is:${value}` : undefined);
    return new DatabaseTablesController().source(
      USER,
      `is:${SCHEMA}`,
      asFilter(bar.instance),
      asFilter(bar.q),
      asFilter(bar.has),
    );
  }

  it("lists a table's rows in every instance", async () => {
    const { results, total, all } = await listed({ instance: "all" });
    assert.deepEqual(
      results.map((row) => [row.name, row.elementCount]),
      [["invoices", 6]],
    );
    assert.equal(total, 1);
    assert.ok(all >= 1, "counts every registered table");
  });

  it("counts the rows of the instance the bar picked", async () => {
    const named = await listed({ instance: "eu" });
    assert.deepEqual(
      named.results.map((row) => row.elementCount),
      [2],
    );
    const fallback = await listed();
    assert.deepEqual(
      fallback.results.map((row) => row.elementCount),
      [2],
    );
  });

  it("finds a table by one of its column names", async () => {
    assert.equal((await listed({ q: "COUPON" })).total, 1);
    assert.equal((await listed({ q: "no-such-column" })).total, 0);
  });

  it("filters on structure and on empty tables", async () => {
    assert.equal((await listed({ has: "relations" })).total, 0);
    assert.equal((await listed({ has: "modifiers" })).total, 0);
    assert.equal((await listed({ has: "empty", instance: "all" })).total, 0);
    assert.equal(
      (await listed({ has: "empty", instance: "no-such-instance" })).total,
      1,
    );
  });

  it("samples no table the filter or the asked row leaves out", async () => {
    mock.timers.enable({ apis: ["Date"], now: Date.now() + CACHES_EXPIRED_MS });
    try {
      const reads = await readsOf(/dms-core/, async () => {
        assert.equal((await listed({ q: "coupon" })).total, 1);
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

  it("searches a schema's named instances", async () => {
    const controller = new DatabaseTablesController();
    assert.deepEqual(await controller.instances(USER, SCHEMA, "U", undefined), {
      instances: ["eu", "us"],
      total: 2,
    });
    assert.deepEqual(await controller.instances(USER, SCHEMA, undefined, "1"), {
      instances: ["eu"],
      total: 2,
    });
    await assert.rejects(
      controller.instances(USER, "no-such-schema", undefined, undefined),
      (error: { getStatus(): number }) => error.getStatus() === 404,
    );
  });

  it("types a column holding null as nullable", async () => {
    const summary = (await listSchemaSummaries(OWN_DATABASE)).find(
      (item) => item.id === SCHEMA,
    );
    const fields = summary?.tables.find(
      (table) => table.name === "invoices",
    )?.fields;
    assert.deepEqual(fields?.coupon_id, {
      kind: "union",
      members: [{ kind: "string" }, { kind: "null" }],
    });
    assert.deepEqual(fields?.number, { kind: "string" });
  });
});

describe("[integration] Schemas page on a tenanted schema", () => {
  function tenanted() {
    const schema = Schema.get(TENANTED);
    assert.ok(schema, "the tenanted schema is registered");
    return schema;
  }

  before(async () => {
    await RegisterSchema(TENANTED);
    await tenanted()
      .createInstance(TENANT)
      .run()
      .catch(() => undefined);
    await tenanted()
      .instance(TENANT)
      .table("credit_notes")
      .insert([{ _id: "cn-1", amount: 5 }])
      .run();
  });
  after(() => tenanted().destroyInstance(TENANT).run());

  it("types the columns of a table whose rows are all in a named instance", async () => {
    const summary = (await listSchemaSummaries(OWN_DATABASE)).find(
      (item) => item.id === TENANTED,
    );
    const fields = summary?.tables.find(
      (table) => table.name === "credit_notes",
    )?.fields;
    assert.deepEqual(fields?.amount, { kind: "number" });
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

describe("Schemas page inspector", () => {
  it("opens on a single click on a row, and from the row menu", async () => {
    const { options } = await DatabaseSchemasPage.tables.serialize();
    assert.ok(options, "the table serializes its options");
    assert.equal(options.rowClick, "single");
    const inspect = options.rowActions?.custom?.find(
      (action) => action.label === "$dms_database.schemas.actions.inspect",
    );
    assert.ok(inspect, "the row menu offers Inspect");
    assert.equal(inspect.isDefault, true);
    assert.equal(inspect.deepLink, true);
    assert.deepEqual(
      {
        type: inspect.target.type,
        direction: "direction" in inspect.target && inspect.target.direction,
        rowTitle: "rowTitle" in inspect.target && inspect.target.rowTitle,
        positionLabel:
          "positionLabel" in inspect.target && inspect.target.positionLabel,
      },
      {
        type: "drawer",
        direction: "right",
        rowTitle: "{name}",
        positionLabel: "$dms_database.schemas.inspector.position",
      },
    );
  });
});
