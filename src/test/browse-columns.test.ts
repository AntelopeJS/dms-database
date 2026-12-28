import { strict as assert } from "node:assert";
import { Schema } from "@antelopejs/interface-database";
import { User } from "@antelopejs/interface-dms/auth/db";
import { DatabaseBrowseController } from "../routes/data";
import { queryContext } from "./requestContext";

const SCHEMA = "browse-columns-qa";
const USER = Object.assign(new User(), { _id: "browse-columns-user" });

interface PlainRow {
  _id: string;
  name: string;
  rank: number;
}

const plain = new Schema<{ rows: PlainRow }>(`${SCHEMA}-plain`, {
  rows: {
    fields: { _id: "string", name: "string", rank: "number" },
    indexes: {},
  },
});

describe("[integration] browse columns: declared order", () => {
  after(async () => {
    await plain.instance().table("rows").delete().run();
  });

  it("filters, sorts and searches a declared column the first 10 rows lack, by its declared type, which a read of the sampled columns alone refuses or misses", async () => {
    const LATE = `${SCHEMA}-late`;
    const late = new Schema<{ rows: { _id: string; rank: number } }>(LATE, {
      rows: { fields: { _id: "string", rank: "number" }, indexes: {} },
    });
    const rows = late.instance().table("rows");
    const found = async (query: Record<string, string>) => {
      const page = await new DatabaseBrowseController().list(
        USER,
        queryContext({
          filter_schema: `is:${LATE}`,
          filter_table: "is:rows",
          ...query,
        }),
      );
      return page.results.map<unknown>((row) => row._id);
    };
    await rows
      .insert(
        Array.from("abcdefghijkl", (letter) =>
          letter === "l" ? { _id: "rl", rank: 7 } : { _id: `r${letter}` },
        ),
      )
      .run();
    try {
      assert.deepEqual(await found({ search: "7" }), ["rl"]);
      assert.deepEqual(await found({ filter_rank: "is:7", sortKey: "rank" }), [
        "rl",
      ]);
    } finally {
      await rows.delete().run();
    }
  });

  it("orders an undecorated table by its schema definition's fields", async () => {
    await plain
      .instance()
      .table("rows")
      .insert([{ zeta: true, rank: 1, name: "a", _id: "r1" }])
      .run();
    const meta = await new DatabaseBrowseController().columns(
      USER,
      `is:${SCHEMA}-plain`,
      undefined,
      "is:rows",
    );
    assert.deepEqual(meta.columns, [
      "_id",
      "name",
      "rank",
      "zeta",
      "_instance",
    ]);
  });
});
