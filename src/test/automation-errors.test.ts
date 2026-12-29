import { strict as assert } from "node:assert";
import { HTTPResult } from "@antelopejs/interface-api";
import { asStep } from "../automation/errors";
import { REFUSALS, queryDiagnostic, refusal } from "../service/refusals";

async function stepMessage(thrown: HTTPResult): Promise<string> {
  try {
    await asStep(() => Promise.reject(thrown));
  } catch (error) {
    assert.ok(error instanceof Error);
    return error.message;
  }
  assert.fail("the step resolved");
}

describe("a step's refusal", () => {
  it("reads as the English sentence of its translation key, with its params filled, not as the raw key", async () => {
    assert.equal(
      await stepMessage(refusal(REFUSALS.unknownTable, { table: "orders" })),
      "The table orders does not exist.",
    );
    assert.equal(
      await stepMessage(refusal(REFUSALS.savedQueryNotFound)),
      "This saved query no longer exists.",
    );
  });

  it("keeps a query diagnostic verbatim, as the database worded it", async () => {
    assert.equal(
      await stepMessage(queryDiagnostic("Unexpected token at 3", 12)),
      "Unexpected token at 3",
    );
  });

  it("keeps raw non-JSON bodies, missing placeholders, unknown keys and non-HTTP errors", async () => {
    assert.equal(
      await stepMessage(new HTTPResult(500, "plain refusal text")),
      "plain refusal text",
    );
    assert.equal(
      await stepMessage(new HTTPResult(500, { code: 42 })),
      '{"code":42}',
    );
    assert.equal(
      await stepMessage(
        new HTTPResult(404, { message: REFUSALS.unknownTable.key }),
      ),
      "The table {table} does not exist.",
    );
    const missingKey = ["$dms_database", "nope"].join(".");
    assert.equal(
      await stepMessage(new HTTPResult(500, { message: missingKey })),
      missingKey,
    );
    const boom = new Error("boom");
    await assert.rejects(() => asStep(() => Promise.reject(boom)), boom);
  });
});
