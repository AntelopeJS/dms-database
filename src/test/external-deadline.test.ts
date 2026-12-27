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
import { externalDatabase } from "../service/database";

const PAGE_DEADLINE_MS = 10_000;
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
});
