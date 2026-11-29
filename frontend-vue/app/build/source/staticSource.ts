import { computed } from 'vue'
import type { SchemaSummary } from '../composables/useDatabaseSchemas'
import type {
	ExplorerData,
	SchemaExplorerSource,
	StaticExplorerSource,
} from './explorerSource'
import type { GridRead, GridSource } from './gridSource'
import { columnsOfRows, pageOfRows, parseRows } from './staticRows'

const NO_SCHEMA: SchemaSummary = {
	id: '',
	options: {},
	tables: [],
	stats: { tableCount: 0, elementCount: 0, instanceCount: 0 },
	instances: [],
}

const NO_SOURCE: StaticExplorerSource = {
	kind: 'static',
	schema: NO_SCHEMA,
	rows: {},
}

function nothing() {}

/**
 * Reads a tab's table from the rows a static source holds: the columns the
 * rows show, and the page the grid state asks for, cut client-side. Makes no
 * request.
 */
export function staticRead(
	source: () => StaticExplorerSource,
	tab: Parameters<GridSource['read']>[0],
	state: Parameters<GridSource['read']>[1],
): GridRead {
	const table = computed(() =>
		source().schema.tables.find((entry) => entry.name === tab().table),
	)
	const rows = computed(() => parseRows(source().rows, tab().table))
	const columns = computed(() => columnsOfRows(rows.value, table.value))
	return {
		columns,
		list: computed(() => pageOfRows(rows.value, columns.value, state)),
		loading: computed(() => false),
		error: computed(() => null),
		refresh: nothing,
		replaceList: nothing,
	}
}

/**
 * The data of an explorer over a schema and rows given by the caller. A
 * source of another kind reads as an empty schema: the explorer is mounted
 * again when its source reads from another scope (`explorerScope`).
 */
export function staticExplorerData(
	source: () => SchemaExplorerSource,
): ExplorerData {
	const own = () => {
		const current = source()
		return current.kind === 'static' ? current : NO_SOURCE
	}
	return {
		schemas: computed(() => [own().schema]),
		loading: computed(() => false),
		read: (tab, state) => staticRead(own, tab, state),
		readRelations: () => Promise.resolve(null),
	}
}
