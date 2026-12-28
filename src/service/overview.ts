import { GetModel } from "@antelopejs/interface-database-decorators";
import type { ActivityFeedItem } from "@antelopejs/interface-dms/base/activity-feed";
import type { NavCardItem } from "@antelopejs/interface-dms/base/nav-card-grid";
import type { TopListItem } from "@antelopejs/interface-dms/base/top-list-card";
import type {
  ComposedText,
  ComposedTextParam,
} from "@antelopejs/interface-dms/base/types/composed-text";
import type { Tone } from "@antelopejs/interface-dms/base/types/tone";
import { QueryHistoryModel, type QueryHistoryRow } from "../db";
import { DATABASE_PATHS } from "../module";
import { OVERVIEW_FEED_LIMIT, SLOW_QUERY_MS } from "../types/constants";
import type { Database } from "./database";
import { getStorageStats } from "./health";
import { hasInstances, listSchemaDeclarationsWithStats } from "./introspect";
import { probeConnection } from "./probe";
import type { QueryRunStatus, SchemaDeclaration, SchemaFigures } from "./types";

const SCHEMA_ICON = "i-ph-stack";
const QUERY_ICON = "i-ph-code";

function tableLink(schema: string, table: string): string {
  const query = new URLSearchParams({ schema, table });
  return `${DATABASE_PATHS.data}?${query.toString()}`;
}

/** The cards' texts, composed by the dashboard in the reader's language. */
const CARD_TEXT = "$dms_database.overview.schemas.card";

function cardText(
  name: string,
  params: Record<string, ComposedTextParam>,
): ComposedText {
  return { key: `${CARD_TEXT}.${name}`, params };
}

/** A count in its short form (501.6k), which still picks the plural. */
function compactCount(name: string, value: number): ComposedText {
  return {
    ...cardText(name, { count: { type: "number", value, format: "compact" } }),
    plural: "count",
  };
}

function count(name: string, value: number): ComposedText {
  return cardText(name, { count: { type: "count", value } });
}

function schemaCard(
  db: Database,
  summary: SchemaDeclaration & SchemaFigures,
): NavCardItem {
  const relations = summary.tables.reduce(
    (sum, table) => sum + table.relations.length,
    0,
  );
  return {
    id: summary.id,
    title: summary.id,
    description: summary.label?.text,
    icon: SCHEMA_ICON,
    iconTone: summary.label?.color ?? "primary",
    to: `${DATABASE_PATHS.schemas}?${new URLSearchParams({ scope: summary.id }).toString()}`,
    tag: hasInstances(db)
      ? count("instances", summary.stats.instanceCount)
      : undefined,
    readout: [
      cardText("contents", {
        tables: count("tables", summary.stats.tableCount),
        rows: compactCount("rows", summary.stats.elementCount),
      }),
      count("relations", relations),
    ],
  };
}

/** One card per schema of a database, largest first. */
export async function listSchemaCards(db: Database): Promise<NavCardItem[]> {
  const summaries = await listSchemaDeclarationsWithStats(db);
  return summaries
    .sort((left, right) => right.stats.elementCount - left.stats.elementCount)
    .map((summary) => schemaCard(db, summary));
}

/** The tables of a database holding the most rows, across every schema; none while it is down. */
export async function listLargestTables(db: Database): Promise<TopListItem[]> {
  const { status } = await probeConnection(db);
  if (status !== "ok") return [];
  const { storage } = await getStorageStats(db);
  return storage.slice(0, OVERVIEW_FEED_LIMIT).map((entry) => ({
    id: `${entry.schema}::${entry.table}`,
    title: entry.table,
    description: entry.schema,
    value: entry.rows,
    icon: "i-ph-table",
    to: tableLink(entry.schema, entry.table),
  }));
}

/**
 * Rows written before runs recorded their status succeeded: only successful
 * runs used to be stored.
 */
function runStatusOf(row: Pick<QueryHistoryRow, "status">): QueryRunStatus {
  return row.status ?? "ok";
}

const STATUS_TONES: Record<QueryRunStatus, Tone> = {
  ok: "success",
  error: "error",
};

function runTone(row: QueryHistoryRow): Tone {
  if (runStatusOf(row) === "error") return STATUS_TONES.error;
  if (row.mutation) return "info";
  return row.durationMs > SLOW_QUERY_MS ? "warning" : STATUS_TONES.ok;
}

function runMeta(row: QueryHistoryRow): string[] {
  if (runStatusOf(row) === "error") {
    return ["$dms_database.overview.recent.failed"];
  }
  return [
    "$dms_database.overview.recent.duration",
    row.mutation
      ? "$dms_database.overview.recent.changed"
      : "$dms_database.overview.recent.rows",
  ];
}

function recentQueryItem(
  row: QueryHistoryRow & { _id: string },
): ActivityFeedItem {
  const executedAt =
    row.executedAt instanceof Date ? row.executedAt : new Date(row.executedAt);
  return {
    id: row._id,
    icon: QUERY_ICON,
    tone: runTone(row),
    title: row.source,
    meta: runMeta(row),
    params: {
      duration: String(row.durationMs),
      count: { type: "count", value: row.rowCount },
    },
    date: executedAt.toISOString(),
    to: `${DATABASE_PATHS.query}?${new URLSearchParams({ history: row._id }).toString()}`,
  };
}

/** The caller's latest query runs, newest first. */
export async function listRecentQueries(
  userId: string,
): Promise<ActivityFeedItem[]> {
  const { items } = await GetModel(QueryHistoryModel).listForUser(
    userId,
    OVERVIEW_FEED_LIMIT,
    0,
  );
  return items.map((row) => recentQueryItem(row));
}
