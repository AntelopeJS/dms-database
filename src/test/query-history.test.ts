import { strict as assert } from "node:assert";
import { mock } from "node:test";
import { Query, Schema } from "@antelopejs/interface-database";
import { GetModel } from "@antelopejs/interface-database-decorators";
import { User } from "@antelopejs/interface-dms/auth/db";
import { QueryHistoryModel, type QueryHistoryRow } from "../db";
import { DatabaseQueryController } from "../routes/query";
import { MAX_HISTORY_PER_USER } from "../types/constants";
import { withDeadline } from "../utils/deadline";
import { encode } from "./stagedWire";

const BASE_TIME = Date.UTC(2026, 0, 1);

function historyRow(
  userId: string,
  minute: number,
): Omit<QueryHistoryRow, "_id"> {
  return {
    userId,
    executedAt: new Date(BASE_TIME + minute * 60_000),
    query: {},
    source: `query ${minute}`,
    language: "aql",
    durationMs: 1,
    rowCount: 0,
  };
}

function minutesOf(rows: QueryHistoryRow[]): number[] {
  return rows.map(
    (row) => (new Date(row.executedAt).getTime() - BASE_TIME) / 60_000,
  );
}

async function clearUser(userId: string): Promise<void> {
  await GetModel(QueryHistoryModel)
    .table.filter((d) => d.key("userId").eq(userId))
    .delete()
    .run();
}

describe("[integration] query history", () => {
  const PAGED_USER = "history-pagination-user";
  const PRUNED_USER = "history-prune-user";

  after(async () => {
    await clearUser(PAGED_USER);
    await clearUser(PRUNED_USER);
  });

  it("returns exactly one page of rows for a non-zero offset", async () => {
    const model = GetModel(QueryHistoryModel);
    await model.insert(
      Array.from({ length: 10 }, (_, minute) => historyRow(PAGED_USER, minute)),
    );

    const { items, total } = await model.listForUser(PAGED_USER, 3, 3);

    assert.equal(total, 10);
    assert.deepEqual(minutesOf(items), [6, 5, 4]);
  });

  it("keeps only the most recent entries per user when pruning", async () => {
    const model = GetModel(QueryHistoryModel);
    await model.insert(
      Array.from({ length: MAX_HISTORY_PER_USER + 1 }, (_, minute) =>
        historyRow(PRUNED_USER, minute),
      ),
    );

    await model.insert(historyRow(PRUNED_USER, MAX_HISTORY_PER_USER + 1));
    await model.prune(PRUNED_USER);

    const { items, total } = await model.listForUser(PRUNED_USER, 1, 0);
    assert.equal(total, MAX_HISTORY_PER_USER);
    assert.deepEqual(minutesOf(items), [MAX_HISTORY_PER_USER + 1]);
    const oldest = await model.listForUser(
      PRUNED_USER,
      1,
      MAX_HISTORY_PER_USER - 1,
    );
    assert.deepEqual(minutesOf(oldest.items), [2]);
  });
});

describe("[integration] a run whose history cannot be pruned", () => {
  const RUNNER = Object.assign(new User(), { _id: "history-unpruned-user" });
  const RUN_WAIT_MS = 2_000;
  const items = new Schema<{ items: { _id: string } }>("query-history-qa", {
    items: { fields: { _id: "string" }, indexes: {} },
  });
  const originalRun = Object.getOwnPropertyDescriptor(Query.prototype, "run");
  assert.ok(originalRun);

  const answerPrunesWith = (answer: () => Promise<never>) => {
    Query.prototype.run = async function () {
      const isPrune = this.stages.some(
        ({ stage, args }) =>
          stage === "slice" && args[0] === MAX_HISTORY_PER_USER,
      );
      if (isPrune) return answer();
      Object.defineProperty(this, "run", originalRun);
      const rows: unknown = await this.run();
      return rows;
    };
  };

  afterEach(async () => {
    Object.defineProperty(Query.prototype, "run", originalRun);
    await clearUser(RUNNER._id);
  });

  const PRUNES: [string, () => Promise<never>][] = [
    ["never ends", () => new Promise(() => undefined)],
    ["fails", () => Promise.reject(new Error("the database refused"))],
  ];
  for (const [name, answer] of PRUNES) {
    it(`answers and is kept when the prune ${name}`, async () => {
      const unhandled = mock.fn();
      process.on("unhandledRejection", unhandled);
      answerPrunesWith(answer);
      const run = await withDeadline(
        new DatabaseQueryController()
          .execute(RUNNER, {
            query: encode(items.instance().table("items")),
            source: "items",
            language: "aql",
          })
          .then(({ rowCount }) => rowCount),
        RUN_WAIT_MS,
      );
      assert.equal(run, 0);
      const { total } = await GetModel(QueryHistoryModel).listForUser(
        RUNNER._id,
        1,
        0,
      );
      assert.equal(total, 1);
      process.off("unhandledRejection", unhandled);
      assert.equal(unhandled.mock.callCount(), 0);
    });
  }
});
