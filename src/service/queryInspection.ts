import {
  CROSS_INSTANCE,
  IsStagedObject,
  Query,
} from "@antelopejs/interface-database";
import {
  type QueryStage,
  StagedObject,
} from "@antelopejs/interface-database/common";
import { CROSS_INSTANCE_SENTINEL } from "../types/constants";
import type { JsonObject } from "../types/json";
import { isNumber, isObject, isRecord, isString } from "../utils/guards";
import { OWN_DATABASE } from "./database";
import { listSchemaInstances } from "./introspect";
import type { QueryTarget } from "./types";

export type QueryOperation =
  | "read"
  | "insert"
  | "update"
  | "replace"
  | "delete";

/** What a mutating query is about to do, measured before it runs. */
export interface DryRunResult extends QueryTarget {
  operation: QueryOperation;
  /**
   * Rows the write would touch: the documents an insert carries, or the rows
   * its selection matches. Null when they are not measured: the write is
   * nested in another stage, creates or removes an instance, or is an atomic
   * mutation, which depends on the row's revision.
   */
  rows: number | null;
}

function writeOf(stage: QueryStage): QueryOperation | undefined {
  switch (stage.stage) {
    case "insert":
    case "update":
    case "replace":
    case "delete":
      return stage.stage;
    case "createInstance":
      return "insert";
    case "destroyInstance":
      return "delete";
    case "atomicMutation": {
      const request: unknown = stage.args[1];
      return isRecord(request) && request.type === "update"
        ? "update"
        : "delete";
    }
    default:
      return undefined;
  }
}

function optionId(
  stage: QueryStage | undefined,
): string | typeof CROSS_INSTANCE | undefined {
  const options = stage?.options;
  const id: unknown =
    isObject(options) && "id" in options ? options.id : undefined;
  if (isString(id)) return id;
  return id === CROSS_INSTANCE ? CROSS_INSTANCE : undefined;
}

function instanceLabel(
  id: string | typeof CROSS_INSTANCE | undefined,
): string | undefined {
  return id === CROSS_INSTANCE || id === CROSS_INSTANCE_SENTINEL ? "*" : id;
}

/**
 * The schema, instance and table a query chain starts from. An `instance()`
 * with no id is the default instance.
 */
export function readQueryTarget(root: StagedObject): QueryTarget {
  const stages = root.build();
  const find = (name: string) => stages.find((stage) => stage.stage === name);
  const schema = optionId(find("schema"));
  const table = optionId(find("table"));
  const instanceStage = find("instance");
  return {
    schema: isString(schema) ? schema : undefined,
    instance: instanceStage
      ? (instanceLabel(optionId(instanceStage)) ?? "")
      : undefined,
    table: isString(table) ? table : undefined,
  };
}

/**
 * {@link readQueryTarget} of a query as it is stored. Reads the encoded stages
 * without decoding them, so a run an older release kept, whose query no longer
 * decodes, still tells where it pointed.
 */
export function storedQueryTarget(query: JsonObject | null): QueryTarget {
  const stages: unknown[] =
    isRecord(query) && Array.isArray(query.stages) ? query.stages : [];
  const find = (name: string) =>
    stages.filter(isRecord).find((stage) => stage.stage === name);
  const idOf = (name: string) => {
    const options = find(name)?.options;
    return isRecord(options) && isString(options.id) ? options.id : undefined;
  };
  return {
    schema: idOf("schema"),
    instance: find("instance")
      ? (instanceLabel(idOf("instance")) ?? "")
      : undefined,
    table: idOf("table"),
  };
}

/** Where a query writes: its target, with the instance it creates or removes. */
export function readWriteTarget(root: StagedObject): QueryTarget {
  const target = readQueryTarget(root);
  const lifecycle = root
    .build()
    .find(
      ({ stage }) => stage === "createInstance" || stage === "destroyInstance",
    );
  return lifecycle
    ? { ...target, instance: instanceLabel(optionId(lifecycle)) ?? "" }
    : target;
}

/** Whether any stage of the chain, or of a query it embeds, writes. */
export function containsMutation(root: StagedObject): boolean {
  return root
    .build()
    .some(
      (stage) =>
        writeOf(stage) !== undefined ||
        stage.args.some((arg) => IsStagedObject(arg) && containsMutation(arg)),
    );
}

/**
 * What a query does: the operation of its first mutating stage, `update` for
 * a write nested in another stage, else `read`.
 */
export function operationOf(root: StagedObject): QueryOperation {
  const [operation] = root.build().flatMap((stage) => writeOf(stage) ?? []);
  return operation ?? (containsMutation(root) ? "update" : "read");
}

/** The query a non-empty chain of stages describes. */
function stagedQuery(stages: QueryStage[]): Query<unknown> {
  const [first, ...rest] = stages;
  return rest.reduce(
    (previous, stage) => new Query(stage, previous),
    new Query<unknown>(first),
  );
}

/** A single-row selection (`get`) answers the row or nothing. */
async function countSelected(prefix: QueryStage[]): Promise<number> {
  if (prefix.at(-1)?.stage === "get") {
    const row = await stagedQuery(prefix).run();
    return row === null || row === undefined ? 0 : 1;
  }
  const count: unknown = await stagedQuery([
    ...prefix,
    { stage: "count", options: { field: undefined }, args: [] },
  ]).run();
  return isNumber(count) ? count : 0;
}

function insertedDocuments(stage: QueryStage): number {
  const documents: unknown = stage.args?.[0];
  return Array.isArray(documents) ? documents.length : 1;
}

async function countWritten(root: StagedObject): Promise<number | null> {
  const stages = root.build();
  const index = stages.findIndex((stage) => writeOf(stage) !== undefined);
  if (index < 0) return containsMutation(root) ? null : 0;
  const stage = stages[index];
  switch (stage.stage) {
    case "insert":
      return insertedDocuments(stage);
    case "update":
    case "replace":
    case "delete":
      return countSelected(stages.slice(0, index));
    default:
      return null;
  }
}

/**
 * Measures what a query would write without writing: the operation of its
 * first mutating stage and the rows that stage would touch.
 */
export async function dryRun(root: StagedObject): Promise<DryRunResult> {
  return {
    ...readWriteTarget(root),
    operation: operationOf(root),
    rows: await countWritten(root),
  };
}

/**
 * Instances named in an unknown-instance error, so the message stays short
 * on a schema with one instance per tenant.
 */
const LISTED_INSTANCES = 10;

/**
 * Why a query cannot run where it points: an unknown schema, table or
 * instance. A store reading a missing table, or an instance that was never
 * created, answers no row, which reads like an empty table; the console says
 * what is wrong instead.
 */
export async function describeUnknownQueryTarget(
  target: QueryTarget,
): Promise<string | null> {
  if (!target.schema) return null;
  const schema = OWN_DATABASE.schemas().get(target.schema);
  if (!schema) return `Unknown schema "${target.schema}"`;
  if (
    target.table &&
    !(
      isObject(schema.definition) &&
      Object.hasOwn(schema.definition, target.table)
    )
  ) {
    return `Unknown table "${target.table}" in schema ${target.schema}`;
  }
  const instance = target.instance;
  if (!instance || instance === "*") return null;
  const named = await listSchemaInstances(OWN_DATABASE, schema);
  if (named.includes(instance)) return null;
  const listed = named.slice(0, LISTED_INSTANCES).map((id) => `"${id}"`);
  const more = named.length > listed.length ? ", …" : "";
  const known = listed.length
    ? ` (instances: ${listed.join(", ")}${more})`
    : " (it has no named instance)";
  return `Unknown instance "${instance}" in schema ${target.schema}${known}`;
}

/** The chain's own target, then the ones of the queries its stages embed. */
function queryTargets(root: StagedObject): QueryTarget[] {
  const embedded = root
    .build()
    .flatMap(({ args }) => args.filter((arg) => IsStagedObject(arg)));
  return [readQueryTarget(root), ...embedded.flatMap(queryTargets)];
}

/**
 * Why a query cannot run, as {@link describeUnknownQueryTarget} says it: the
 * first unknown target of the chain, or of a query it embeds in a union, a join
 * or a lookup.
 */
export async function describeUnknownTarget(
  root: StagedObject,
): Promise<string | null> {
  for (const target of queryTargets(root)) {
    const unknown = await describeUnknownQueryTarget(target);
    if (unknown) return unknown;
  }
  return null;
}

/**
 * Rows a run changed or answered: update, replace and delete answer the
 * number of rows they touched, not rows.
 */
export function affectedRows(
  answered: number | undefined,
  rows: number,
  mutation: boolean,
): number {
  return mutation && answered !== undefined ? answered : rows;
}
