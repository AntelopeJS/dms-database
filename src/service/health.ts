import { getModuleConfig } from "../config";
import { TIMED_OUT, withDeadline } from "../utils/deadline";
import { resolveCatalog } from "./connections";
import { type Database, OWN_CONNECTION } from "./database";
import { getTableElementCount, listSchemaDeclarations } from "./introspect";
import {
  type ConnectionProbe,
  PROBE_DEADLINE_MS,
  probeConnection,
} from "./probe";

interface StorageEntry {
  schema: string;
  table: string;
  /** Row count — used as a storage proxy when byte size is unavailable. */
  rows: number;
}

export interface OverviewHealth extends ConnectionProbe, StorageStats {
  /**
   * Display label for the driver: the configured `driverLabel` for the own
   * database, or the engine and version reported by an external catalog.
   */
  driver: string | null;
  /** When the probe ran, as an ISO date. */
  checkedAt: string;
}

/** The size of a database: its schemas, tables, relations, indexes and rows. */
export interface StorageStats {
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

/** The most tables the totals count at once, or as many as the largest schema has. */
const COUNTS_AT_ONCE = 20;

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

/**
 * Counts a database's schemas, tables, relations and indexes, and the rows of
 * each table in its default instance. A row count is cached for 30 seconds,
 * and a count that fails reads as 0.
 */
export async function getStorageStats(db: Database): Promise<StorageStats> {
  const schemas = listSchemaDeclarations(db);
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
    schemaCount: schemas.length,
    tableCount: declared.length,
    relationCount,
    indexCount,
    totalRows,
    storage,
  };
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
  const [probe, driver] = await Promise.all([
    probeConnection(db),
    driverLabelOf(db),
  ]);
  const stats = probe.status === "ok" ? await getStorageStats(db) : NO_STATS;

  return {
    ...probe,
    ...stats,
    driver,
    checkedAt,
  };
}
