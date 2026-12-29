interface RelationDeclaration {
	fromField: string
	toSchema: string
	toTable: string
	toField: string
	many: boolean
}

type FieldDescriptor =
	| { kind: 'string' }
	| { kind: 'number' }
	| { kind: 'boolean' }
	| { kind: 'date' }
	| { kind: 'unknown' }
	| { kind: 'any' }
	| { kind: 'null' }
	| { kind: 'undefined' }
	| { kind: 'literal'; value: string | number | boolean }
	| { kind: 'union'; members: FieldDescriptor[] }
	| { kind: 'intersection'; members: FieldDescriptor[] }
	| { kind: 'array'; element?: FieldDescriptor }
	| { kind: 'tuple'; elements: FieldDescriptor[] }
	| {
			kind: 'object'
			fields: Record<string, FieldDescriptor>
			partial?: boolean
	  }
	| { kind: 'record'; key?: FieldDescriptor; value: FieldDescriptor }
	| { kind: 'keyof'; keys: string[] }
	| { kind: 'refinement'; base: FieldDescriptor; name: string }
	| { kind: 'recursive'; name: string }

interface TableSummary {
	name: string
	fields: Record<string, FieldDescriptor>
	indexes: Record<string, { fields?: string[]; multi?: boolean }>
	relations: RelationDeclaration[]
	modifiers?: Record<string, string[]>
}

/** A relation seen from the table it points to. */
interface InboundRelation extends RelationDeclaration {
	fromSchema: string
	fromTable: string
}

interface SchemaStats {
	tableCount: number
	elementCount: number
	instanceCount: number
}

interface SchemaSummary {
	id: string
	options: Record<string, never>
	tables: TableSummary[]
	stats: SchemaStats
	instances: string[]
}

interface SchemaList {
	schemas: SchemaSummary[]
}

const SCHEMAS_ENDPOINT = '/api/database/schemas'

/** A table of the given schemas, by schema id and table name. */
export function findTableIn(
	schemas: SchemaSummary[],
	schemaId: string,
	tableName: string,
): TableSummary | undefined {
	return schemas
		.find((schema) => schema.id === schemaId)
		?.tables.find((table) => table.name === tableName)
}

/** A table's outgoing relations keyed by their starting column. */
export function relationsByField(
	table: TableSummary | undefined,
): Map<string, RelationDeclaration> {
	return new Map(
		(table?.relations ?? []).map((relation) => [relation.fromField, relation]),
	)
}

/** Relations of every table that point at `schemaId.tableName`. */
export function inboundRelationsIn(
	schemas: SchemaSummary[],
	schemaId: string,
	tableName: string,
): InboundRelation[] {
	return schemas.flatMap((schema) =>
		schema.tables.flatMap((table) =>
			table.relations
				.filter(
					(relation) =>
						relation.toSchema === schemaId && relation.toTable === tableName,
				)
				.map((relation) => ({
					...relation,
					fromSchema: schema.id,
					fromTable: table.name,
				})),
		),
	)
}

export function useDatabaseSchemas() {
	const read = useApiData<SchemaList>(SCHEMAS_ENDPOINT)
	const { data, pending, error, status } = read

	const schemas = computed(() => data.value?.schemas ?? [])

	return {
		schemas,
		findTable: (schemaId: string, tableName: string) =>
			findTableIn(schemas.value, schemaId, tableName),
		isLoading: pending,
		/** The schemas arrived, or failed to: the list is what there is. */
		isSettled: computed(
			() => status.value === 'success' || status.value === 'error',
		),
		error,
		refresh: () => read.refresh(),
		/**
		 * Settles once the first read is in, at once when the schemas were read
		 * before. Awaited in a setup, a client navigation waits for the
		 * schemas instead of showing the page without what they decide. The read
		 * takes no default: with one, a page that joins a read another component
		 * started would not wait for it.
		 */
		ready: read.then(() => undefined),
	}
}

export type {
	FieldDescriptor,
	InboundRelation,
	RelationDeclaration,
	SchemaSummary,
	TableSummary,
}
