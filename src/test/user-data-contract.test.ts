import { strict as assert } from "node:assert";
import { randomUUID } from "node:crypto";
import { CROSS_INSTANCE } from "@antelopejs/interface-database";
import {
  GetModel,
  type Table,
} from "@antelopejs/interface-database-decorators";
import { User } from "@antelopejs/interface-dms/auth/db";
import {
  assertUserDataContract,
  type UserDataSubject,
} from "@antelopejs/interface-dms/user-data-contract";
import {
  ConnectionSelection,
  DiagramLayout,
  DiagramLayoutModel,
  DiagramNote,
  DiagramNoteModel,
  QueryHistoryRow,
  SavedQueryRow,
} from "../db";
import { DatabaseConnectionsController } from "../routes/connections";
import { DatabaseDiagramController } from "../routes/diagram";
import { DatabaseQueryController } from "../routes/query";
import { OWN_CONNECTION } from "../types/constants";
import { encode } from "./stagedWire";

const DIAGRAM_SCHEMA = "user-data-contract-qa";
const QUERY = encode(DiagramLayout.table());
const BYSTANDER: UserDataSubject = {
  userId: "user-data-contract-bystander",
  email: "user-data-contract-bystander@example.test",
  tenantId: "user-data-contract-tenant",
};

type Store = (subject: UserDataSubject) => Promise<void>;

interface TablePolicy {
  table: typeof Table;
  userData: "erased" | "none";
  store: Store;
}

function userOf(subject: UserDataSubject): User {
  return Object.assign(new User(), {
    _id: subject.userId,
    email: subject.email,
  });
}

function savedQuery(shared: boolean) {
  return {
    name: `saved ${randomUUID()}`,
    description: "",
    query: QUERY,
    source: "diagram_layouts",
    language: "aql" as const,
    shared,
  };
}

const POLICIES: readonly TablePolicy[] = [
  {
    table: QueryHistoryRow,
    userData: "erased",
    store: async (subject) => {
      await new DatabaseQueryController().execute(userOf(subject), {
        query: QUERY,
        source: "diagram_layouts",
        language: "aql",
      });
    },
  },
  {
    table: SavedQueryRow,
    userData: "erased",
    store: async (subject) => {
      const controller = new DatabaseQueryController();
      await controller.createSaved(userOf(subject), savedQuery(true));
      await controller.createSaved(userOf(subject), savedQuery(false));
    },
  },
  {
    table: ConnectionSelection,
    userData: "erased",
    store: async (subject) => {
      await new DatabaseConnectionsController().select(userOf(subject), {
        connection: OWN_CONNECTION,
      });
    },
  },
  {
    table: DiagramLayout,
    userData: "none",
    store: async (subject) => {
      await new DatabaseDiagramController().putLayout(
        userOf(subject),
        OWN_CONNECTION,
        DIAGRAM_SCHEMA,
        { positions: { customers: { x: 1, y: 2 } } },
      );
    },
  },
  {
    table: DiagramNote,
    userData: "none",
    store: async (subject) => {
      await new DatabaseDiagramController().createNote(
        userOf(subject),
        OWN_CONNECTION,
        {
          schemaName: DIAGRAM_SCHEMA,
          text: "note",
          x: 0,
          y: 0,
          width: 200,
          height: 80,
        },
      );
    },
  },
];

async function rowsNaming(
  table: typeof Table,
  userId: string,
): Promise<{ _id: string }[]> {
  const rows = await table.table(CROSS_INSTANCE).run();
  return rows.filter((row) => JSON.stringify(row).includes(userId));
}

async function forget(table: typeof Table, userId: string): Promise<void> {
  for (const row of await rowsNaming(table, userId)) {
    await table.table().get(row._id).delete().run();
  }
}

async function clearDiagrams(): Promise<void> {
  const layout = await GetModel(DiagramLayoutModel).getFor(
    OWN_CONNECTION,
    DIAGRAM_SCHEMA,
  );
  if (layout) await GetModel(DiagramLayoutModel).delete(layout._id);
  const notes = GetModel(DiagramNoteModel);
  for (const note of await notes.listFor(OWN_CONNECTION, DIAGRAM_SCHEMA)) {
    await notes.delete(note._id);
  }
}

describe("[integration] user data contract", () => {
  after(clearDiagrams);

  for (const { table, userData, store } of POLICIES) {
    it(`${table.name} holds ${userData === "erased" ? "data the module erases for a deleted user and spares another user's" : "no data about users"}`, async () => {
      if (userData === "none") {
        try {
          await assertUserDataContract({
            userData: "none",
            tables: [table],
            store,
          });
        } finally {
          await clearDiagrams();
        }
        return;
      }
      await store(BYSTANDER);
      try {
        await assertUserDataContract({
          userData: "erased",
          tables: [table],
          store,
        });
        assert.notEqual(
          (await rowsNaming(table, BYSTANDER.userId)).length,
          0,
          "the bystander's rows are still there",
        );
      } finally {
        await forget(table, BYSTANDER.userId);
      }
    });
  }
});
