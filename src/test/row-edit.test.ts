import { strict as assert } from "node:assert";
import { buildEditUpdates } from "../service/rowEdit";

describe("row edit updates", () => {
  const stored = new Map(
    Object.entries({ _id: "r1", cell: { name: "a", tags: ["x"] } }),
  );

  it("skips an object cell echoed back unchanged", () => {
    const updates = buildEditUpdates(stored, {
      cell: { name: "a", tags: ["x"] },
    });
    assert.deepEqual(Object.keys(updates), []);
  });

  it("writes an object cell when the stored one cannot be serialised", () => {
    const updates = buildEditUpdates(
      new Map(Object.entries({ _id: "r1", cell: { big: 1n } })),
      { cell: { big: 1 } },
    );
    assert.deepEqual(updates.cell, { big: 1 });
  });

  it("writes changed structured objects and arrays and skips unchanged arrays", () => {
    const current = new Map<string, unknown>(
      Object.entries({
        _id: "r1",
        tags: ["a", "b"],
        meta: { count: 1 },
        note: null,
      }),
    );
    const updates = buildEditUpdates(current, {
      tags: ["a", "b"],
      meta: { count: 2, nested: [true, null] },
      note: { added: "yes" },
    });
    assert.deepEqual(Object.keys(updates).sort(), ["meta", "note"]);
    assert.deepEqual(updates.meta, { count: 2, nested: [true, null] });
    assert.deepEqual(updates.note, { added: "yes" });
  });
});
