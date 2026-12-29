import type {
  ActionType,
  DataNodeType,
  TriggerType,
} from "@antelopejs/interface-dms-automation";
import { connectionStatusTrigger } from "./connectionStatus";
import { healthAction } from "./health";
import { procedureWrites } from "./procedureWrites";
import { countRowsAction, getRowAction } from "./rowActions";
import { fieldChangedNode, rowDiffNode } from "./rowDiff";
import { runSavedQueryAction } from "./savedQuery";
import { tableWatchTrigger } from "./tableWatch";

const AUTOMATION_INTERFACE_PACKAGE = "@antelopejs/interface-dms-automation";

type AutomationInterface =
  typeof import("@antelopejs/interface-dms-automation");

interface ModuleLoadError extends Error {
  code?: string;
}

export const TRIGGERS: TriggerType[] = [
  tableWatchTrigger,
  connectionStatusTrigger,
];
export const ACTIONS: ActionType[] = [
  getRowAction,
  countRowsAction,
  runSavedQueryAction,
  healthAction,
];
export const DATA_NODES: DataNodeType[] = [rowDiffNode, fieldChangedNode];

function isMissingAutomationInterface(error: ModuleLoadError): boolean {
  const firstLine = error.message.split("\n", 1)[0] ?? "";
  return (
    error.code === "MODULE_NOT_FOUND" &&
    firstLine === `Cannot find module '${AUTOMATION_INTERFACE_PACKAGE}'`
  );
}

async function loadAutomationInterface(): Promise<
  AutomationInterface | undefined
> {
  try {
    return await import("@antelopejs/interface-dms-automation");
  } catch (error) {
    if (error instanceof Error && isMissingAutomationInterface(error)) {
      return undefined;
    }
    throw error;
  }
}

/** The registration calls of the automation interface. */
export type NodeRegistry = Pick<
  AutomationInterface,
  | "RegisterTriggerType"
  | "UnregisterTriggerType"
  | "RegisterActionType"
  | "UnregisterActionType"
  | "RegisterDataNodeType"
  | "UnregisterDataNodeType"
>;

/** Declares every database automation node type on `registry`. */
export function registerNodes(registry: NodeRegistry): void {
  for (const trigger of TRIGGERS) registry.RegisterTriggerType(trigger);
  for (const action of ACTIONS) registry.RegisterActionType(action);
  for (const node of DATA_NODES) registry.RegisterDataNodeType(node);
}

/** Withdraws every database automation node type from `registry`. */
export function unregisterNodes(registry: NodeRegistry): void {
  for (const trigger of TRIGGERS) registry.UnregisterTriggerType(trigger.id);
  for (const action of ACTIONS) registry.UnregisterActionType(action.id);
  for (const node of DATA_NODES) registry.UnregisterDataNodeType(node.id);
}

/**
 * Declares the database automation node types when the optional automation
 * interface package is installed. Without a module implementing it, the
 * registrations are inert.
 */
export async function registerAutomationNodes(): Promise<void> {
  const automation = await loadAutomationInterface();
  if (automation) registerNodes(automation);
}

/**
 * Withdraws the node types and forgets the procedure writes.
 */
export async function unregisterAutomationNodes(): Promise<void> {
  procedureWrites.reset();
  const automation = await loadAutomationInterface();
  if (automation) unregisterNodes(automation);
}
