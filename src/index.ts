import {
  ConnectionSelectionModel,
  QueryHistoryModel,
  SavedQueryModel,
} from "./db";
import "./module";
import {
  GetModel,
  RegisterSchema,
} from "@antelopejs/interface-database-decorators";
import {
  Hook,
  type HookHandler,
  RegisterHook,
  UnregisterHook,
} from "@antelopejs/interface-dms/hooks";
import { AddFrontendModule } from "@antelopejs/interface-dms/page";
import {
  registerAutomationNodes,
  unregisterAutomationNodes,
} from "./automation";
import { type DmsDatabaseConfig, setModuleConfig } from "./config";
import { registerConnectionAccess } from "./connectionAccess";
import { SCHEMA_NAME } from "./types/constants";
import { frontendModule } from "./frontend-module";
import { recordOwnModule } from "./service/connections";

export type { DmsDatabaseConfig, ExternalConnectionConfig } from "./config";
export * from "./pages";
export * from "./routes";

/**
 * Forgets what the module keeps about a deleted user: the query history, every
 * saved query the user owns (shared ones included, which no one else could edit
 * or delete) and the selected database.
 */
export const forgetDeletedUser: HookHandler<Hook.USER_DELETED> = async ({
  userId,
}) => {
  await GetModel(QueryHistoryModel).clearForUser(userId);
  await GetModel(SavedQueryModel).clearForUser(userId);
  await GetModel(ConnectionSelectionModel).clearForUser(userId);
};

export async function construct(config?: DmsDatabaseConfig): Promise<void> {
  setModuleConfig(config);
  registerConnectionAccess();
  recordOwnModule();
  await AddFrontendModule(frontendModule());
}

export async function start(): Promise<void> {
  await RegisterSchema(SCHEMA_NAME);
  await registerAutomationNodes();
  RegisterHook(Hook.USER_DELETED, forgetDeletedUser);
}

export async function stop(): Promise<void> {
  UnregisterHook(Hook.USER_DELETED, forgetDeletedUser);
  await unregisterAutomationNodes();
}
