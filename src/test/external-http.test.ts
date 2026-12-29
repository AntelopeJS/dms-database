import { strict as assert } from "node:assert";
import { REFUSALS } from "../service/refusals";
import { callDatabase } from "./helpers/http";
import { createOwnerSession, type OwnerSession } from "./ownerSession";

const EDIT_C1 =
  "/browse/edit?filter_schema=is:erp&filter_table=is:customers&id=c1&connection=erp";

describe("[integration] external databases over HTTP: who may call", () => {
  let owner: OwnerSession;

  before(async () => {
    owner = await createOwnerSession("external-http-owner@example.test");
  });

  after(async () => {
    await owner.remove();
  });

  it("refuses the owner's edit of a read-only external database over HTTP, which a check left to the controller tests alone would not show", async () => {
    const selected = await callDatabase(owner, "PUT", "/connections/selected", {
      connection: "erp",
    });
    assert.equal(selected.status, 200, selected.text);
    const edit = await callDatabase(owner, "PUT", EDIT_C1, {
      name: "Owner edit",
    });
    assert.deepEqual(
      { status: edit.status, body: edit.body },
      {
        status: 403,
        body: {
          message: REFUSALS.readOnlyConnection.key,
          params: { connection: "erp" },
          severity: "warning",
        },
      },
    );
    const row = await callDatabase(
      owner,
      "GET",
      "/browse/get?filter_schema=is:erp&filter_table=is:customers&id=c1",
    );
    assert.equal(row.status, 200, row.text);
    assert.match(row.text, /"name":"Ada"/);
  });
});
