import { strict as assert } from "node:assert";
import { normaliseRows } from "../service/queryRun";

describe("query console rows", () => {
  it("shows an object as a row, a scalar or a list as its value", () => {
    assert.deepEqual(normaliseRows({ a: 1 }), [{ a: 1 }]);
    assert.deepEqual(normaliseRows("x"), [{ value: "x" }]);
    assert.deepEqual(normaliseRows(3), [{ value: 3 }]);
    assert.deepEqual(normaliseRows(true), [{ value: true }]);
    assert.deepEqual(normaliseRows(null), [{ value: null }]);
    assert.deepEqual(normaliseRows([1, { a: 1 }, [2]]), [
      { value: 1 },
      { a: 1 },
      { value: [2] },
    ]);
    assert.deepEqual(normaliseRows(undefined), []);
  });

  it("shows an answer with no JSON form as an empty row", () => {
    const shout = () => "hi";
    assert.deepEqual(normaliseRows(1n), [{}]);
    assert.deepEqual(normaliseRows(Symbol("s")), [{}]);
    assert.deepEqual(normaliseRows(shout), [{}]);
    assert.deepEqual(normaliseRows([1n, undefined]), [{}, {}]);
  });
});
