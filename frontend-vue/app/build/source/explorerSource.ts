import { computed, type Ref } from 'vue'
import type { SchemaSummary } from '../composables/useDatabaseSchemas'
import type { DiagramSource } from './diagramSource'
import type { GridAccess, GridSave, GridSource } from './gridSource'
import type { StaticRows } from './staticRows'

/** An explorer over one schema and the rows of its tables, held by the caller. */
export interface StaticExplorerSource {
	kind: 'static'
	schema: SchemaSummary
	rows: StaticRows
}

/** An explorer over a connection of the project: `own`, or a key of `config.externalConnections`. */
export interface ConnectionExplorerSource {
	kind: 'connection'
	connection: string
}

/** What a schema explorer shows: given, or read from a connection. */
export type SchemaExplorerSource =
	StaticExplorerSource | ConnectionExplorerSource

/** What a source reads from: the explorer starts over, with nothing shown, when its source reads from another. */
export function explorerScope(source: SchemaExplorerSource): string {
	return source.kind === 'static' ? 'static' : `connection:${source.connection}`
}

/** What a schema explorer shows of its source. */
export type ExplorerView = 'diagram' | 'data'

/** The schemas of an explorer's source, and how it reads a table's rows and relations. */
export interface ExplorerData {
	schemas: Readonly<Ref<SchemaSummary[]>>
	loading: Readonly<Ref<boolean>>
	read: GridSource['read']
	readRelations: DiagramSource['readRelations']
}

/** What a read-only source needs of the explorer it answers for. */
export interface ExplorerHost {
	schemas: Readonly<Ref<SchemaSummary[]>>
	loading: Readonly<Ref<boolean>>
	/** The schema shown, null while there is none. */
	schemaId: Readonly<Ref<string | null>>
	/** The table the explorer was asked to show, null for none. */
	table: Readonly<Ref<string | null>>
	/** Shows a table of a schema: the user's choice, which the explorer reports. */
	open: (schema: string, table?: string) => void
}

/** The diagram of an explorer: its schemas, drawn with an automatic layout and kept nowhere. */
export function readOnlyDiagramSource(
	host: ExplorerHost,
	readRelations: DiagramSource['readRelations'],
): DiagramSource {
	return {
		schemas: host.schemas,
		loading: host.loading,
		schemaId: host.schemaId,
		schemaPicker: false,
		openSchema: (id, table) => host.open(id, table),
		startTable: (schema) => {
			const table = host.table.value
			return table !== null &&
				schema.tables.some((entry) => entry.name === table)
				? table
				: null
		},
		table: host.table,
		selectTable: (table) => {
			const schema = host.schemaId.value
			if (schema !== null) host.open(schema, table)
		},
		readRelations,
		store: null,
	}
}

function readOnlyAccess(): GridAccess {
	return {
		crossInstance: computed(() => false),
		readOnly: computed(() => true),
		showReferences: computed(() => false),
		canOpenQuery: computed(() => false),
		canSearchAllInstances: computed(() => false),
	}
}

function noSave(): GridSave {
	return {
		saving: computed(() => false),
		notice: computed(() => null),
		review: () => Promise.resolve(),
		undo: () => Promise.resolve(),
	}
}

/** The data grid of an explorer: read-only, its relation cells opening the table they point at. */
export function readOnlyGridSource(
	host: ExplorerHost,
	read: GridSource['read'],
): GridSource {
	return {
		schemas: host.schemas,
		access: readOnlyAccess,
		read,
		save: noSave,
		followRelation: (relation) =>
			host.open(relation.toSchema, relation.toTable),
	}
}
