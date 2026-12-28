import { Logging } from "@antelopejs/interface-core/logging";
import { TIMED_OUT, withDeadline } from "../utils/deadline";
import type { Database } from "./database";

export type ConnectionStatus = "ok" | "down";

/** What one probe of a connection found. */
export interface ConnectionProbe {
  status: ConnectionStatus;
  latencyMs: number | null;
  error: string | null;
}

/** The longest the health probe waits, in milliseconds. */
export const PROBE_DEADLINE_MS = 3_000;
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
