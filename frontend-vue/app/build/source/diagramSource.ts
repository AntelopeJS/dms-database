import type { Ref } from 'vue'
import {
	type RelationsByTable,
	useCatalogReferences,
} from '../composables/useCatalogReferences'
import { useDatabaseConnections } from '../composables/useDatabaseConnections'
import {
	type SchemaSummary,
	useDatabaseSchemas,
} from '../composables/useDatabaseSchemas'
import {
	type StoredDiagram,
	useDiagramPersistence,
} from '../composables/useDiagramPersistence'
import type { DiagramStore } from '../diagram/sync'
import { isText } from '../utils/values'

/** Where the layout and the notes of a schema's diagram are read and written. */
export interface DiagramStorage extends DiagramStore {
	readDiagram: (schema: string) => Promise<StoredDiagram>
}

/**
 * Where a schema diagram reads its schemas and keeps what the user changes.
 * The live source is the diagram page's: the selected connection's schemas,
 * the schema and table the URL names, the stored layout and notes. Another
 * source answers for schemas of its own and is read-only.
 */
export interface DiagramSource {
	schemas: Readonly<Ref<SchemaSummary[]>>
	loading: Readonly<Ref<boolean>>
	/** The id of the schema drawn, null while there is none. */
	schemaId: Readonly<Ref<string | null>>
	/** Whether the board offers its own choice of schema. */
	schemaPicker: boolean
	/** Shows a schema, with a table of it to centre on when one is named. */
	openSchema: (id: string, table?: string) => void
	/**
	 * The table of a drawn schema to centre on first, null for none. Asked
	 * once, when the schema's first frame is laid out.
	 */
	startTable: (schema: SchemaSummary) => string | null
	/** A table asked for from outside while the board is shown, null for none. */
	table?: Readonly<Ref<string | null>>
	/** Reports the table the user selected on the board. */
	selectTable?: (table: string) => void
	/**
	 * The relations a catalog reports for a schema by table: null where the
	 * schema declares its own, undefined when the catalog did not answer.
	 */
	readRelations: (
		schema: string,
	) => Promise<RelationsByTable | null | undefined>
	/** Where changes are kept; null makes the board read-only. */
	store: DiagramStorage | null
}

/** The diagram page's source: what the board read and wrote before it had one. */
export function useLiveDiagramSource(): DiagramSource {
	const { t } = useI18n()
	const route = useDmsRoute()
	const router = useDmsRouter()
	const toast = useToast()
	const { schemas, isLoading } = useDatabaseSchemas()
	const { selected } = useDatabaseConnections()
	const persistence = useDiagramPersistence(() => selected.value?.id)
	const catalog = useCatalogReferences()

	function warn(title: string) {
		toast.add({ title, color: 'warning', icon: 'i-ph-warning' })
	}

	const schemaId = computed<string | null>(() => {
		const asked = route.query.schema
		if (isText(asked) && schemas.value.some((s) => s.id === asked)) return asked
		return schemas.value[0]?.id ?? null
	})

	onMounted(() => {
		watch(
			[() => route.query.schema, schemas, isLoading],
			() => {
				const asked = route.query.schema
				if (!isText(asked) || isLoading.value) return
				if (!schemas.value.length || schemas.value.some((s) => s.id === asked))
					return
				warn(t('dms_database.diagram.not_found.schema', { schema: asked }))
				void router.replace({
					query: { ...route.query, schema: undefined, table: undefined },
				})
			},
			{ immediate: true },
		)
	})

	return {
		schemas,
		loading: isLoading,
		schemaId,
		schemaPicker: true,
		openSchema(id, table) {
			void router.push({ query: { ...route.query, schema: id, table } })
		},
		startTable(schema) {
			const table = route.query.table
			const asked = route.query.schema
			if (!isText(table)) return null
			if (isText(asked) && asked !== schema.id) return null
			if (!schema.tables.some((entry) => entry.name === table)) {
				warn(
					t('dms_database.diagram.not_found.table', {
						schema: schema.id,
						table,
					}),
				)
				void router.replace({ query: { ...route.query, table: undefined } })
				return null
			}
			return table
		},
		readRelations: (schema) => catalog.read(selected.value, schema),
		store: persistence,
	}
}
