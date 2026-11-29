import type { Ref } from 'vue'
import {
	browseListQuery,
	browseSelectionQuery,
	type GridState,
} from '../composables/useDataBrowserGrid'
import type { BrowserTab } from '../composables/useDataBrowserTabs'
import {
	type RelationDeclaration,
	type SchemaSummary,
	useDatabaseSchemas,
} from '../composables/useDatabaseSchemas'
import { useGridAccess } from '../composables/useGridAccess'
import type { ColumnsResponse, ListResponse } from '../data/gridData'
import {
	type SaveNotice,
	type StagedSaveOptions,
	useStagedSave,
} from '../data/useStagedSave'

const BROWSE_ENDPOINT = '/api/database/browse'

/** What a grid may do with the table of its tab. */
export interface GridAccess {
	crossInstance: Readonly<Ref<boolean>>
	readOnly: Readonly<Ref<boolean>>
	showReferences: Readonly<Ref<boolean>>
	canOpenQuery: Readonly<Ref<boolean>>
	canSearchAllInstances: Readonly<Ref<boolean>>
}

/** What a grid reads of its table: the columns, and the page its state asks for. */
export interface GridRead {
	columns: Readonly<Ref<ColumnsResponse | null>>
	list: Readonly<Ref<ListResponse | null>>
	loading: Readonly<Ref<boolean>>
	error: Readonly<Ref<unknown>>
	refresh: () => void
	/** Shows a page the grid changed in place of the one read. */
	replaceList: (page: ListResponse) => void
}

/** What a grid's save bar and row drawer ask of the writes of its edits. */
export interface GridSave {
	saving: Readonly<Ref<boolean>>
	notice: Readonly<Ref<SaveNotice | null>>
	review: () => Promise<void>
	undo: () => Promise<void>
}

/**
 * Where a data grid reads its rows and what it may do with them. The live
 * source is the data browser's: the project's or the selected connection's
 * rows, editable where the connection allows. Another source answers for one
 * table of its own and takes no edit.
 */
export interface GridSource {
	/** The schemas, whose named instances a cross-instance grid offers. */
	schemas: Readonly<Ref<SchemaSummary[]>>
	access: (tab: () => BrowserTab) => GridAccess
	read: (tab: () => BrowserTab, state: GridState) => GridRead
	/** Writes the staged edits of the tab, called once in the grid's setup. */
	save: (options: StagedSaveOptions) => GridSave
	/** Follows a relation cell to the row it points at: absent, a relation cell is no link. */
	followRelation?: (relation: RelationDeclaration) => void
}

/**
 * Reads the columns and one page of rows of a tab's table from the browse
 * API. `scope` adds query parameters to both reads, such as the connection.
 */
export function browseRead(
	tab: () => BrowserTab,
	state: GridState,
	scope: () => Record<string, string> = () => ({}),
): GridRead {
	const selection = computed(() => ({
		...browseSelectionQuery(tab()),
		...scope(),
	}))
	const columns = useApiData<ColumnsResponse>(`${BROWSE_ENDPOINT}/columns`, {
		query: selection,
	})
	const list = useApiData<ListResponse>(`${BROWSE_ENDPOINT}/list`, {
		query: () => ({ ...selection.value, ...browseListQuery(state) }),
	})
	return {
		columns: columns.data,
		list: list.data,
		loading: list.pending,
		error: list.error,
		refresh() {
			void columns.refresh()
			void list.refresh()
		},
		replaceList(page) {
			list.data.value = page
		},
	}
}

/** The data browser's source: the selected connection's rows, edited as its access allows. */
export function useLiveGridSource(): GridSource {
	const { schemas } = useDatabaseSchemas()
	return {
		schemas,
		access: useGridAccess,
		read: (tab, state) => browseRead(tab, state),
		save: useStagedSave,
	}
}
