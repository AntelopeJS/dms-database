import { strict as assert } from "node:assert";
import { Schema } from "@antelopejs/interface-database";
import {
  RegisterSchema,
  RegisterTable,
  Relation,
  Table,
} from "@antelopejs/interface-database-decorators";
import { OWN_DATABASE } from "../service/database";
import { listRowReferences } from "../service/references";

const SCHEMA = "references-qa";

@RegisterTable("customers", SCHEMA)
class Customer extends Table {
  declare _id: string;
  declare code: string | null;
}

@RegisterTable("orders", SCHEMA)
class Order extends Table {
  declare _id: string;
  @Relation({ to: () => Customer, toField: "code" })
  declare customer_code: string | null;
  @Relation({ to: () => Customer, many: true })
  declare watcher_ids: string[] | null;
}

/** Keeps the decorated classes referenced: the decorator registers them. */
const TABLES = [Customer, Order];

function orders() {
  const schema = Schema.get(SCHEMA);
  assert.ok(schema, "the test schema is registered");
  return schema.instance().table("orders");
}

/** The rows that point at a customer, by relation column. */
async function pointingAt(customer: Record<string, string | null>) {
  const references = await listRowReferences(
    OWN_DATABASE,
    SCHEMA,
    "customers",
    new Map(Object.entries(customer)),
    undefined,
  );
  return Object.fromEntries(
    references.map(({ field, toField, count }) => [
      `${field} -> ${toField}`,
      count,
    ]),
  );
}

describe("[integration] the rows that point at a row", () => {
  before(async () => {
    assert.equal(TABLES.length, 2);
    await RegisterSchema(SCHEMA);
    await orders()
      .insert([
        { _id: "o1", customer_code: "ACME", watcher_ids: ["c1", "c2"] },
        { _id: "o2", customer_code: null, watcher_ids: null },
        { _id: "o3" },
        ...["c1", 7, true, { c1: "c1" }, [["c1"]]].map((held, index) => ({
          _id: `odd-${index}`,
          watcher_ids: held,
        })),
      ])
      .run();
  });

  after(async () => {
    await orders().delete().run();
  });

  it("counts a list of keys when other rows hold no list, or a value that is none, which a store refuses to search", async () => {
    assert.deepEqual(await pointingAt({ _id: "c1", code: "ACME" }), {
      "customer_code -> code": 1,
      "watcher_ids -> _id": 1,
    });
  });

  it("counts no row for a value the row does not hold, which a comparison with null answers with every empty row", async () => {
    const none = { "customer_code -> code": 0, "watcher_ids -> _id": 0 };
    assert.deepEqual(await pointingAt({ _id: "c9", code: null }), none);
    assert.deepEqual(await pointingAt({ _id: "c9" }), none);
  });
});
