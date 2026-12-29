import { strict as assert } from "node:assert";
import { GetModel } from "@antelopejs/interface-database-decorators";
import { User } from "@antelopejs/interface-dms/auth/db";
import { ConnectionSelectionModel } from "../db/models/connection_selections.model";
import { lockedOnExternal } from "../pages/externalLock";
import { DatabaseTablesController } from "../routes/tables";
import type { Component } from "@antelopejs/interface-dms/component";
import { DatabaseOverviewPage } from "../pages/overview";

const EXTERNAL_USER = Object.assign(new User(), {
  _id: "external-links-external-user",
});
const OWN_USER = Object.assign(new User(), { _id: "external-links-own-user" });

const [link, locked] = lockedOnExternal({
  id: "open-query",
  label: "Open query console",
  icon: "i-ph-code",
  target: { type: "page", url: "/modules/database/query" },
});

function served(user: User) {
  return Promise.all(
    [link, locked].map(async (button) =>
      button.availability?.({ tenantId: "default", user }),
    ),
  );
}

async function sourceFor(user: User) {
  const { results } = await new DatabaseTablesController().source(
    user,
    undefined,
    undefined,
    undefined,
    undefined,
  );
  return results;
}

async function childAt(root: Component, ...path: string[]): Promise<Component> {
  let node = root;
  for (const id of path) {
    const info = await node.componentInfo;
    const child = info.children?.find((entry) => entry.id === id);
    assert.ok(child, `the block holds ${id}`);
    node = child.component;
  }
  return node;
}

describe("[integration] links to pages an external database cannot serve", () => {
  before(async () => {
    await GetModel(ConnectionSelectionModel).select(EXTERNAL_USER._id, "erp");
  });

  it("serves the link and hides its locked twin on the own database", async () => {
    assert.deepEqual(await served(OWN_USER), [undefined, { hidden: true }]);
  });

  it("serves the locked twin, with the lock icon and the reason, on an external database", async () => {
    assert.deepEqual(await served(EXTERNAL_USER), [
      { hidden: true },
      { reason: "$dms_database.connections.locked.reason" },
    ]);
    assert.equal(locked.icon, "i-ph-lock");
    assert.equal(locked.id, "open-query-locked");
    assert.deepEqual(locked.target, link.target);
  });

  it("marks the Schemas rows of an external database, which hide Query and Diagram", async () => {
    const external = await sourceFor(EXTERNAL_USER);
    const own = await sourceFor(OWN_USER);
    assert.ok(external.length > 0, "the external database lists tables");
    assert.ok(own.length > 0, "the own database lists tables");
    assert.ok(external.every((row) => row.external));
    assert.ok(own.every((row) => !row.external));
  });

  it("filters the recent queries' console link out on an external database only", async () => {
    const feed = await childAt(DatabaseOverviewPage.activity, "row", "recent");
    const { options } = await feed.serialize();
    const declared = feed.onFilterCallback;
    assert.ok(declared, "the feed filters what it serves");
    const filter = declared;
    async function servesLinks(user: User): Promise<boolean> {
      const served: unknown = await filter(new Set(), options, "feed", {
        tenantId: "default",
        user,
      });
      return JSON.stringify(served).includes('"actions"');
    }
    assert.equal(await servesLinks(OWN_USER), true);
    assert.equal(await servesLinks(EXTERNAL_USER), false);
  });

  it("names no default instance over the largest tables of an external database, which has no instances", async () => {
    const list = await childAt(DatabaseOverviewPage.activity, "row", "largest");
    const { options } = await list.serialize();
    const filter = list.onFilterCallback;
    assert.ok(filter, "the list filters what it serves");
    const describes = async (user: User): Promise<boolean> => {
      const served: unknown = await filter(new Set(), options, "largest", {
        tenantId: "default",
        user,
      });
      return JSON.stringify(served).includes('"description"');
    };
    assert.equal(await describes(OWN_USER), true);
    assert.equal(await describes(EXTERNAL_USER), false);
  });
});
