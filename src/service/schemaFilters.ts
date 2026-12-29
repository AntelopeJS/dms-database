import {
  CROSS_INSTANCE,
  type InstanceId,
} from "@antelopejs/interface-database";
import { parseFilter } from "../utils/query";

/**
 * The URL keys of the filter bar, each filtering on the field of its name. The
 * Schemas page's filter bar (a frontend component above the table view) keeps
 * its state in the URL: `scope` (a schema), `instance`, `q` (a table or column
 * name) and `has` (relations, modifiers, empty). The table view reads these
 * keys from the URL as hidden filters and sends them to its source route as
 * `filter_<key>=is:<value>`, which reads them back here.
 */
const SCHEMA_FILTER_KEYS = ["scope", "instance", "q", "has"] as const;
type SchemaFilterKey = (typeof SCHEMA_FILTER_KEYS)[number];

/** Query parameter filter map for the Schemas page's source table view. */
export const SCHEMA_QUERY_FILTERS = Object.fromEntries(
  SCHEMA_FILTER_KEYS.map((key) => [key, { field: key }]),
);

/** The URL's `instance` for every instance; no value means the default one. */
const ALL_INSTANCES_PARAM = "all";

const HAS_FLAGS = ["relations", "modifiers", "empty"] as const;
type HasFlag = (typeof HAS_FLAGS)[number];
const HAS_SEPARATOR = ",";

/**
 * The URL's `instance` back to the instance it names, the module's one
 * convention: absent is the default instance, `all` every instance, any other
 * value the instance of that name.
 */
export function decodeInstanceParam(
  param: string | undefined,
): InstanceId | undefined {
  if (!param) return undefined;
  if (param === ALL_INSTANCES_PARAM) return CROSS_INSTANCE;
  return param;
}

/** The flags of a `has` value, known ones only, each once. */
function parseHasFlags(param: string | undefined): HasFlag[] {
  if (!param) return [];
  const asked = new Set(param.split(HAS_SEPARATOR).map((flag) => flag.trim()));
  return HAS_FLAGS.filter((flag) => asked.has(flag));
}

/** The filter bar's state as the source route reads it. */
export interface SchemaFilters {
  scope?: string;
  instance: InstanceId | undefined;
  q?: string;
  has: HasFlag[];
}

/**
 * A hidden filter arrives as `<mode>:<value>`; the bar only ever sends `is`.
 */
function filterValue(raw: string | undefined): string {
  return parseFilter(raw)?.value.trim() ?? "";
}

/** The filter bar's state from the `filter_<key>` values of a list query. */
export function readSchemaFilters(
  raw: Partial<Record<SchemaFilterKey, string | undefined>>,
): SchemaFilters {
  return {
    scope: filterValue(raw.scope) || undefined,
    instance: decodeInstanceParam(filterValue(raw.instance)),
    q: filterValue(raw.q) || undefined,
    has: parseHasFlags(filterValue(raw.has)),
  };
}
