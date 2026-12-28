import { Logging } from "@antelopejs/interface-core/logging";
import { getModuleConfig } from "../config";
import { TIMED_OUT, withDeadline } from "../utils/deadline";
import { resolveCatalog } from "./connections";
import { type Database, OWN_CONNECTION } from "./database";
import { getTableElementCount, listSchemaDeclarations } from "./introspect";
import type { SchemaDeclaration } from "./types";

export type ConnectionStatus = "ok" | "down";

interface StorageEntry {
  schema: string;
  table: string;
  /** Row count — used as a storage proxy when byte size is unavailable. */
  rows: number;
}

export interface OverviewHealth {
  /** Overall connection status, derived from a probe query. */
  status: ConnectionStatus;
  /** Round-trip latency of the probe query, in milliseconds. */
  latencyMs: number | null;
  /**
   * Display label for the driver. Not introspectable through
   * interface-database; sourced from module config (`driverLabel`).
   */
  driver: string | null;
  /** When the probe ran, as an ISO date. */
  checkedAt: string;
  /** What the failed probe threw; null while the connection is up. */
  error: string | null;
  /** Number of registered schemas. */
  schemaCount: number;
  /** Total tables across all schemas. */
  tableCount: number;
  /** Total declared relations across all tables. */
  relationCount: number;
  /** Total declared indexes across all tables. */
  indexCount: number;
  /** Total rows across all tables. */
  totalRows: number;
  /** Per-table storage proxy (row counts), sorted descending. */
  storage: StorageEntry[];
}

/** What one probe of a connection found. */
export interface ConnectionProbe {
  status: ConnectionStatus;
  latencyMs: number | null;
  error: string | null;
}

interface StorageAggregate {
  tableCount: number;
  relationCount: number;
  indexCount: number;
  totalRows: number;
  storage: StorageEntry[];
}

/** The longest the health probe waits, in milliseconds. */
const PROBE_DEADLINE_MS = 3_000;
/** The most tables the totals count at once, or as many as the largest schema has. */
const COUNTS_AT_ONCE = 20;
const PROBE_OK = "ok";
const PROBE_REFUSED = "refused";

/**
 * Lightweight connection probe: time counting at most one row of the first
 * table of the first schema that has one, in its default instance, which every
 * database offers. No table registered -> "ok" with unknown latency.
 */
export async function probeConnection(db: Database): Promise<ConnectionProbe> {
  const probe = Array.from(db.schemas().values())
    .flatMap((schema) =>
      Object.keys(schema.definition).map((table) => ({ schema, table })),
    )
    .at(0);
  if (!probe) return { status: "ok", latencyMs: null, error: null };
  const startedAt = Date.now();
  const answer = await withDeadline(
    probe.schema
      .instance()
      .table(probe.table)
      .slice(0, 1)
      .count()
      .run()
      .then(
        () => PROBE_OK,
        (error: unknown) => {
          Logging.Warn(
            `[dms-database] ${db.connection} refused the probe`,
            error,
          );
          return PROBE_REFUSED;
        },
      ),
    PROBE_DEADLINE_MS,
  );
  if (answer === PROBE_OK) {
    return { status: "ok", latencyMs: Date.now() - startedAt, error: null };
  }
  if (answer === TIMED_OUT) {
    Logging.Warn(
      `[dms-database] ${db.connection} did not answer the probe in time`,
    );
  }
  return {
    status: "down",
    latencyMs: null,
    error:
      answer === TIMED_OUT
        ? "The database did not answer in time"
        : "The database refused the probe: see the server log",
  };
}

/**
 * Roll up table/index/row totals and the per-table storage proxy (row counts,
 * sorted descending) from what the schemas declare.
 */
async function aggregateStorage(
  db: Database,
  schemas: SchemaDeclaration[],
): Promise<StorageAggregate> {
  const declared = schemas.flatMap(({ id, tables }) =>
    tables.map((table) => ({ schema: id, table })),
  );
  const atOnce = Math.max(
    COUNTS_AT_ONCE,
    ...schemas.map(({ tables }) => tables.length),
  );
  let indexCount = 0;
  let relationCount = 0;
  let totalRows = 0;
  const storage: StorageEntry[] = [];

  for (let start = 0; start < declared.length; start += atOnce) {
    const batch = declared.slice(start, start + atOnce);
    const counts = await Promise.all(
      batch.map(({ schema, table }) =>
        getTableElementCount(db, schema, table.name),
      ),
    );
    batch.forEach(({ schema, table }, idx) => {
      const rows = counts[idx] ?? 0;
      totalRows += rows;
      indexCount += Object.keys(table.indexes ?? {}).length;
      relationCount += table.relations.length;
      storage.push({ schema, table: table.name, rows });
    });
  }

  storage.sort((a, b) => b.rows - a.rows);
  return {
    tableCount: declared.length,
    relationCount,
    indexCount,
    totalRows,
    storage,
  };
}

/**
 * The driver label a database shows: the configured one for the project's
 * own, the engine and version its catalog reports for an external one, or
 * `null` when the catalog does not answer in {@link PROBE_DEADLINE_MS}.
 */
export async function driverLabelOf(db: Database): Promise<string | null> {
  if (db.connection === OWN_CONNECTION) {
    return getModuleConfig().driverLabel ?? null;
  }
  const info = await withDeadline(
    resolveCatalog(db.connection)
      .Info()
      .catch(() => undefined),
    PROBE_DEADLINE_MS,
  );
  return info && info !== TIMED_OUT ? `${info.engine} ${info.version}` : null;
}

/** The size of a database: its schemas, tables, relations, indexes and rows. */
export interface StorageStats extends StorageAggregate {
  schemaCount: number;
}

/**
 * Counts a database's schemas, tables, relations and indexes, and the rows of
 * each table in its default instance. A row count is cached for 30 seconds,
 * and a count that fails reads as 0.
 */
export async function getStorageStats(db: Database): Promise<StorageStats> {
  const schemas = listSchemaDeclarations(db);
  const aggregate = await aggregateStorage(db, schemas);
  return { schemaCount: schemas.length, ...aggregate };
}

/** The statistics of a database that is down, which nothing counts. */
const NO_STATS: StorageStats = {
  schemaCount: 0,
  tableCount: 0,
  relationCount: 0,
  indexCount: 0,
  totalRows: 0,
  storage: [],
};

/**
 * Probes a database's connection and aggregates its overview statistics,
 * all zero while it is down: counting the tables of a database that stopped
 * answering would hold back the answer that says so.
 *
 * Status/latency come from a lightweight probe (counting at most one row of
 * the first table). Byte-size storage is not exposed by the
 * interface-database abstraction, so row counts stand in for it.
 */
export async function getOverviewHealth(db: Database): Promise<OverviewHealth> {
  const checkedAt = new Date().toISOString();
  const [{ status, latencyMs, error }, driver] = await Promise.all([
    probeConnection(db),
    driverLabelOf(db),
  ]);
  const stats = status === "ok" ? await getStorageStats(db) : NO_STATS;

  return {
    status,
    latencyMs,
    driver,
    checkedAt,
    error,
    ...stats,
  };
}
