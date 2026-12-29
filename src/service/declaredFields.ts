import type { Class } from "@antelopejs/interface-core/decorators";
import type { Schema } from "@antelopejs/interface-database";
import {
  DatumStaticMetadata,
  getMetadata,
  ModifiersStaticMetadata,
  RelationStaticMetadata,
  type Table,
} from "@antelopejs/interface-database-decorators";
import { isObject } from "../utils/guards";
import { ownValue } from "../utils/records";
import type { Database } from "./database";
import { type FieldDescriptor, toFieldDescriptor } from "./fieldDescriptor";

const DESIGN_TYPE_DESCRIPTORS = new Map<unknown, () => FieldDescriptor>([
  [String, () => ({ kind: "string" })],
  [Number, () => ({ kind: "number" })],
  [Boolean, () => ({ kind: "boolean" })],
  [Date, () => ({ kind: "date" })],
  [Array, () => ({ kind: "array" })],
]);

interface DeclaredFields {
  ordered: string[];
  types: Record<string, FieldDescriptor>;
}

/**
 * The decorated names of a table class, in discovery order: the instance's own
 * class fields (skipped when the constructor throws), the primary key first,
 * the indexed fields (insertion order preserves the `@Index` source order),
 * the relation fields, then the modifier fields.
 */
function collectDecoratedFields(TableClass: Class<Table>): DeclaredFields {
  let own: string[] = [];
  try {
    own = Object.keys(new TableClass());
  } catch {}

  const datumMeta = getMetadata(TableClass, DatumStaticMetadata, true);
  const relationMeta = getMetadata(TableClass, RelationStaticMetadata, true);
  const modifierMeta = getMetadata(TableClass, ModifiersStaticMetadata, true);
  const primary = datumMeta.primary;

  const ordered = [
    ...new Set([
      ...(own.includes(primary) ? [] : [primary]),
      ...own,
      ...Object.values(datumMeta.indexes).flat(),
      ...Object.keys(relationMeta.relations),
      ...Object.keys(modifierMeta.fields ?? {}),
    ]),
  ];

  const types: Record<string, FieldDescriptor> = {};
  for (const name of ordered) {
    const descriptor = designTypeOf(TableClass, name);
    if (descriptor) types[name] = descriptor;
  }

  return { ordered, types };
}

/**
 * The design type TypeScript emitted for a decorated field, when it maps to a
 * descriptor: any decorator emits it, including those that leave no other
 * metadata (`@CreationTime`, `@UpdateTime`).
 */
function designTypeOf(
  TableClass: Class<Table>,
  name: string,
): FieldDescriptor | undefined {
  const prototype: unknown = TableClass.prototype;
  if (!isObject(prototype)) return undefined;
  return DESIGN_TYPE_DESCRIPTORS.get(
    Reflect.getMetadata("design:type", prototype, name),
  )?.();
}

export type SchemaTableDefinition = Schema["definition"][string];

export function decoratedFieldsOf(TableClass?: Class<Table>): DeclaredFields {
  return TableClass
    ? collectDecoratedFields(TableClass)
    : { ordered: [], types: {} };
}

/** Each field's definition type, else its decorated design type. */
export function declaredFieldTypes(
  def: SchemaTableDefinition,
  declared: DeclaredFields,
): Map<string, FieldDescriptor> {
  const types = new Map<string, FieldDescriptor>();
  for (const [name, value] of Object.entries(def.fields ?? {})) {
    types.set(name, toFieldDescriptor(value));
  }
  for (const [name, descriptor] of Object.entries(declared.types)) {
    if (!types.has(name)) types.set(name, descriptor);
  }
  return types;
}

interface TableDeclaredFields {
  declared: string[];
  types: Map<string, FieldDescriptor>;
}

/**
 * Declared field names of a registered table (in the order the Schemas
 * inspector lists them) and the declared type of each column as the table
 * stores it, from its definition else its decorated design type. A field
 * behind a two-way modifier (one that can `unlock`) stores its locked value
 * and is left out of `types`.
 */
export function getDeclaredFields(
  db: Database,
  schemaId: string,
  tableName: string,
  sampledColumns: readonly string[],
): TableDeclaredFields {
  const def = ownValue(db.schemas().get(schemaId)?.definition, tableName);
  const TableClass = ownValue(db.tableClasses(schemaId), tableName);
  const decorated = decoratedFieldsOf(TableClass);
  const declared = [
    ...new Set([...decorated.ordered, ...Object.keys(def?.fields ?? {})]),
  ];
  if (!def) return { declared, types: new Map() };
  const types = declaredFieldTypes(def, decorated);
  if (!TableClass) return { declared, types };
  for (const column of [...sampledColumns, ...declared]) {
    const descriptor = types.has(column)
      ? undefined
      : designTypeOf(TableClass, column);
    if (descriptor) types.set(column, descriptor);
  }
  const modified = getMetadata(TableClass, ModifiersStaticMetadata, true);
  for (const [name, mods] of Object.entries(modified.fields ?? {})) {
    if (mods.some(({ modifier }) => "unlock" in modifier)) types.delete(name);
  }
  return { declared, types };
}
