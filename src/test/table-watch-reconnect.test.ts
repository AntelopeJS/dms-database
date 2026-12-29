import { strict as assert } from "node:assert";
import { setImmediate as nextTask } from "node:timers/promises";
import { mock } from "node:test";
import { Logging } from "@antelopejs/interface-core/logging";
import { Schema } from "@antelopejs/interface-database";
import type { Changes } from "@antelopejs/interface-database/common";
import { procedureWrites } from "../automation/procedureWrites";
import { tableWatchTrigger } from "../automation/tableWatch";

const SCHEMA = "table-watch-reconnect";
const TABLE = "rows";
const PROBE_MS = 2_000;
const RECONNECT_MS = 5_000;
/** How long the MongoDB driver reads from a frozen server before it fails. */
const DEAD_SERVER_MS = 90_000;
const WEEK_MS = 7 * 24 * 60 * 60 * 1_000;

type Change = Changes<{ _id: string }>;
type Read = IteratorResult<Change, void>;

/** A change feed whose reads wait until the test answers or fails them. */
class Feed implements AsyncGenerator<Change, void, unknown> {
  isClosed = false;
  private waiting: PromiseWithResolvers<Read> | undefined;

  next(): Promise<Read> {
    this.waiting = Promise.withResolvers<Read>();
    return this.waiting.promise;
  }

  async return(): Promise<Read> {
    this.isClosed = true;
    this.waiting?.resolve({ done: true, value: undefined });
    return { done: true, value: undefined };
  }

  throw(): Promise<Read> {
    return this.return();
  }

  insert(id: string): void {
    this.waiting?.resolve({
      done: false,
      value: { changeType: "added", newValue: { _id: id } },
    });
  }

  fail(message: string): void {
    this.waiting?.reject(new Error(message));
  }

  [Symbol.asyncIterator](): this {
    return this;
  }

  async [Symbol.asyncDispose](): Promise<void> {
    await this.return();
  }
}

/** Every feed the trigger opened, oldest first. */
const feeds: Feed[] = [];
const fired: unknown[] = [];

function feedAt(position: number): Feed {
  const feed = feeds.at(position);
  assert.ok(feed, "the trigger opened no such feed");
  return feed;
}

/** Moves the clock, then lets the trigger run up to its next wait. */
async function pass(ms: number): Promise<void> {
  mock.timers.tick(ms);
  await nextTask();
}

async function failLatest(message: string): Promise<void> {
  feedAt(-1).fail(message);
  await nextTask();
}

async function insert(id: string): Promise<void> {
  feedAt(-1).insert(id);
  await nextTask();
}

async function activate() {
  const activation = tableWatchTrigger.activate(
    { schema: SCHEMA, table: TABLE },
    (event) => fired.push(event.new?._id),
  );
  await nextTask();
  await pass(PROBE_MS);
  return activation;
}

describe("the table watch after a feed error", () => {
  const schema = new Schema<{ rows: { _id: string } }>(SCHEMA, {
    rows: { fields: { _id: "string" }, indexes: {} },
  });
  let handle: Awaited<ReturnType<typeof activate>> | undefined;
  const muteErrors = () => mock.method(Logging, "Error", () => undefined);
  let errors: ReturnType<typeof muteErrors>;

  beforeEach(async () => {
    feeds.length = 0;
    fired.length = 0;
    const query = schema.instance().table(TABLE).changes();
    mock.method(Object.getPrototypeOf(query), "cursor", () => {
      const feed = new Feed();
      feeds.push(feed);
      return feed;
    });
    mock.method(Logging, "Warn", () => undefined);
    errors = muteErrors();
    mock.timers.enable({ apis: ["setTimeout", "Date"], now: Date.now() });
    handle = await activate();
  });

  afterEach(async () => {
    if (handle) await tableWatchTrigger.deactivate(handle);
    procedureWrites.reset();
    mock.timers.reset();
    mock.restoreAll();
  });

  it("reconnects at each of two errors weeks apart, the feed between them quiet, which one reconnect per activation would not", async () => {
    await failLatest("primary stepped down");
    await pass(RECONNECT_MS);
    assert.equal(feeds.length, 2);

    await pass(3 * WEEK_MS);
    await failLatest("connection reset");
    await pass(RECONNECT_MS);
    assert.equal(feeds.length, 3);
    assert.equal(errors.mock.callCount(), 0);

    await insert("after both");
    assert.deepEqual(fired, ["after both"]);
  });

  it("stops with the error logged once when the reopened feed never comes back, though the driver took its time to say so", async () => {
    await failLatest("connection reset");
    await pass(RECONNECT_MS);
    await pass(DEAD_SERVER_MS);
    await failLatest("no server answers");
    await pass(WEEK_MS);

    assert.equal(feeds.length, 2);
    assert.equal(errors.mock.callCount(), 1);
    const [message, error] = errors.mock.calls[0]?.arguments ?? [];
    assert.match(String(message), /failed after reconnect, giving up/);
    assert.match(String(error), /no server answers/);
  });

  it("stops at a third error right after the second reconnect, which a feed trusted once and for all would retry for ever", async () => {
    await failLatest("primary stepped down");
    await pass(RECONNECT_MS);
    await pass(WEEK_MS);
    await failLatest("connection reset");
    await pass(RECONNECT_MS);
    await insert("one change is no proof");
    await failLatest("connection reset");
    await pass(WEEK_MS);

    assert.equal(feeds.length, 3);
    assert.equal(errors.mock.callCount(), 1);
  });

  it("fires on a person's change after a reconnect, not taken for a procedure's write that ended while the feed was down", async () => {
    const write = procedureWrites.begin(
      { procedureId: "proc", procedureName: "Proc", runId: "run", chain: [] },
      { schema: SCHEMA, table: TABLE, instance: "" },
    );
    await failLatest("connection reset");
    await pass(RECONNECT_MS - 1_000);
    procedureWrites.settle(write, 1);
    await pass(1_000);

    await insert("by hand");
    assert.deepEqual(fired, ["by hand"]);
  });
});
