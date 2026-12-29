import { strict as assert } from "node:assert";
import { Query, Schema } from "@antelopejs/interface-database";
import { callDatabase } from "./helpers/http";
import { createOwnerSession } from "./ownerSession";

const SCHEMA = "edit-race-regression";
const schema = new Schema<{ items: { _id: string; name: string } }>(SCHEMA, {
  items: { fields: { _id: "string", name: "string" }, indexes: {} },
});

describe("[integration] public PUT edit", () => {
  it("returns 404 when deletion wins between the validation read and update", async () => {
    const owner = await createOwnerSession("edit-race@example.test");
    const table = schema.instance("race").table("items");
    await table.insert({ _id: "victim", name: "before" }).run();
    const originalRun = Object.getOwnPropertyDescriptor(Query.prototype, "run");
    assert.ok(originalRun);
    let deleted = false;
    Query.prototype.run = async function () {
      if (
        !deleted &&
        this.stages.some(
          (stage) => stage.stage === "schema" && stage.options?.id === SCHEMA,
        ) &&
        this.stages.some((stage) => stage.stage === "update")
      ) {
        deleted = true;
        await table.get("victim").delete().run();
      }
      Object.defineProperty(this, "run", originalRun);
      const answer: unknown = await this.run();
      return answer;
    };
    try {
      const query = new URLSearchParams({
        filter_schema: `is:${SCHEMA}`,
        filter_instance: "is:race",
        filter_table: "is:items",
        id: "victim",
        connection: "own",
      });
      const answer = await callDatabase(owner, "PUT", `/browse/edit?${query}`, {
        name: "after",
      });
      assert.equal(deleted, true, answer.text);
      assert.equal(await table.get("victim").run(), undefined);
      assert.equal(answer.status, 404, answer.text);
    } finally {
      Object.defineProperty(Query.prototype, "run", originalRun);
      await schema.destroyInstance("race").run();
      await owner.remove();
    }
  });
});
