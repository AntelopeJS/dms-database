import { Controller, Get, Parameter } from "@antelopejs/interface-api";
import { AuthOwnerOnly, AuthRawUser } from "@antelopejs/interface-dms/auth";
import type { User } from "@antelopejs/interface-dms/auth/db";
import { formatModifier, localeOf, type ServerLocale } from "../i18n/messages";
import { assertDefaultInstance } from "../service/browse";
import { resolveSelectedDatabase } from "../service/connectionState";
import { REFUSALS, refuse } from "../service/refusals";
import { type Database, OWN_CONNECTION } from "../service/database";
import {
  getTableElementCount,
  getTableTotalCount,
  listSchemaInstances,
  listSchemaDeclarations,
  listSchemaSummaries,
} from "../service/introspect";
import {
  type InstanceChoice,
  readSchemaFilters,
  type SchemaFilters,
} from "../service/schemaFilters";
import type { TableDeclaration, TableSummary } from "../service/types";
import { isNonEmptyString, isString } from "../utils/guards";
import { clamp, parseInteger } from "../utils/query";

/** One table of the Schemas page, as its source table view lists it. */
export interface TableSourceRow {
  /** `schema::name`: table names alone collide across schemas. */
  id: string;
  schema: string;
  name: string;
  /** Rows in the instance the filter bar picked; the default one when unset. */
  elementCount: number;
  columnCount: number;
  indexCount: number;
  /** The tables this one points to, `schema.table` outside its schema. */
  relations: string[];
  modifiers: string[];
  /**
   * The table lives in an external database, which the query console cannot
   * open: its row hides the action leading there.
   */
  external: boolean;
}

interface TableSourceResult {
  results: TableSourceRow[];
  total: number;
  /** Registered tables before any filter, for the bar's "X of Y". */
  all: number;
}

interface InstancesResult {
  /** Named instances matching the search, sorted, at most `limit`. */
  instances: string[];
  /** Named instances matching the search. */
  total: number;
}

const INSTANCE_LIMIT_DEFAULT = 100;
const INSTANCE_LIMIT_MAX = 500;
const instanceCollator = new Intl.Collator(undefined, { numeric: true });

function relationTargets(schemaId: string, table: TableSummary): string[] {
  const targets = table.relations.map((relation) =>
    relation.toSchema === schemaId
      ? relation.toTable
      : `${relation.toSchema}.${relation.toTable}`,
  );
  return [...new Set(targets)];
}

function modifierNames(table: TableSummary, locale: ServerLocale): string[] {
  const ids = new Set(Object.values(table.modifiers).flat());
  return [...ids].map((id) => formatModifier(locale, id));
}

/**
 * A search names a table or one of its columns (D-06): "where is the
 * invoice number" finds the table holding it.
 */
function matchesSearch(table: TableSummary, needle: string): boolean {
  if (table.name.toLowerCase().includes(needle)) return true;
  return Object.keys(table.fields).some((field) =>
    field.toLowerCase().includes(needle),
  );
}

interface ListedTable {
  schemaId: string;
  table: TableSummary;
}

function needleOf(text: string | undefined): string | undefined {
  const needle = text?.trim().toLowerCase();
  return needle || undefined;
}

/**
 * What the bar filters on before any table is sampled or counted: a count per
 * table may run across every instance.
 */
function matchesStructure(
  table: TableDeclaration,
  schemaId: string,
  filters: SchemaFilters,
): boolean {
  if (filters.scope && schemaId !== filters.scope) return false;
  if (filters.has.includes("relations") && table.relations.length === 0)
    return false;
  if (
    filters.has.includes("modifiers") &&
    Object.values(table.modifiers).every((ids) => ids.length === 0)
  )
    return false;
  return true;
}

function countRows(
  db: Database,
  { schemaId, table }: ListedTable,
  instance: InstanceChoice,
): Promise<number> {
  if (instance.kind === "all")
    return getTableTotalCount(db, schemaId, table.name);
  if (instance.kind === "default")
    return getTableElementCount(db, schemaId, table.name);
  return getTableElementCount(db, schemaId, table.name, instance.id);
}

function sourceRowId(schemaId: string, tableName: string): string {
  return `${schemaId}::${tableName}`;
}

function toSourceRow(
  db: Database,
  { schemaId, table }: ListedTable,
  elementCount: number,
  locale: ServerLocale,
): TableSourceRow {
  return {
    id: sourceRowId(schemaId, table.name),
    schema: schemaId,
    name: table.name,
    elementCount,
    columnCount: Object.keys(table.fields).length,
    indexCount: Object.keys(table.indexes ?? {}).length,
    relations: relationTargets(schemaId, table),
    modifiers: modifierNames(table, locale),
    external: db.connection !== OWN_CONNECTION,
  };
}

interface TableSourceListing {
  rows: TableSourceRow[];
  /** Registered tables before any filter. */
  all: number;
}

/**
 * The tables the Schemas page lists for its filter bar's state: schema and
 * structure first, then the search in the names of the tables left and of their
 * sampled columns, then the rows counted in the picked instance, then the empty
 * ones when asked.
 */
async function listTableSourceRows(
  db: Database,
  locale: ServerLocale,
  filters: SchemaFilters,
): Promise<TableSourceListing> {
  if (filters.instance.kind === "named")
    assertDefaultInstance(db, filters.instance.id);
  const needle = needleOf(filters.q);
  const summaries = await listSchemaSummaries(db, (table, schemaId) =>
    matchesStructure(table, schemaId, filters),
  );
  const tables: ListedTable[] = summaries.flatMap((summary) =>
    summary.tables
      .filter((table) => !needle || matchesSearch(table, needle))
      .map((table) => ({ schemaId: summary.id, table })),
  );
  const counts = await Promise.all(
    tables.map((listed) => countRows(db, listed, filters.instance)),
  );
  const rows = tables.map((listed, index) =>
    toSourceRow(db, listed, counts[index] ?? 0, locale),
  );
  return {
    rows: filters.has.includes("empty")
      ? rows.filter((row) => row.elementCount === 0)
      : rows,
    all: listSchemaDeclarations(db).flatMap((schema) => schema.tables).length,
  };
}

/** A schema's named instances containing the search, sorted, at most `limit`. */
function matchNamedInstances(
  instances: readonly string[],
  search: string | undefined,
  limit: number,
): InstancesResult {
  const needle = needleOf(search);
  const matches = instances
    .filter((id) => !needle || id.toLowerCase().includes(needle))
    .sort((left, right) => instanceCollator.compare(left, right));
  return { instances: matches.slice(0, limit), total: matches.length };
}

@AuthOwnerOnly()
export class DatabaseTablesController extends Controller(
  "/api/database/tables",
) {
  /**
   * Every registered table, for the Schemas page's source table view. The
   * page's filter bar narrows it (schema, instance, table or column name,
   * structure), through the hidden filters the view sends; the browser sorts
   * and pages the rows.
   */
  @Get("/source")
  async source(
    @AuthRawUser() user: User,
    @Parameter("filter_scope", "query") scope: unknown,
    @Parameter("filter_instance", "query") instance: unknown,
    @Parameter("filter_q", "query") q: unknown,
    @Parameter("filter_has", "query") has: unknown,
  ): Promise<TableSourceResult> {
    const { rows, all } = await listTableSourceRows(
      await resolveSelectedDatabase(user._id),
      localeOf(user),
      readSchemaFilters({
        scope: isString(scope) ? scope : undefined,
        instance: isString(instance) ? instance : undefined,
        q: isString(q) ? q : undefined,
        has: isString(has) ? has : undefined,
      }),
    );
    return { results: rows, total: rows.length, all };
  }

  /**
   * One table of the source, by its `schema::name` id: the row a deep link
   * or the inspector names when the filter bar leaves it out. Its rows are
   * counted in the default instance, as the bare page counts them.
   */
  @Get("/source/row")
  async sourceRow(
    @AuthRawUser() user: User,
    @Parameter("id", "query") idRaw: unknown,
  ): Promise<TableSourceRow> {
    refuse(isNonEmptyString(idRaw), REFUSALS.missingParameter, { name: "id" });
    const id = idRaw;
    const db = await resolveSelectedDatabase(user._id);
    const summaries = await listSchemaSummaries(
      db,
      (table, schemaId) => sourceRowId(schemaId, table.name) === id,
    );
    const [listed] = summaries.flatMap((summary) =>
      summary.tables.map((table) => ({ schemaId: summary.id, table })),
    );
    refuse(listed, REFUSALS.unknownTable, { table: id });
    const count = await getTableElementCount(
      db,
      listed.schemaId,
      listed.table.name,
    );
    return toSourceRow(db, listed, count, localeOf(user));
  }

  /**
   * A schema's named instances for the filter bar's instance picker: a
   * schema may hold one per tenant, so it searches them here and lists at
   * most `limit`, with how many matched. An external database's tables have
   * no instances, so its schemas list none.
   */
  @Get("/instances")
  async instances(
    @AuthRawUser() user: User,
    @Parameter("schema", "query") schemaRaw: unknown,
    @Parameter("search", "query") search: unknown,
    @Parameter("limit", "query") limitRaw: unknown,
  ): Promise<InstancesResult> {
    refuse(isNonEmptyString(schemaRaw), REFUSALS.missingParameter, {
      name: "schema",
    });
    const schema = schemaRaw;
    const db = await resolveSelectedDatabase(user._id);
    const registered = db.schemas().get(schema);
    refuse(registered, REFUSALS.unknownSchema, { schema });
    const named = await listSchemaInstances(db, registered);
    const limit = clamp(
      parseInteger(
        isString(limitRaw) ? limitRaw : undefined,
        INSTANCE_LIMIT_DEFAULT,
      ),
      1,
      INSTANCE_LIMIT_MAX,
    );
    return matchNamedInstances(
      named,
      isNonEmptyString(search) ? search : undefined,
      limit,
    );
  }
}
