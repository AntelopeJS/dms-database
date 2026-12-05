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

  it("names no translation key for any refusal the module answers", async () => {
    const raw: string[] = [];
    for (const spec of Object.values(REFUSALS)) {
      const params = Object.fromEntries(
        spec.params.map((name: string) => [name, name]),
      );
      const message = await stepMessage(
        new HTTPResult(spec.status, { message: spec.key, params }),
      );
      if (message.includes("$") || message.includes("{")) raw.push(message);
    }
    assert.deepEqual(raw, []);
  });

  it("keeps a query diagnostic verbatim, as the database worded it", async () => {
    assert.equal(
      await stepMessage(queryDiagnostic("Unexpected token at 3", 12)),
      "Unexpected token at 3",
    );
  });
});
