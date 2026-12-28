import { strict as assert } from "node:assert";
import type { HTTPResult } from "@antelopejs/interface-api";
import { CROSS_INSTANCE, Schema } from "@antelopejs/interface-database";
import type { StagedObject } from "@antelopejs/interface-database/common";
import {
  GetModel,
  RegisterSchema,
  RegisterTable,
  Table,
} from "@antelopejs/interface-database-decorators";
import { User } from "@antelopejs/interface-dms/auth/db";
import { QueryHistoryModel } from "../db";
import { DatabaseQueryController } from "../routes/query";
import {
  affectedRows,
  containsMutation,
  describeUnknownQueryTarget,
  dryRun,
  readQueryTarget,
} from "../service/queryInspection";
import {
  isJsonObjectValue,
  type JsonObject,
  type JsonValue,
} from "../types/json";
import { isFunction, isObject } from "../utils/guards";
import { bodyText, queryFailure } from "./refusal";
import { encode } from "./stagedWire";

const SCHEMA = "query-console-qa";
const INSTANCE = "eu";
const FORGED_INSTANCE = "forged";
const USER = Object.assign(new User(), { _id: "query-console-user" });

@RegisterTable("tags", SCHEMA)
class ConsoleTag extends Table {
  declare _id: string;
  declare label: string;
}

/** Keeps the decorated class referenced: the decorator registers it. */
const TABLES = [ConsoleTag];

function schema() {
  const registered = Schema.get(SCHEMA);
  assert.ok(registered, "the test schema is registered");
  return registered;
}

function tags(instance?: string) {
  return schema().instance(instance).table("tags");
}

async function lastRun() {
  const { items } = await GetModel(QueryHistoryModel).listForUser(
    USER._id,
    1,
    0,
  );
  return items[0];
}

/**
 * Predicate bodies that are not staged values: decoded as plain objects,
 * the driver would read each as an always-true expression.
 */
const FORGED_BODIES: JsonValue[] = [
  { label: "kept" },
  { __cls: "NoSuchClass", stages: [] },
  { __cls: "ValueProxy" },
  { __cls: "ValueProxy", stages: [] },
  { stages: [] },
  { __cls: "ValueProxy", stages: [{ args: [] }] },
];

/** The query's filter predicate swapped for another body. */
function withPredicate(query: JsonObject, body: JsonValue): JsonObject {
  const { stages } = query;
  assert.ok(Array.isArray(stages), "the query has stages");
  const filter = stages.find(
    (stage) => isJsonObjectValue(stage) && stage.stage === "filter",
  );
  assert.ok(
    filter !== undefined && isJsonObjectValue(filter),
    "the query filters",
  );
  const { args } = filter;
  assert.ok(Array.isArray(args), "the filter has arguments");
  const [predicate] = args;
  assert.ok(
    predicate !== undefined && isJsonObjectValue(predicate),
    "the filter has a predicate",
  );
  const { args: predicateArgs } = predicate;
  assert.ok(Array.isArray(predicateArgs), "the predicate has arguments");
  predicateArgs[1] = body;
  return query;
}

async function assertRefused(query: JsonObject): Promise<void> {
  await assert.rejects(
    new DatabaseQueryController().execute(USER, {
      query,
      source: "forged",
      language: "aql",
    }),
    (error: HTTPResult) => {
      assert.equal(error.getStatus(), 400);
      const answer = queryFailure(error);
      assert.match(answer.message, /^Malformed query/);
      assert.equal(answer.durationMs, 0);
      return true;
    },
  );
}

describe("[integration] query console", () => {
  before(async () => {
    assert.equal(TABLES.length, 1);
    await RegisterSchema(SCHEMA);
    await schema()
      .createInstance(INSTANCE)
      .run()
      .catch(() => undefined);
    await tags(INSTANCE)
      .insert([
        { _id: "t1", label: "qa" },
        { _id: "t2", label: "qa" },
        { _id: "t3", label: "qa" },
        { _id: "t4", label: "kept" },
      ])
      .run();
  });

  after(async () => {
    await schema().destroyInstance(INSTANCE).run();
    await GetModel(QueryHistoryModel)
      .table.filter((d) => d.key("userId").eq(USER._id))
      .delete()
      .run();
  });

  it("counts the rows a mutation changed, not the rows it answered", async () => {
    assert.equal(affectedRows(3, 1, true), 3);
    assert.equal(affectedRows(0, 1, true), 0);
    assert.equal(affectedRows(undefined, 2, true), 2);
    assert.equal(affectedRows(7, 1, false), 1);

    const controller = new DatabaseQueryController();
    const qa = tags(INSTANCE).filter((row) => row.key("label").eq("qa"));
    const update = await controller.execute(USER, {
      query: encode(qa.update({ label: "qa-2" })),
      source: "update",
      language: "aql",
    });
    assert.equal(update.mutation, true);
    assert.equal(update.rowCount, 3);
    assert.equal((await lastRun())?.rowCount, 3);

    const none = await controller.execute(USER, {
      query: encode(qa.update({ label: "none" })),
      source: "update nothing",
      language: "aql",
    });
    assert.equal(none.rowCount, 0);

    const removal = await controller.execute(USER, {
      query: encode(
        tags(INSTANCE)
          .filter((row) => row.key("label").eq("qa-2"))
          .delete(),
      ),
      source: "delete",
      language: "aql",
    });
    assert.equal(removal.rowCount, 3);
    assert.equal(await tags(INSTANCE).count().run(), 1);
  });

  it("counts the rows a mutation answered when it answers no number", async () => {
    const controller = new DatabaseQueryController();
    const insert = await controller.execute(USER, {
      query: encode(
        tags(INSTANCE).insert([
          { _id: "t5", label: "extra" },
          { _id: "t6", label: "extra" },
        ]),
      ),
      source: "insert",
      language: "aql",
    });
    assert.equal(insert.mutation, true);
    assert.equal(insert.rowCount, 2);
    assert.equal(insert.rows.length, 2);
    assert.equal((await lastRun())?.rowCount, 2);
    await tags(INSTANCE)
      .filter((row) => row.key("label").eq("extra"))
      .delete()
      .run();
  });

  it("names an unknown instance instead of answering no row", async () => {
    assert.equal(
      await describeUnknownQueryTarget(readQueryTarget(tags(INSTANCE))),
      null,
    );
    assert.equal(
      await describeUnknownQueryTarget(readQueryTarget(tags())),
      null,
    );
    assert.equal(
      await describeUnknownQueryTarget(
        readQueryTarget(schema().instance(CROSS_INSTANCE).table("tags")),
      ),
      null,
    );
    const message = await describeUnknownQueryTarget(
      readQueryTarget(tags("zz")),
    );
    assert.match(message ?? "", /^Unknown instance "zz" in schema/);
    assert.match(message ?? "", /"eu"/);

    const controller = new DatabaseQueryController();
    await assert.rejects(
      controller.execute(USER, {
        query: encode(tags("zz").count()),
        source: "count zz",
        language: "aql",
      }),
      (error: HTTPResult) => {
        const body = queryFailure(error);
        assert.match(body.message, /Unknown instance "zz"/);
        return true;
      },
    );
    const run = await lastRun();
    assert.equal(run?.status, "error");
    assert.match(run?.error ?? "", /Unknown instance/);
  });
});

describe("[integration] a query that embeds another", () => {
  before(() => schema().createInstance(INSTANCE).run());

  after(() => schema().destroyInstance(INSTANCE).run());

  it("names an unknown table or instance a query embeds, which reads as an empty table", async () => {
    const controller = new DatabaseQueryController();
    const missing = schema().instance().table("tagz");
    const known = tags().union(tags(INSTANCE));
    const embedded = [
      [tags().union(missing), /^Unknown table "tagz" in schema/],
      [tags().union(tags().union(tags("zz"))), /^Unknown instance "zz"/],
      [
        tags().joinInner(
          missing,
          (left, right) => left.key("_id").eq(right.key("_id")),
          (left) => left,
        ),
        /^Unknown table "tagz" in schema/,
      ],
    ] as const;
    for (const [query, message] of embedded) {
      const body = { query: encode(query), source: "x", language: "aql" };
      await assert.rejects(
        controller.execute(USER, body),
        (error: HTTPResult) => message.test(queryFailure(error).message),
      );
      await assert.rejects(controller.dryRun(USER, body), (error: HTTPResult) =>
        message.test(bodyText(error)),
      );
    }
    const body = { query: encode(known), source: "x", language: "aql" };
    assert.equal((await controller.execute(USER, body)).mutation, false);
  });
});

const NOT_OPERATIONS = new Set([
  "constructor",
  "build",
  "stage",
  "callfunc",
  "run",
  "cursor",
]);

const READS = [
  "avg",
  "between",
  "cast",
  "changes",
  "count",
  "default",
  "distinct",
  "do",
  "filter",
  "get",
  "getAll",
  "group",
  "instance",
  "join",
  "joinInner",
  "key",
  "listInstances",
  "lookup",
  "map",
  "max",
  "min",
  "nth",
  "orderBy",
  "pluck",
  "slice",
  "sum",
  "table",
  "union",
  "waitForIndexes",
  "without",
];

const REVISION = {
  type: "delete",
  revisionField: "label",
  expectedRevision: "qa",
} as const;

type Argument =
  | string
  | typeof REVISION
  | ((value: StagedObject) => StagedObject);

type Operation = (this: StagedObject, ...values: Argument[]) => StagedObject;

function isOperation(value: unknown): value is Operation {
  return isFunction(value);
}

function operationsOf(staged: StagedObject): [string, Operation][] {
  const operations: [string, Operation][] = [];
  for (
    let owner: unknown = Object.getPrototypeOf(staged);
    isObject(owner) && owner !== Object.prototype;
    owner = Object.getPrototypeOf(owner)
  ) {
    for (const [name, { value }] of Object.entries(
      Object.getOwnPropertyDescriptors(owner),
    )) {
      if (isOperation(value) && !NOT_OPERATIONS.has(name)) {
        operations.push([name, value]);
      }
    }
  }
  return operations;
}

function apply(
  staged: StagedObject,
  name: string,
  operation: Operation,
): StagedObject {
  const callback = (value: StagedObject) => value;
  return name === "atomicMutation"
    ? operation.call(staged, "t1", REVISION)
    : operation.call(staged, callback, callback, callback);
}

describe("[integration] query console: what counts as a write", () => {
  const KEPT = "kept";
  const ADDED = "added";
  const controller = new DatabaseQueryController();
  const instances = async () => (await schema().listInstances().run()).sort();
  const send = (staged: StagedObject, source: string) =>
    controller.execute(USER, {
      query: encode(staged),
      source,
      language: "aql",
    });
  const measure = (staged: StagedObject) =>
    controller.dryRun(USER, {
      query: encode(staged),
      source: "measure",
      language: "aql",
    });

  beforeEach(async () => {
    await schema().createInstance(KEPT).run();
    await tags(KEPT).insert({ _id: "k1", label: "kept" }).run();
  });

  afterEach(async () => {
    await schema().destroyInstance(KEPT).run();
    await schema().destroyInstance(ADDED).run();
  });

  it("holds every operation of the Database interface but the reads listed here", () => {
    const starts = [
      schema(),
      schema().instance(),
      tags(),
      tags().get("t1"),
      tags().count(),
    ];
    const reads = starts.flatMap((staged) =>
      operationsOf(staged)
        .filter(
          ([name, operation]) =>
            !containsMutation(apply(staged, name, operation)),
        )
        .map(([name]) => name),
    );
    assert.deepEqual([...new Set(reads)].sort(), READS);
  });

  it("measures a created instance as an insert and a removed one as a delete, names it, and changes nothing", async () => {
    const before = await instances();
    const added = await measure(schema().createInstance(ADDED));
    assert.equal(added.operation, "insert");
    assert.equal(added.rows, null);
    assert.equal(added.instance, ADDED);
    const removed = await measure(schema().destroyInstance(KEPT));
    assert.equal(removed.operation, "delete");
    assert.equal(removed.rows, null);
    assert.equal(removed.instance, KEPT);
    assert.deepEqual(await instances(), before);
    assert.equal(await tags(KEPT).count().run(), 1);
  });

  it("runs a created and a removed instance as writes, in the answer and in the history", async () => {
    const added = await send(schema().createInstance(ADDED), "create");
    assert.equal(added.mutation, true);
    assert.equal((await lastRun())?.mutation, true);
    assert.ok((await instances()).includes(ADDED));
    const removed = await send(schema().destroyInstance(KEPT), "destroy");
    assert.equal(removed.mutation, true);
    assert.equal((await lastRun())?.mutation, true);
    assert.ok(!(await instances()).includes(KEPT));
  });

  it("measures an atomic mutation as the update or the delete it asks for", async () => {
    const removal = await dryRun(tags(KEPT).atomicMutation("k1", REVISION));
    assert.equal(removal.operation, "delete");
    assert.equal(removal.rows, null);
    const change = await dryRun(
      tags(KEPT).atomicMutation("k1", {
        ...REVISION,
        type: "update",
        nextRevision: "changed",
        patch: {},
      }),
    );
    assert.equal(change.operation, "update");
    assert.equal(change.rows, null);
  });
});

describe("[integration] query console: malformed bodies", () => {
  before(async () => {
    await schema()
      .createInstance(FORGED_INSTANCE)
      .run()
      .catch(() => undefined);
    await tags(FORGED_INSTANCE)
      .insert([
        { _id: "f1", label: "kept" },
        { _id: "f2", label: "other" },
      ])
      .run();
  });

  after(async () => {
    await schema().destroyInstance(FORGED_INSTANCE).run();
  });

  it("refuses a malformed predicate instead of writing every row", async () => {
    const before = await tags(FORGED_INSTANCE).count().run();
    assert.ok(before > 0, "the table holds rows to protect");
    const kept = tags(FORGED_INSTANCE).filter((row) =>
      row.key("label").eq("kept"),
    );
    const writes = [kept.delete(), kept.update({ label: "overwritten" })];
    for (const write of writes) {
      for (const body of FORGED_BODIES) {
        await assertRefused(withPredicate(encode(write), body));
      }
    }
    assert.equal(await tags(FORGED_INSTANCE).count().run(), before);
    const overwritten = await tags(FORGED_INSTANCE)
      .filter((row) => row.key("label").eq("overwritten"))
      .count()
      .run();
    assert.equal(overwritten, 0);
  });
});
