import { strict as assert } from "node:assert";
import { GetModel } from "@antelopejs/interface-database-decorators";
import { SavedQueryModel } from "../../db";
import { encode } from "../stagedWire";

/** Inserts a saved AQL query for automation tests and returns its id. */
export async function saveQuery(
  name: string,
  staged: Parameters<typeof encode>[0],
): Promise<string> {
  const now = new Date();
  const [id] = await GetModel(SavedQueryModel).insert({
    userId: "automation-test-owner",
    name,
    description: "",
    query: encode(staged),
    source: name,
    language: "aql",
    shared: false,
    createdAt: now,
    updatedAt: now,
  });
  assert.ok(id);
  return id;
}
