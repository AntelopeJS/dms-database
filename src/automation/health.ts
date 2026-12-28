import type {
  ActionType,
  JsonSchema,
} from "@antelopejs/interface-dms-automation";
import { OWN_CONNECTION } from "../service/database";
import type { Database } from "../service/database";
import {
  driverLabelOf,
  getStorageStats,
  type StorageStats,
} from "../service/health";
import {
  type ConnectionProbe,
  type ConnectionStatus,
  probeConnection,
} from "../service/probe";
import { resolveConnection } from "../service/rows";
import { asStep } from "./errors";
import {
  booleanInput,
  integerInput,
  stringInput,
  type NodeInput,
} from "./inputs";
import {
  fieldHint,
  fieldTitle,
  nodeText,
  outputHint,
  type NodeTexts,
} from "./i18n";

const HEALTH: NodeTexts = "actions.health";

const NAME_LENGTH = 128;
const DEFAULT_LARGEST_TABLES = 10;
const MAX_LARGEST_TABLES = 50;

type HealthOutput = {
  connection: string;
  status: ConnectionStatus;
  latencyMs: number | null;
  error: string | null;
  driver: string | null;
  checkedAt: string;
  schemaCount: number | null;
  tableCount: number | null;
  relationCount: number | null;
  indexCount: number | null;
  totalRows: number | null;
  largestTables: { schema: string; table: string; rows: number }[];
};

const COUNT_OR_NULL = { type: ["number", "null"] };

const INPUT_SCHEMA: JsonSchema = {
  type: "object",
  properties: {
    connection: {
      type: "string",
      title: fieldTitle("connection"),
      description: fieldHint(HEALTH, "connection"),
      default: OWN_CONNECTION,
      maxLength: NAME_LENGTH,
    },
    includeStats: {
      type: "boolean",
      title: fieldTitle("includeStats"),
      description: fieldHint(HEALTH, "includeStats"),
      default: true,
    },
    largestTables: {
      type: "integer",
      title: fieldTitle("largestTables"),
      description: fieldHint(HEALTH, "largestTables"),
      default: DEFAULT_LARGEST_TABLES,
      minimum: 0,
      maximum: MAX_LARGEST_TABLES,
    },
  },
};

const OUTPUT_SCHEMA: JsonSchema = {
  type: "object",
  properties: {
    connection: { type: "string" },
    status: { type: "string", enum: ["ok", "down"] },
    latencyMs: COUNT_OR_NULL,
    error: {
      type: ["string", "null"],
      description: outputHint(HEALTH, "error"),
    },
    driver: {
      type: ["string", "null"],
      description: outputHint(HEALTH, "driver"),
    },
    checkedAt: { type: "string", format: "date-time" },
    schemaCount: COUNT_OR_NULL,
    tableCount: COUNT_OR_NULL,
    relationCount: COUNT_OR_NULL,
    indexCount: COUNT_OR_NULL,
    totalRows: {
      type: ["number", "null"],
      description: outputHint(HEALTH, "totalRows"),
    },
    largestTables: {
      type: "array",
      items: {
        type: "object",
        properties: {
          schema: { type: "string" },
          table: { type: "string" },
          rows: { type: "number" },
        },
      },
      description: outputHint(HEALTH, "largestTables"),
    },
  },
  required: [
    "connection",
    "status",
    "latencyMs",
    "error",
    "driver",
    "checkedAt",
    "schemaCount",
    "tableCount",
    "relationCount",
    "indexCount",
    "totalRows",
    "largestTables",
  ],
};

/**
 * Builds the health action on a probe and a count of the database, which a
 * test replaces.
 *
 * @param probe Probes the database
 * @param stats Counts its schemas, tables and rows
 * @returns The action type
 */
export function createHealthAction(
  probe: (db: Database) => Promise<ConnectionProbe> = probeConnection,
  stats: (db: Database) => Promise<StorageStats> = getStorageStats,
): ActionType<NodeInput, HealthOutput> {
  return {
    id: "database.health",
    name: nodeText(HEALTH, "name"),
    description: nodeText(HEALTH, "description"),
    icon: "i-ph-heartbeat",
    sideEffects: false,
    inputSchema: INPUT_SCHEMA,
    outputSchema: OUTPUT_SCHEMA,
    execute(input) {
      return asStep(async () => {
        const connection = stringInput(input, "connection", {
          max: NAME_LENGTH,
          fallback: OWN_CONNECTION,
        });
        const includeStats = booleanInput(input, "includeStats", true);
        const largest = integerInput(input, "largestTables", {
          fallback: DEFAULT_LARGEST_TABLES,
          min: 0,
          max: MAX_LARGEST_TABLES,
        });
        const db = await resolveConnection(connection);
        const checkedAt = new Date().toISOString();
        const answer = await probe(db);
        const counted =
          includeStats && answer.status === "ok" ? await stats(db) : undefined;
        const driver = await driverLabelOf(db);
        return {
          connection,
          status: answer.status,
          latencyMs: answer.latencyMs,
          error: answer.error,
          driver,
          checkedAt,
          schemaCount: counted?.schemaCount ?? null,
          tableCount: counted?.tableCount ?? null,
          relationCount: counted?.relationCount ?? null,
          indexCount: counted?.indexCount ?? null,
          totalRows: counted?.totalRows ?? null,
          largestTables: counted ? counted.storage.slice(0, largest) : [],
        };
      });
    },
  };
}

export const healthAction = createHealthAction();
