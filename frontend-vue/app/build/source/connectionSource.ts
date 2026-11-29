import { computed } from 'vue'
import { useCatalogReferences } from '../composables/useCatalogReferences'
import { useDatabaseConnections } from '../composables/useDatabaseConnections'
import type { SchemaSummary } from '../composables/useDatabaseSchemas'
import type { ExplorerData, SchemaExplorerSource } from './explorerSource'
import { browseRead } from './gridSource'

const SCHEMAS_ENDPOINT = '/api/database/schemas'
interface SchemaList {
	schemas: SchemaSummary[]
}

const NO_SCHEMAS: SchemaList = { schemas: [] }

/**
 * The data of an explorer over a connection of the project: the schemas and
 * the rows are those of the connection the source names, whichever one the
 * user browses elsewhere, and the foreign keys of an external database come
 * from its catalog. A source of another kind names no connection: the
 * explorer is mounted again when its source reads from another scope
 * (`explorerScope`).
 */
export function useConnectionExplorerData(
	source: () => SchemaExplorerSource,
): ExplorerData {
	const connection = computed(() => {
		const current = source()
		return current.kind === 'connection' ? current.connection : ''
	})
	const schemas = useApiData<SchemaList>(SCHEMAS_ENDPOINT, {
		query: () => ({ connection: connection.value }),
		default: () => NO_SCHEMAS,
	})
	const { connections, ready } = useDatabaseConnections()
	const catalog = useCatalogReferences()
	return {
		schemas: computed(() => schemas.data.value?.schemas ?? []),
		loading: schemas.pending,
		read: (tab, state) =>
			browseRead(tab, state, () => ({ connection: connection.value })),
		readRelations: async (schema) => {
			await ready
			return catalog.read(
				connections.value.find((entry) => entry.id === connection.value),
				schema,
			)
		},
	}
}
