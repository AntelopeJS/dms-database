import { strict as assert } from "node:assert";
import { ProcedureWriteRegistry } from "../automation/procedureWrites";

const ORIGIN = {
  procedureId: "proc-a",
  procedureName: "Proc A",
  runId: "run-1",
  chain: ["proc-b"],
};
const ROWS = { schema: "shop", table: "orders", instance: "" };
const watchOf = (id: string, openedAt = 0) => ({ id, openedAt });
const WATCH = watchOf("watch");

describe("the procedure write registry", () => {
  it("attributes a change of the written table while the write runs, whatever the count", () => {
    const writes = new ProcedureWriteRegistry();
    writes.begin(ORIGIN, ROWS);
    for (let change = 0; change < 3; change++) {
      assert.equal(writes.attribute(WATCH, ROWS, 0)?.procedureId, "proc-a");
    }
  });

  it("attributes as many changes per watch as the write changed rows, then none: a person's later change fires", () => {
    const writes = new ProcedureWriteRegistry();
    const id = writes.begin(ORIGIN, ROWS);
    writes.settle(id, 2, 0);
    assert.ok(writes.attribute(watchOf("watch-1"), ROWS, 1));
    assert.ok(writes.attribute(watchOf("watch-1"), ROWS, 2));
    assert.equal(writes.attribute(watchOf("watch-1"), ROWS, 3), undefined);
    assert.ok(
      writes.attribute(watchOf("watch-2"), ROWS, 4),
      "another watch reads the same changes",
    );
  });

  it("counts the changes seen while the write ran against its changed-row count", () => {
    const writes = new ProcedureWriteRegistry();
    const id = writes.begin(ORIGIN, ROWS);
    assert.ok(writes.attribute(WATCH, ROWS, 0));
    writes.settle(id, 1, 1);
    assert.equal(writes.attribute(WATCH, ROWS, 2), undefined);
  });

  it("forgets a write once its settle window passed", () => {
    const writes = new ProcedureWriteRegistry(1_000);
    const id = writes.begin(ORIGIN, ROWS);
    writes.settle(id, 5, 0);
    assert.ok(writes.attribute(WATCH, ROWS, 1_000));
    assert.equal(writes.attribute(WATCH, ROWS, 1_001), undefined);
  });

  it("forgets the writes whose settle window passed when another write begins, on a node where no watch reads", () => {
    const writes = new ProcedureWriteRegistry(1_000);
    const ended = writes.begin(ORIGIN, ROWS, 0);
    writes.settle(ended, 5, 0);
    const running = writes.begin(ORIGIN, { ...ROWS, table: "items" }, 1_001);
    assert.equal(writes.attribute(WATCH, ROWS, 1_000), undefined);
    writes.settle(running, 1, 1_001);
    assert.ok(writes.attribute(WATCH, { ...ROWS, table: "items" }, 1_002));
  });

  it("attributes any number of changes in the window when the write did not say how many rows it changed", () => {
    const writes = new ProcedureWriteRegistry(1_000);
    const id = writes.begin(ORIGIN, ROWS);
    writes.settle(id, undefined, 0);
    for (let change = 0; change < 4; change++) {
      assert.ok(writes.attribute(WATCH, ROWS, 10));
    }
  });

  it("leaves changes of another table, schema or instance alone", () => {
    const writes = new ProcedureWriteRegistry();
    writes.begin(ORIGIN, ROWS);
    assert.equal(
      writes.attribute(WATCH, { ...ROWS, table: "items" }, 0),
      undefined,
    );
    assert.equal(
      writes.attribute(WATCH, { ...ROWS, schema: "crm" }, 0),
      undefined,
    );
    assert.equal(
      writes.attribute(WATCH, { ...ROWS, instance: "t1" }, 0),
      undefined,
    );
  });

  it("leaves a watch opened after the write ended alone: its feed never read those changes", () => {
    const writes = new ProcedureWriteRegistry();
    const id = writes.begin(ORIGIN, ROWS);
    writes.settle(id, 2, 100);
    assert.equal(writes.attribute(watchOf("late", 101), ROWS, 102), undefined);
    assert.ok(writes.attribute(watchOf("early", 50), ROWS, 102));
  });

  it("matches every instance for a write across instances", () => {
    const writes = new ProcedureWriteRegistry();
    writes.begin(ORIGIN, { ...ROWS, instance: "*" });
    assert.ok(writes.attribute(WATCH, { ...ROWS, instance: "t1" }, 0));
    assert.ok(writes.attribute(WATCH, { ...ROWS, instance: "" }, 0));
  });

  it("matches a change that names no instance to a write of any instance, as a key-only delete across instances", () => {
    const writes = new ProcedureWriteRegistry();
    writes.begin(ORIGIN, { ...ROWS, instance: "t1" });
    assert.ok(writes.attribute(WATCH, { ...ROWS, instance: undefined }, 0));
  });
});

describe("the origin a table watch hands the automation module", () => {
  it("is the one the write ran under, its chain included, so the module can stop a loop", () => {
    const writes = new ProcedureWriteRegistry();
    writes.begin(ORIGIN, ROWS);
    assert.deepEqual(writes.attribute(WATCH, ROWS, 0), ORIGIN);
  });
});
