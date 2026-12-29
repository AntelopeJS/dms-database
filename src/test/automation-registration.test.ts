import { strict as assert } from "node:assert";
import {
  ACTIONS,
  type NodeRegistry,
  registerNodes,
  unregisterNodes,
} from "../automation";

describe("the database automation nodes", () => {
  it("mark the reads free of side effects, and give the saved query a dry run instead", () => {
    const byId = new Map(ACTIONS.map((action) => [action.id, action]));
    for (const id of [
      "database.get-row",
      "database.count-rows",
      "database.health",
    ]) {
      assert.equal(byId.get(id)?.sideEffects, false, id);
    }
    const saved = byId.get("database.run-saved-query");
    assert.equal(saved?.sideEffects, undefined);
    assert.ok(saved && "dryRun" in saved && saved.dryRun !== undefined);
  });

  it("are each declared on the registry, and none is left after the withdrawal", () => {
    const { registry, ids } = recordingRegistry();
    assert.deepEqual(ids(), []);
    registerNodes(registry);
    assert.deepEqual(ids(), ALL_IDS);
    unregisterNodes(registry);
    assert.deepEqual(ids(), []);
  });
});

const ALL_IDS = [
  "action:database.count-rows",
  "action:database.get-row",
  "action:database.health",
  "action:database.run-saved-query",
  "data:database.field-changed",
  "data:database.row-diff",
  "trigger:database.connection-status",
  "trigger:database.table-watch",
];

function recordingRegistry() {
  const live = new Set<string>();
  const registry: NodeRegistry = {
    RegisterTriggerType: ({ id }) => void live.add(`trigger:${id}`),
    UnregisterTriggerType: (id) => void live.delete(`trigger:${id}`),
    RegisterActionType: ({ id }) => void live.add(`action:${id}`),
    UnregisterActionType: (id) => void live.delete(`action:${id}`),
    RegisterDataNodeType: ({ id }) => void live.add(`data:${id}`),
    UnregisterDataNodeType: (id) => void live.delete(`data:${id}`),
  };
  return { registry, ids: () => [...live].sort() };
}
