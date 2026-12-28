import { TIMED_OUT, withDeadline } from "../utils/deadline";
import type { Database } from "./database";
import { probeConnection } from "./probe";

/**
 * How long a connection may answer nothing before it is probed, in
 * milliseconds: with the probe's 3 seconds, the 10 a page of rows waits.
 */
const QUIET_MS = 7_000;

/** What is known of an external connection's answers. */
interface Line {
  /** When it last answered a read, in milliseconds. */
  heardAt: number;
  /** It answered neither its reads nor the probe, and nothing since: the next read is probed at once. */
  silent: boolean;
  probe?: Promise<void>;
}

const lines = new Map<string, Line>();

function lineOf({ connection }: Database): Line {
  const line = lines.get(connection) ?? { heardAt: 0, silent: false };
  lines.set(connection, line);
  return line;
}

/** Records that a database answered a read: what still runs on it is slow, not lost. */
export function heardFrom(db: Database): void {
  const line = lineOf(db);
  line.heardAt = Date.now();
  line.silent = false;
}

/** Learns whether a quiet database is silent, by one probe for every read that waits on it. */
function probeOnce(db: Database, line: Line): Promise<void> {
  line.probe ??= probe(db, line).finally(() => {
    line.probe = undefined;
  });
  return line.probe;
}

async function probe(db: Database, line: Line): Promise<void> {
  const askedAt = Date.now();
  const { status } = await probeConnection(db);
  if (status === "ok") heardFrom(db);
  line.silent = line.heardAt < askedAt;
}

/**
 * Waits for a read of an external database while the database shows signs of
 * life, and answers what the read answers when it fails once the database is
 * silent: no read answered for {@link QUIET_MS}, then no probe either.
 *
 * @param db The external database read
 * @param read The read, which never rejects
 * @param lost What the read answers when it fails
 * @returns The read's answer, or `lost`
 */
export async function whileAnswering<T>(
  db: Database,
  read: Promise<T>,
  lost: T,
): Promise<T> {
  const line = lineOf(db);
  const askedAt = Date.now();
  for (;;) {
    const quietAt = Math.max(askedAt, line.heardAt) + QUIET_MS;
    const wait = line.silent ? 0 : Math.max(0, quietAt - Date.now());
    const answer = await withDeadline(read, wait);
    if (answer !== TIMED_OUT) return answer;
    if (!line.silent && line.heardAt + QUIET_MS > Date.now()) continue;
    const late = await Promise.race([
      read,
      probeOnce(db, line).then((): typeof TIMED_OUT => TIMED_OUT),
    ]);
    if (late !== TIMED_OUT) return late;
    if (line.silent) return lost;
  }
}
