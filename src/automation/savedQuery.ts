import type { Query } from "@antelopejs/interface-database";
import { GetModel } from "@antelopejs/interface-database-decorators";
import type { ActionType } from "@antelopejs/interface-dms-automation";
import { SavedQueryModel, type SavedQueryRow } from "../db";
import { untaggedRow } from "../service/jsonRows";
import {
  affectedRows,
  containsMutation,
  describeUnknownQueryTarget,
  dryRun,
  operationOf,
  type QueryOperation,
  readQueryTarget,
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
import { runAsProcedureWrite } from "./procedureWrites";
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

interface SavedQueryRequest {
  name: string;
  query: SavedQueryRow["query"];
  allowWrite: boolean;
  maxRows: number;
}

/** Reads the action's input and loads the saved query it names. */
async function loadSaved(input: NodeInput): Promise<SavedQueryRequest> {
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
  return { name: saved.name, query: saved.query, allowWrite, maxRows };
}

/** Decodes a saved query; a query that writes needs `allowWrite`. */
function decodeSaved(request: SavedQueryRequest): PreparedQuery {
  const root = decodeRunnable(request.query);
  const mutation = containsMutation(root);
  if (mutation && !request.allowWrite) {
    throw new Error(
      `Saved query "${request.name}" writes: turn on Allow write to run it`,
    );
  }
  return {
    name: request.name,
    root,
    mutation,
    operation: operationOf(root),
    maxRows: request.maxRows,
  };
}

/** Refuses a query that points at an unknown schema, table or instance. */
async function assertKnownTarget(query: PreparedQuery): Promise<void> {
  const unknownTarget = await describeUnknownQueryTarget(
    readQueryTarget(query.root),
  );
  if (unknownTarget) throw new Error(unknownTarget);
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
  const write = () => runQuery(query.root, true, query.maxRows);
  if (!origin) return write();
  return runAsProcedureWrite(
    origin,
    readWriteTarget(query.root),
    write,
    ({ raw }) => changedRows(raw),
  );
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
    return asStep(async () => {
      const query = decodeSaved(await loadSaved(input));
      await assertKnownTarget(query);
      if (!query.mutation) return run(query);
      const startedAt = Date.now();
      const measure = await dryRun(query.root);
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
    });
  },
  execute(input) {
    return asStep(async () => {
      const query = decodeSaved(await loadSaved(input));
      await assertKnownTarget(query);
      return run(query);
    });
  },
};
