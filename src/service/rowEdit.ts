import { CROSS_INSTANCE } from "@antelopejs/interface-database";
import {
  isJsonContainer,
  isJsonValue,
  type JsonObject,
  type JsonValue,
} from "../types/json";
import type { StoredRow } from "../types/stored";
import { isBoolean, isNumber, isObject, isRecord } from "../utils/guards";
import { cellToText } from "../utils/query";
import { type BrowseSelection, fetchColumns, resolveTable } from "./browse";
import type { Database } from "./database";
import { hasInstances } from "./introspect";
import { REFUSALS, refuse } from "./refusals";

/** Fields a write never touches: the immutable primary key and the browse-only instance tag. */
const PROTECTED_FIELDS = new Set(["_id", "_instance"]);

/**
 * A JSON object or list is the contract: this round-trips it through JSON.
 */
function normalizeJsonValue(
  value: JsonObject | JsonValue[],
): JsonValue | undefined {
  try {
    const parsed: unknown = JSON.parse(JSON.stringify(value));
    return isJsonValue(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

/** Sentinel: the field must not be written (protected, unchanged, or invalid). */
const SKIP_FIELD = Symbol("skip");

type EditValue = JsonValue | Date | typeof SKIP_FIELD;

/** `null` clears a cell, which is also how an undo restores an empty one. */
function resolveClearedValue(
  current: StoredRow,
  field: string,
): null | typeof SKIP_FIELD {
  const before = current.get(field);
  return before === null || before === undefined ? SKIP_FIELD : null;
}

function resolveStructuredValue(
  current: StoredRow,
  field: string,
  value: JsonObject | JsonValue[],
): JsonValue | typeof SKIP_FIELD {
  const normalized = normalizeJsonValue(value);
  if (!isJsonContainer(normalized)) return SKIP_FIELD;
  const before = current.get(field);
  try {
    if (
      isObject(before) &&
      JSON.stringify(before) === JSON.stringify(normalized)
    )
      return SKIP_FIELD;
  } catch {}
  return normalized;
}

/**
 * A date cell takes a date or nothing: a value that is not one is refused
 * (400) rather than dropped, which would answer a save that wrote nothing.
 */
function resolveDateValue(
  field: string,
  before: Date,
  value: string | number | boolean,
) {
  const date = isBoolean(value) ? null : new Date(value);
  refuse(date && !Number.isNaN(date.getTime()), REFUSALS.invalidDate, {
    field,
    value: JSON.stringify(value),
  });
  return date.getTime() === before.getTime() ? SKIP_FIELD : date;
}

/**
 * Decide the value to persist for a single edited field, or SKIP_FIELD to drop
 * the write. Dates travel as ISO text: a date cell stays a date. Cells echoed
 * back unchanged are skipped. The string comparison also covers an object cell
 * echoed as its string form by a whole-row client ("1,2" for [1, 2]): dropping
 * that write protects the structured value from an accidental destructive
 * cast, and deliberate structured edits go through the object branch. It
 * compares the client's string form of a cell against the stored value's
 * through cellToText (JSON would defeat it), which also survives a stored cell
 * whose own `toString` is not callable: the browser is schemaless, so a column
 * really can be named `toString`.
 */
function resolveEditValue(
  current: StoredRow,
  field: string,
  value: JsonValue,
): EditValue {
  if (PROTECTED_FIELDS.has(field)) return SKIP_FIELD;
  if (value === null) return resolveClearedValue(current, field);
  if (isObject(value)) return resolveStructuredValue(current, field, value);
  if (isNumber(value) && !Number.isFinite(value)) return SKIP_FIELD;
  const before = current.get(field);
  if (before instanceof Date) return resolveDateValue(field, before, value);
  if (
    before !== null &&
    before !== undefined &&
    cellToText(before) === cellToText(value)
  ) {
    return SKIP_FIELD;
  }
  return value;
}

/**
 * Turns a submitted edit body into a sanitised update map with a null
 * prototype so a column literally named `__proto__` creates an own key instead
 * of reparenting the object.
 */
export function buildEditUpdates(
  current: StoredRow,
  body: JsonObject,
): Record<string, JsonValue | Date> {
  const updates = Object.fromEntries(
    Object.entries(body).flatMap(([field, value]) => {
      const resolved = resolveEditValue(current, field, value);
      return resolved === SKIP_FIELD ? [] : [[field, resolved]];
    }),
  );
  Reflect.setPrototypeOf(updates, null);
  return updates;
}

/**
 * Refuses an edit of an external database that names a field the table
 * neither declares, nor shows in its rows, nor holds in the edited row: the
 * field name goes to the customer's database as it is. The project's own
 * database, schemaless, keeps taking a new field. The fields an edit skips
 * (`_id`, `_instance`) pass. The table is only asked for its columns when the
 * edited row lacks a field.
 *
 * @param db The database written to
 * @param selection The table
 * @param rowFields The edited row's fields
 * @param body The edit
 */
async function assertKnownFields(
  db: Database,
  selection: BrowseSelection,
  rowFields: string[],
  body: JsonObject,
): Promise<void> {
  if (hasInstances(db)) return;
  const onRow = new Set([...rowFields, ...PROTECTED_FIELDS]);
  const others = Object.keys(body).filter((field) => !onRow.has(field));
  if (others.length === 0) return;
  const { columns } = await fetchColumns(db, selection);
  const unknown = others.filter((field) => !columns.includes(field));
  refuse(unknown.length === 0, REFUSALS.unknownColumn, {
    column: unknown.join(", "),
  });
}

/**
 * Applies an edit to one row and answers the row as stored. Writes are
 * scoped to a single instance: the cross-instance view is a read-only union,
 * so there is no unambiguous row to mutate. The adapter
 * counts modified rows, not matches: zero can mean either a concurrent
 * deletion or an unchanged value, and only a read distinguishes them, so a
 * successful save of a row that no longer exists is never echoed. Otherwise
 * the values are validated and type-stable, so the merged row is echoed
 * rather than paying a second read.
 *
 * @param db The database the row lives in
 * @param selection The row's schema, instance and table
 * @param id The row's key
 * @param body The fields to write
 * @returns The row after the edit
 */
export async function editRow(
  db: Database,
  selection: BrowseSelection,
  id: string,
  body: JsonObject,
): Promise<object> {
  refuse(selection.instance !== CROSS_INSTANCE, REFUSALS.crossInstanceEdit);
  const target = resolveTable(db, selection).get(id);
  const existing: unknown = await target.run();
  refuse(isRecord(existing), REFUSALS.rowNotFound);
  await assertKnownFields(db, selection, Object.keys(existing), body);
  const updates = buildEditUpdates(new Map(Object.entries(existing)), body);
  if (Object.keys(updates).length > 0) {
    const changed = await target.update(updates).run();
    if (changed === 0) {
      const persisted: unknown = await target.run();
      refuse(isObject(persisted), REFUSALS.rowNotFound);
      return persisted;
    }
  }
  return { ...existing, ...updates };
}
