import type { Tone } from "@antelopejs/interface-dms/base/types/tone";
import type { JsonObject } from "../types/json";
import type { FieldDescriptor } from "./fieldDescriptor";

/**
 * Resolved form of an upstream `@Relation` declaration
 * (see `@antelopejs/interface-database-decorators/relation`), as produced by
 * the schema introspection.
 */
export interface RelationDeclaration {
  fromField: string;
  toSchema: string;
  toTable: string;
  toField: string;
  many: boolean;
}

interface IndexDefinition {
  fields?: string[];
  multi?: boolean;
}

/** What a table declares, known without a query. */
export interface TableDeclaration {
  name: string;
  indexes: Record<string, IndexDefinition>;
  relations: RelationDeclaration[];
  modifiers: Record<string, string[]>;
}

/** A schema and what its tables declare, known without a query. */
export interface SchemaDeclaration {
  id: string;
  tables: TableDeclaration[];
}

/** A declared table with its columns, which need a sample of its rows. */
export interface TableSummary extends TableDeclaration {
  fields: Record<string, FieldDescriptor>;
}

export interface SchemaSummary {
  id: string;
  options: Record<string, never>;
  tables: TableSummary[];
}

export type SchemaLabelColor = Tone;

export interface SchemaLabel {
  text: string;
  color?: SchemaLabelColor;
}

export interface SchemaStats {
  tableCount: number;
  elementCount: number;
  instanceCount: number;
}

/** A schema's label, row counts and named instances. */
export interface SchemaFigures {
  label?: SchemaLabel;
  stats: SchemaStats;
  instances: string[];
}

export type SchemaSummaryWithStats = SchemaSummary & SchemaFigures;

export type QueryLanguage = "aql";

export interface SavedQuery {
  id: string;
  userId: string;
  name: string;
  description: string;
  query: JsonObject;
  source: string;
  language: QueryLanguage;
  shared: boolean;
  createdAt: string;
  updatedAt: string;
  /** Who saved it, for the team's shared queries. */
  ownerName?: string;
}

/** How a query run ended. */
export type QueryRunStatus = "ok" | "error";

/** Where a query reads or writes, as far as its chain names it. */
export interface QueryTarget {
  schema?: string;
  /** Empty for the default instance, `*` for every one. */
  instance?: string;
  table?: string;
}

export interface HistoryRun {
  id: string;
  userId: string;
  source: string;
  language: QueryLanguage;
  executedAt: string;
  durationMs: number;
  rowCount: number;
  status: QueryRunStatus;
  /** Whether the query wrote (insert, update, replace or delete). */
  mutation: boolean;
  /** What the failed run reported. */
  error?: string;
}

/** A run read alone, with its encoded query. */
export interface HistoryEntry extends HistoryRun {
  query: JsonObject;
}

/** A run of the history list: where it pointed stands for its encoded query, often longer than its text. */
export interface ListedRun extends HistoryRun {
  target: QueryTarget;
}

export interface ExecuteResult {
  /** Each row a non-array object; any other answer, or list entry, is wrapped as `{ value }`. */
  rows: object[];
  /** Rows the query answered; above `rows.length` when they were cut. */
  rowCount: number;
  truncated: boolean;
  mutation: boolean;
  executedAt: string;
  durationMs: number;
}
