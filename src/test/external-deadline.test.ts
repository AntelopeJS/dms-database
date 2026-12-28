import { strict as assert } from "node:assert";
import { mock } from "node:test";
import { IsHTTPResult } from "@antelopejs/interface-api";
import { Query, Schema } from "@antelopejs/interface-database";
import {
  type BrowseQuery,
  countRows,
  fetchColumns,
  fetchRows,
} from "../service/browse";
import { resolveCatalog } from "../service/connections";
import { externalDatabase } from "../service/database";
import { driverLabelOf, getOverviewHealth } from "../service/health";
import { listLargestTables } from "../service/overview";
import { withDeadline } from "../utils/deadline";

const PAGE_DEADLINE_MS = 10_000;
const PROBE_DEADLINE_MS = 3_000;
const WAITING = "still waiting";

const PAGE: BrowseQuery = {
  schema: "erp",
  table: "customers",
  instance: undefined,
  offset: 0,
  limit: 25,
  sortDirection: "asc",
  columnFilters: [],
};

/**
 * What a read answers once its deadline passed on a clock the test moves, or
 * {@link WAITING} for a read that set none.
 */
async function answerAfter<T>(
  ms: number,
  read: () => Promise<T>,
): Promise<T | typeof WAITING> {
  mock.timers.enable({ apis: ["setTimeout"] });
  const answer = read();
  mock.timers.tick(ms);
  mock.timers.reset();
  let timer: NodeJS.Timeout | undefined;
  const waiting = new Promise<typeof WAITING>((resolve) => {
    timer = setTimeout(() => resolve(WAITING), 500);
  });
  try {
    return await Promise.race([answer, waiting]);
  } finally {
    clearTimeout(timer);
  }
}

const statusOf = (read: Promise<unknown>) =>
  read.then(
    () => "answered",
    (error: unknown) =>
      IsHTTPResult(error) ? error.getStatus() : String(error),
  );

const STALLED_SCHEMA = "external-deadline-qa";
const customers = new Schema<{ customers: { _id: string; name: string } }>(
  STALLED_SCHEMA,
  {
    customers: { fields: { _id: "string", name: "string" }, indexes: {} },
  },
);

/** The `erp` connection over a schema whose queries the tests stall. */
const erp = externalDatabase("erp", () => new Map([["erp", customers]]));

describe("[integration] a database that stopped answering", () => {
  const originalRun = Object.getOwnPropertyDescriptor(Query.prototype, "run");
  assert.ok(originalRun);

  before(() => {
    Query.prototype.run = async function () {
      const isStalled = this.stages.some(
        (stage) =>
          stage.stage === "schema" && stage.options?.id === STALLED_SCHEMA,
      );
      if (isStalled) return new Promise(() => undefined);
      Object.defineProperty(this, "run", originalRun);
      const answer: unknown = await this.run();
      return answer;
    };
  });

  after(() => {
    Object.defineProperty(Query.prototype, "run", originalRun);
    mock.restoreAll();
  });

  it("refuses the columns, a sorted page and a filtered count after the page deadline, which a deadline on the rows alone leaves waiting for the columns", async () => {
    const reads = {
      columns: () => fetchColumns(erp, PAGE),
      page: () => fetchRows(erp, { ...PAGE, sortKey: "name" }),
      count: () =>
        countRows(erp, {
          ...PAGE,
          columnFilters: [{ field: "name", mode: "is", value: "Ada" }],
        }),
    };
    for (const [name, read] of Object.entries(reads)) {
      assert.equal(
        await answerAfter(PAGE_DEADLINE_MS, () => statusOf(read())),
        504,
        name,
      );
    }
  });

  it("reports the connection down once the probe gave up, which a report that goes on to count the tables never does", async () => {
    const health = await answerAfter(PROBE_DEADLINE_MS, () =>
      getOverviewHealth(erp).then(({ status, totalRows, storage }) => ({
        status,
        totalRows,
        storage,
      })),
    );
    assert.deepEqual(health, { status: "down", totalRows: 0, storage: [] });
  });

  it("leaves the driver unnamed when the catalog does not answer either, within the probe's deadline, which a driver asked for after the probe doubles", async () => {
    mock.method(
      resolveCatalog("erp"),
      "Info",
      () => new Promise(() => undefined),
    );
    assert.equal(
      await answerAfter(PROBE_DEADLINE_MS, () => driverLabelOf(erp)),
      null,
    );
    const health = await answerAfter(PROBE_DEADLINE_MS, () =>
      getOverviewHealth(erp).then(({ status, driver }) => ({ status, driver })),
    );
    assert.deepEqual(health, { status: "down", driver: null });
  });
});

describe("[integration] a catalog that stopped answering", () => {
  const orders = new Schema<{ orders: { _id: string } }>(
    "external-deadline-answering",
    { orders: { fields: { _id: "string" }, indexes: {} } },
  );
  const answering = externalDatabase("erp", () => new Map([["erp", orders]]));

  it("does not hold up the largest tables, which show nothing it tells", async () => {
    const info = mock.method(
      resolveCatalog("erp"),
      "Info",
      () => new Promise(() => undefined),
    );
    try {
      const listed = await withDeadline(
        listLargestTables(answering).then((items) =>
          items.map((item) => item.title),
        ),
        PROBE_DEADLINE_MS - 1_000,
      );
      assert.deepEqual(listed, ["orders"]);
    } finally {
      info.mock.restore();
    }
  });
});
