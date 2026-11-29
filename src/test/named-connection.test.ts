import { strict as assert } from "node:assert";
import type { User } from "@antelopejs/interface-dms/auth/db";
import { DatabaseBrowseController } from "../routes/data";
import { DatabaseSchemasController } from "../routes/schemas";
import { readConnectionsState } from "../service/connectionState";
import { REFUSALS } from "../service/refusals";
import { OWN_CONNECTION } from "../types/constants";
import { refusal, refused } from "./refusal";
import { queryContext } from "./requestContext";
import {
  EXTERNAL,
  EXTERNAL_ROWS,
  EXTERNAL_USER,
  IS_CUSTOMERS,
  IS_ERP,
  OWN_ROWS,
  OWN_USER,
  withSelection,
} from "./selectedDatabase";

const OWN_COLUMNS = ["_id", "_instance", "city", "name", "vip"];
const EXTERNAL_COLUMNS = ["_id", "name", "segment"];

function rowsOf(user: User, connection?: string) {
  const sorted = {
    filter_schema: IS_ERP,
    filter_table: IS_CUSTOMERS,
    sortKey: "_id",
    sortDirection: "asc",
  };
  return new DatabaseBrowseController().list(
    user,
    queryContext(connection === undefined ? sorted : { ...sorted, connection }),
  );
}

async function columnsOf(user: User, connection?: string): Promise<string[]> {
  const { columns } = await new DatabaseBrowseController().columns(
    user,
    IS_ERP,
    undefined,
    IS_CUSTOMERS,
    connection,
  );
  return columns.slice().sort();
}

async function selectedBy(user: User): Promise<string> {
  const { selected } = await readConnectionsState(user._id);
  return selected;
}

describe("[integration] a read that names a connection", () => {
  withSelection();

  it("answers the named connection's schemas, columns and rows while the user's selection stays on another one, which a read of the selection alone answers with the wrong database", async () => {
    const schemas = new DatabaseSchemasController();
    const named = await schemas.list(OWN_USER, EXTERNAL);
    assert.deepEqual(
      named.schemas.map(({ id, stats }) => ({ id, stats })),
      [
        {
          id: EXTERNAL,
          stats: { tableCount: 1, elementCount: 2, instanceCount: 1 },
        },
      ],
    );
    assert.deepEqual((await rowsOf(OWN_USER, EXTERNAL)).results, EXTERNAL_ROWS);
    assert.deepEqual(await columnsOf(OWN_USER, EXTERNAL), EXTERNAL_COLUMNS);
    assert.equal(await selectedBy(OWN_USER), OWN_CONNECTION);
  });

  it("reads the own database for a user who selected an external one, and leaves that selection in place", async () => {
    const { schemas } = await new DatabaseSchemasController().list(
      EXTERNAL_USER,
      OWN_CONNECTION,
    );
    assert.ok(schemas.length > 1, "the own database lists every schema");
    assert.deepEqual(
      (await rowsOf(EXTERNAL_USER, OWN_CONNECTION)).results,
      OWN_ROWS,
    );
    assert.deepEqual(
      await columnsOf(EXTERNAL_USER, OWN_CONNECTION),
      OWN_COLUMNS,
    );
    assert.equal(await selectedBy(EXTERNAL_USER), EXTERNAL);
  });

  it("reads the selection when the connection is absent or empty, and takes the connection for no row filter", async () => {
    assert.deepEqual((await rowsOf(EXTERNAL_USER)).results, EXTERNAL_ROWS);
    assert.deepEqual((await rowsOf(EXTERNAL_USER, "")).results, EXTERNAL_ROWS);
    assert.deepEqual(
      (await rowsOf(OWN_USER, OWN_CONNECTION)).results,
      OWN_ROWS,
    );
    assert.deepEqual(await columnsOf(OWN_USER), OWN_COLUMNS);
  });

  it("refuses an unknown connection on each of the three reads", async () => {
    const unknown = refused(REFUSALS.unknownConnection);
    assert.deepEqual(
      await refusal(new DatabaseSchemasController().list(OWN_USER, "nowhere")),
      unknown,
    );
    assert.deepEqual(await refusal(columnsOf(OWN_USER, "nowhere")), unknown);
    assert.deepEqual(await refusal(rowsOf(OWN_USER, "nowhere")), unknown);
    assert.equal(await selectedBy(OWN_USER), OWN_CONNECTION);
  });
});
