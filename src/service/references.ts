import type { InstanceId } from "@antelopejs/interface-database";
import type { Database } from "./database";
import { listSchemaDeclarations } from "./introspect";
import type { RelationDeclaration } from "./types";

/** Rows of one table pointing at a row through one relation column. */
export interface RowReference {
  schema: string;
  table: string;
  field: string;
  /** The column of the row the relation points at. */
  toField: string;
  many: boolean;
  count: number;
}

interface InboundRelation extends RelationDeclaration {
  fromSchema: string;
  fromTable: string;
}

interface CountInput {
  db: Database;
  relation: InboundRelation;
  value: unknown;
  instance: InstanceId | undefined;
}

function listInboundRelations(
  db: Database,
  schema: string,
  table: string,
): InboundRelation[] {
  return listSchemaDeclarations(db).flatMap(({ id, tables }) =>
    tables.flatMap((candidate) =>
      candidate.relations
        .filter(
          (relation) =>
            relation.toSchema === schema && relation.toTable === table,
        )
        .map((relation) => ({
          ...relation,
          fromSchema: id,
          fromTable: candidate.name,
        })),
    ),
  );
}

/**
 * The rows whose relation column holds a value. A row with no value points at
 * nothing, so an empty one counts no row. A row whose `many` column holds no
 * list points at nothing either: a store refuses to search it, and fails the
 * whole count. No stage reads a value's type, so the least element tells a list
 * from any other value, whose least element is the value itself. A table of
 * another schema has no instance of this one: it is read in its default
 * instance.
 */
async function countReferences({
  db,
  relation,
  value,
  instance,
}: CountInput): Promise<number> {
  const source = db.schemas().get(relation.fromSchema);
  if (!source || value === null || value === undefined) return 0;
  const scope =
    relation.fromSchema === relation.toSchema ? instance : undefined;
  const rows = source.instance(scope).table(relation.fromTable);
  return rows
    .filter((row) => {
      const field = row.key(relation.fromField);
      if (!relation.many) return field.eq(value);
      const list = field.default([]);
      const least = list.cast<string[]>().min().cast<unknown>();
      return least.ne(list).and(list.includes(value));
    })
    .count()
    .run();
}

/**
 * How many rows of every table declaring a relation to `schema.table` point
 * at the given row, one entry per relation column.
 */
export async function listRowReferences(
  db: Database,
  schema: string,
  table: string,
  row: ReadonlyMap<string, unknown>,
  instance: InstanceId | undefined,
): Promise<RowReference[]> {
  const relations = listInboundRelations(db, schema, table);
  return Promise.all(
    relations.map(async (relation) => ({
      schema: relation.fromSchema,
      table: relation.fromTable,
      field: relation.fromField,
      toField: relation.toField,
      many: relation.many,
      count: await countReferences({
        db,
        relation,
        value: row.get(relation.toField),
        instance,
      }),
    })),
  );
}
