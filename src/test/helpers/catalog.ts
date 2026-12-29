import type {
  ColumnDescription,
  RelationDescription,
} from "@antelopejs/interface-database-catalog";

/** Builds a catalog relation description with sensible defaults for tests. */
export function relation(
  schema: string,
  name: string,
  columns: ColumnDescription[] = [],
  extra: Partial<RelationDescription> = {},
): RelationDescription {
  return {
    schema,
    name,
    kind: "table",
    estimatedRows: null,
    estimate: null,
    key: { columns: ["id"], source: "primary" },
    writes: { insert: true, update: true, delete: true },
    comment: null,
    columns,
    indexes: [],
    references: [],
    referencedBy: [],
    ...extra,
  };
}
