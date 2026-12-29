import type { Query } from "@antelopejs/interface-database";
import { GetModel } from "@antelopejs/interface-database-decorators";
import type { ActionType } from "@antelopejs/interface-dms-automation";
import { SavedQueryModel } from "../db";
import { untaggedRow } from "../service/jsonRows";
import {
  affectedRows,
  containsMutation,
  describeUnknownTarget,
  dryRun,
  operationOf,
  type QueryOperation,
  readWriteTarget,
} from "../service/queryInspection";
import {
  decodeRunnable,
  normaliseRows,
  type QueryAnswer,
  runQuery,
} from "../service/queryRun";
import type { JsonObject } from "../types/json";
import { isFiniteNumber, isString } from "../utils/guards";
import { asStep } from "./errors";
import {
  booleanInput,
  integerInput,
  stringInput,
  type NodeInput,
} from "./inputs";
import { procedureWrites } from "./procedureWrites";
import {
  fieldHint,
  fieldTitle,
  nodeText,
  outputHint,
  type NodeTexts,
} from "./i18n";

const RUN_SAVED_QUERY: NodeTexts = "actions.runSavedQuery";

const MAX_QUERY_ID_LENGTH = 64;
const DEFAULT_MAX_ROWS = 100;
const MAX_ROWS = 1000;

type SavedQueryOutput = {
  queryName: string;
  operation: QueryOperation;
  mutation: boolean;
  simulated: boolean;
  rows: JsonObject[];
  rowCount: number | null;
  truncated: boolean;
  durationMs: number;
};

interface PreparedQuery {
  name: string;
  root: Query<unknown>;
  mutation: boolean;
  operation: QueryOperation;
  maxRows: number;
}

/** Reads the action's input, loads and checks the saved query, and runs or simulates it. */
async function executeSaved(
  input: NodeInput,
  simulate: boolean,
): Promise<SavedQueryOutput> {
  const queryId = stringInput(input, "queryId", {
    max: MAX_QUERY_ID_LENGTH,
    required: true,
  });
  const allowWrite = booleanInput(input, "allowWrite", false);
  const maxRows = integerInput(input, "maxRows", {
    fallback: DEFAULT_MAX_ROWS,
    min: 1,
    max: MAX_ROWS,
  });
  const saved = await GetModel(SavedQueryModel).get(queryId);
  if (!saved) throw new Error(`Saved query "${queryId}" not found`);
  const root = decodeRunnable(saved.query);
  const mutation = containsMutation(root);
  if (mutation && !allowWrite) {
    throw new Error(
      `Saved query "${saved.name}" writes: turn on Allow write to run it`,
    );
  }
  const unknownTarget = await describeUnknownTarget(root);
  if (unknownTarget) throw new Error(unknownTarget);
  const query: PreparedQuery = {
    name: saved.name,
    root,
    mutation,
    operation: operationOf(root),
    maxRows,
  };
  if (simulate && mutation) {
    const startedAt = Date.now();
    const measure = await dryRun(root);
    return {
      queryName: query.name,
      operation: query.operation,
      mutation: true,
      simulated: true,
      rows: [],
      rowCount: measure.rows,
      truncated: false,
      durationMs: Date.now() - startedAt,
    };
  }
  return run(query);
}

/**
 * Rows a write's answer says it changed: a count, the keys it inserted, one
 * for an atomic mutation it applied, or none for the id of a created instance.
 */
function changedRows(raw: QueryAnswer): number | undefined {
  if (isFiniteNumber(raw)) return raw;
  if (isString(raw)) return raw === "applied" ? 1 : 0;
  return Array.isArray(raw) ? raw.length : undefined;
}

async function runWrite(query: PreparedQuery): ReturnType<typeof runQuery> {
  const { GetProcedureOrigin } =
    await import("@antelopejs/interface-dms-automation");
  const origin = GetProcedureOrigin();
  if (!origin) return runQuery(query.root, true, query.maxRows);
  const write = procedureWrites.begin(origin, readWriteTarget(query.root));
  let changes: number | undefined;
  try {
    const answer = await runQuery(query.root, true, query.maxRows);
    changes = changedRows(answer.raw);
    return answer;
  } finally {
    procedureWrites.settle(write, changes);
  }
}

async function run(query: PreparedQuery): Promise<SavedQueryOutput> {
  const startedAt = Date.now();
  const answer = query.mutation
    ? await runWrite(query)
    : await runQuery(query.root, false, query.maxRows);
  const durationMs = Date.now() - startedAt;
  const rows = normaliseRows(answer.raw).map(
    (row) => untaggedRow(row).row ?? {},
  );
  return {
    queryName: query.name,
    operation: query.operation,
    mutation: query.mutation,
    simulated: false,
    rows: rows.slice(0, query.maxRows),
    rowCount: affectedRows(
      isFiniteNumber(answer.raw) ? answer.raw : undefined,
      answer.total ?? rows.length,
      query.mutation,
    ),
    truncated: rows.length > query.maxRows,
    durationMs,
  };
}

export const runSavedQueryAction: ActionType<NodeInput, SavedQueryOutput> = {
  id: "database.run-saved-query",
  name: nodeText(RUN_SAVED_QUERY, "name"),
  description: nodeText(RUN_SAVED_QUERY, "description"),
  icon: "i-ph-play-circle",
  inputSchema: {
    type: "object",
    properties: {
      queryId: {
        type: "string",
        title: fieldTitle("queryId"),
        description: fieldHint(RUN_SAVED_QUERY, "queryId"),
        minLength: 1,
        maxLength: MAX_QUERY_ID_LENGTH,
      },
      allowWrite: {
        type: "boolean",
        title: fieldTitle("allowWrite"),
        description: fieldHint(RUN_SAVED_QUERY, "allowWrite"),
        default: false,
      },
      maxRows: {
        type: "integer",
        title: fieldTitle("maxRows"),
        description: fieldHint(RUN_SAVED_QUERY, "maxRows"),
        default: DEFAULT_MAX_ROWS,
        minimum: 1,
        maximum: MAX_ROWS,
      },
    },
    required: ["queryId"],
  },
  outputSchema: {
    type: "object",
    properties: {
      queryName: { type: "string" },
      operation: {
        type: "string",
        enum: ["read", "insert", "update", "replace", "delete"],
      },
      mutation: {
        type: "boolean",
        description: outputHint(RUN_SAVED_QUERY, "mutation"),
      },
      simulated: {
        type: "boolean",
        description: outputHint(RUN_SAVED_QUERY, "simulated"),
      },
      rows: {
        type: "array",
        items: { type: "object" },
        description: outputHint(RUN_SAVED_QUERY, "rows"),
      },
      rowCount: {
        type: ["number", "null"],
        description: outputHint(RUN_SAVED_QUERY, "rowCount"),
      },
      truncated: {
        type: "boolean",
        description: outputHint(RUN_SAVED_QUERY, "truncated"),
      },
      durationMs: { type: "number" },
    },
    required: [
      "queryName",
      "operation",
      "mutation",
      "simulated",
      "rows",
      "rowCount",
      "truncated",
      "durationMs",
    ],
  },
  dryRun(input) {
    return asStep(() => executeSaved(input, true));
  },
  execute(input) {
    return asStep(() => executeSaved(input, false));
  },
};
