import { strict as assert } from "node:assert";
import { mock } from "node:test";
import { setImmediate as settle } from "node:timers/promises";
import {
  Query,
  Schema,
  type SchemaDefinition,
} from "@antelopejs/interface-database";
import {
  type Database,
  externalDatabase,
  OWN_DATABASE,
} from "../service/database";
import {
  getTableElementCount,
  listSchemaSummaries,
} from "../service/introspect";

const SCHEMA = "silent-database-qa";
const STEP_MS = 250;
const NEVER = Number.POSITIVE_INFINITY;
const ROWS = 7;

const definition: SchemaDefinition = {};
for (const table of ["first", "slow", "other"])
  definition[table] = { fields: { _id: "string" }, indexes: {} };
const schemas = () => new Map([[SCHEMA, new Schema(SCHEMA, definition)]]);

/** How long the probe, and each table's reads, take to answer. */
interface Delays {
  probe: number;
  slow?: number;
  others: number;
}

describe("[integration] an external database that answers late or not at all", () => {
  const original = Object.getOwnPropertyDescriptor(Query.prototype, "run");
  assert.ok(original);
  let delays: Delays = { probe: 0, others: 0 };
  let probes = 0;

  before(() => {
    Query.prototype.run = async function () {
      const names = this.stages.map(({ stage }) => stage);
      const isSlow = this.stages.some(
        (stage) => stage.stage === "table" && stage.options?.id === "slow",
      );
      const isProbe = names.includes("slice") && names.includes("count");
      if (isProbe) probes += 1;
      const tableDelay = isSlow
        ? (delays.slow ?? delays.others)
        : delays.others;
      const delay = isProbe ? delays.probe : tableDelay;
      if (delay === NEVER) return new Promise(() => undefined);
      await new Promise((resolve) => setTimeout(resolve, delay));
      return names.includes("count") ? ROWS : [{ _id: "r1", seen: 1 }];
    };
  });

  beforeEach(() => {
    probes = 0;
    mock.timers.enable({ apis: ["setTimeout", "Date"], now: Date.now() });
  });

  afterEach(() => mock.timers.reset());

  after(() => Object.defineProperty(Query.prototype, "run", original));

  async function timed<T>(read: Promise<T>, limitMs = 20_000) {
    let ms = 0;
    const answered = read.then((answer) => ({ answer, ms }));
    while (ms <= limitMs) {
      mock.timers.tick(0);
      const done = await Promise.race([answered, settle(undefined)]);
      if (done) return done;
      mock.timers.tick(STEP_MS);
      ms += STEP_MS;
    }
    return { answer: undefined, ms };
  }

  const countOf = (db: Database, table: string) =>
    getTableElementCount(db, SCHEMA, table);

  it("shows the rows of one whose every read takes 4 seconds, which a probe of 3 seconds alone calls empty", async () => {
    delays = { probe: 4_000, others: 4_000 };
    const db = externalDatabase("silent-late", schemas);
    assert.deepEqual(await timed(countOf(db, "slow")), {
      answer: ROWS,
      ms: 4_000,
    });
  });

  it("waits for a table that takes 12 seconds while the probe answers, which a deadline on the read calls empty", async () => {
    delays = { probe: 0, slow: 12_000, others: 0 };
    const db = externalDatabase("silent-one-table", schemas);
    assert.equal((await timed(countOf(db, "slow"))).answer, ROWS);
  });

  it("waits while other reads answer and the probe does not, which the probe alone calls silent", async () => {
    delays = { probe: NEVER, slow: 12_000, others: 8_000 };
    const db = externalDatabase("silent-probe-only", schemas);
    const slow = countOf(db, "slow");
    void countOf(db, "other");
    assert.equal((await timed(slow)).answer, ROWS);
  });

  it("shows no row after 10 seconds without any answer, then after 3, and the declared columns", async () => {
    delays = { probe: NEVER, others: NEVER };
    const db = externalDatabase("silent-down", schemas);
    assert.deepEqual(await timed(countOf(db, "slow")), {
      answer: 0,
      ms: 10_000,
    });
    const { answer, ms } = await timed(listSchemaSummaries(db));
    assert.equal(ms, 3_000);
    assert.ok(answer);
    assert.deepEqual(
      answer[0].tables.map(({ fields }) => Object.keys(fields)),
      [["_id"], ["_id"], ["_id"]],
    );
  });

  it("shows the rows again on the first read after it came back, which a fixed memory of the silence hides", async () => {
    delays = { probe: NEVER, others: NEVER };
    const db = externalDatabase("silent-back", schemas);
    assert.equal((await timed(countOf(db, "slow"))).answer, 0);
    delays = { probe: 500, others: 1_000 };
    assert.deepEqual(await timed(countOf(db, "slow")), {
      answer: ROWS,
      ms: 1_000,
    });
  });

  it("is not probed while it answers", async () => {
    delays = { probe: 0, others: 1_000 };
    const db = externalDatabase("silent-healthy", schemas);
    await timed(
      Promise.all(Object.keys(definition).map((t) => countOf(db, t))),
    );
    assert.equal(probes, 0);
  });

  it("is told apart from the project's own database, which is waited for", async () => {
    delays = { probe: NEVER, others: NEVER };
    const own = { ...OWN_DATABASE, schemas };
    assert.equal((await timed(countOf(own, "slow"))).answer, undefined);
  });
});
