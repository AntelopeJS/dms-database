<script setup lang="ts">
import {
	CROSS_INSTANCE_VALUE,
	DEFAULT_INSTANCE_VALUE,
	useDataBrowserTabs,
} from '../build/composables/useDataBrowserTabs'
import { useGridAccess } from '../build/composables/useGridAccess'
import { useDatabaseSchemas } from '../build/composables/useDatabaseSchemas'
import {
	browseListQuery,
	browseSelectionQuery,
	useDataBrowserGrid,
} from '../build/composables/useDataBrowserGrid'
import type { TableColumn } from '@nuxt/ui'
import { onKeyStroke, useEventListener } from '@vueuse/core'
import { cellText, isStructured, parseDraft } from '../build/data/cellValues'
import {
	type CellRow as GridRow,
	type CellValue,
	ownValue,
} from '../build/utils/values'
import { useStagedEdits } from '../build/data/stagedEdits'
import { mayMoveRows, withWrittenRow } from '../build/data/stagedWrites'
import { type SavedChanges, useStagedSave } from '../build/data/useStagedSave'
import type { TableSummary } from '../build/composables/useDatabaseSchemas'
import type { BrowserTab } from '../build/composables/useDataBrowserTabs'
import type {
	ColumnFilterState,
	GridColumn,
} from '../build/composables/useDataBrowserGrid'
import { DATABASE_PAGES, tableAccess } from '../build/utils/databaseLinks'
import { type ColumnRole, isPrimaryKey } from '../build/utils/fieldTypes'
import { cellPosition, provideCellStates } from '../build/data/cellStates'
import {
	DEFAULT_PRIMARY_KEY,
	gridDataOf,
	moveFocus,
	type ColumnsResponse,
	type ListResponse,
} from '../build/data/gridData'
import DataGridEmpty from '../build/components/DataGridEmpty.vue'
import DataGridFooter from '../build/components/DataGridFooter.vue'
import DataGridReadOnlyBanner from '../build/components/DataGridReadOnlyBanner.vue'
import DataGridSaveStatus from '../build/components/DataGridSaveStatus.vue'
import DataGridToolbar from '../build/components/DataGridToolbar.vue'
import DataFilterBar from './DataFilterBar.vue'
import DataGridCell from './DataGridCell.vue'
import DataGridHeaderCell from './DataGridHeaderCell.vue'
import JsonCellPanel from './JsonCellPanel.vue'
import RowDrawer from './RowDrawer.vue'

const BROWSE_ENDPOINT = '/api/database/browse'
const SYNTHETIC_FIELDS = new Set(['_instance'])
const DEFAULT_COLUMN_WIDTH = 180
const SEARCH_DEBOUNCE_MS = 300

const props = defineProps<{
	tab: BrowserTab
	/** The table as introspected: its declared columns and relations. */
	table?: TableSummary
}>()

const { t } = useI18n()
const router = useDmsRouter()
const grid = useDataBrowserGrid()
const staged = useStagedEdits()
const { tabs: browserTabs, pinTab, openTab, replaceTab } = useDataBrowserTabs()
const { open: openDrawer } = useDrawer()
const { schemas } = useDatabaseSchemas()

const {
	crossInstance,
	readOnly,
	showReferences,
	canOpenQuery,
	canSearchAllInstances,
} = useGridAccess(() => props.tab)

const state = grid.getState(props.tab.id)

const selection = computed(() => browseSelectionQuery(props.tab))
const columnsRead = useApiData<ColumnsResponse>(`${BROWSE_ENDPOINT}/columns`, {
	query: selection,
})
const listRead = useApiData<ListResponse>(`${BROWSE_ENDPOINT}/list`, {
	query: () => ({ ...selection.value, ...browseListQuery(state) }),
})
const loading = computed(() => listRead.pending.value)
const loadError = computed(() => {
	const error = listRead.error.value
	if (!error) return null
	return error instanceof Error ? error.message : String(error)
})

const data = computed(() => {
	const list = listRead.data.value
	return list ? gridDataOf(list, columnsRead.data.value, props.table) : null
})

watch(data, (next) => {
	if (!next) return
	if (
		editing.value &&
		rowIdOf(next.rows[editing.value.r] ?? {}) !== editing.value.rowId
	) {
		cancelEdit()
	}
	if (next.total > 0 && state.page * state.pageSize >= next.total) {
		state.page = Math.max(0, Math.ceil(next.total / state.pageSize) - 1)
	}
})

function reload() {
	void columnsRead.refresh()
	void listRead.refresh()
}

const columns = computed(() => data.value?.columns ?? [])
const rows = computed(() => data.value?.rows ?? [])
const total = computed(() => data.value?.total ?? 0)
const rowIdKey = computed(() => data.value?.primaryKey ?? DEFAULT_PRIMARY_KEY)
const visibleColumns = computed(() =>
	crossInstance.value ||
	!columns.value.some((column) => column.name === '_instance')
		? columns.value
		: columns.value.filter((column) => column.name !== '_instance'),
)

const relationFields = computed(
	() =>
		new Set(
			(props.table?.relations ?? []).map((relation) => relation.fromField),
		),
)

function roleOf(column: GridColumn): ColumnRole {
	if (
		column.isPrimaryKey ||
		isPrimaryKey(column.name, props.table?.indexes ?? {})
	)
		return 'key'
	return relationFields.value.has(column.name) ? 'relation' : 'plain'
}

function rowIdOf(row: GridRow): string | null {
	const id = ownValue(row, rowIdKey.value)
	return id === null || id === undefined ? null : cellText(id)
}

function isCellEditable(field: string, row: GridRow): boolean {
	if (readOnly.value || rowIdOf(row) === null) return false
	return (
		field !== DEFAULT_PRIMARY_KEY &&
		field !== rowIdKey.value &&
		!SYNTHETIC_FIELDS.has(field)
	)
}

const searchDraft = ref(state.search)
const toolbar = useTemplateRef<{ focusSearch: () => void }>('toolbar')
let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(searchDraft, (value) => {
	clearTimeout(searchTimer)
	searchTimer = setTimeout(() => {
		state.search = value.trim()
		state.page = 0
	}, SEARCH_DEBOUNCE_MS)
})
onBeforeUnmount(() => {
	clearTimeout(searchTimer)
	const value = searchDraft.value.trim()
	if (value !== state.search) {
		state.search = value
		state.page = 0
	}
})

function setFilter(name: string, filter: ColumnFilterState | null) {
	const next = { ...state.filters }
	if (filter) next[name] = filter
	else Reflect.deleteProperty(next, name)
	state.filters = next
	state.page = 0
}

function clearFilters() {
	state.filters = {}
	state.page = 0
}

function clearRefinements() {
	state.filters = {}
	state.search = ''
	searchDraft.value = ''
	state.page = 0
}

function toggleSort(name: string) {
	if (state.sortKey !== name) {
		state.sortKey = name
		state.sortDirection = 'asc'
	} else if (state.sortDirection === 'asc') {
		state.sortDirection = 'desc'
	} else {
		state.sortKey = null
		state.sortDirection = 'asc'
	}
	state.page = 0
}

function widthFor(name: string): number {
	return ownValue(state.columnWidths, name) ?? DEFAULT_COLUMN_WIDTH
}

function resizeColumn(name: string, width: number) {
	state.columnWidths = { ...state.columnWidths, [name]: width }
}

async function openInQueryConsole() {
	const instance =
		props.tab.instance === DEFAULT_INSTANCE_VALUE || crossInstance.value
			? undefined
			: props.tab.instance
	const source = `${tableAccess({ schema: props.tab.schema, table: props.tab.table, instance })}.slice(0, 100)`
	await router.push({ path: DATABASE_PAGES.query, query: { source } })
}

const namedInstances = computed(
	() =>
		schemas.value.find((schema) => schema.id === props.tab.schema)?.instances ??
		[],
)

function switchInstance(instance: string) {
	if (staged.count(props.tab.id) > 0) {
		openTab(props.tab.schema, instance, props.tab.table, false)
		return
	}
	replaceTab(props.tab.id, props.tab.schema, instance, props.tab.table)
}

const scroller = useTemplateRef<HTMLDivElement>('scroller')
const focused = ref<{ r: number; c: number } | null>(null)

function focusCell(r: number, c: number) {
	focused.value = { r, c }
	void nextTick(() => {
		scroller.value
			?.querySelector(`[data-cell="${r}:${c}"]`)
			?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
	})
}

function onKeydown(event: KeyboardEvent) {
	const current = focused.value
	if (editing.value || !current) return
	const onGrid = event.target === event.currentTarget
	if (event.key === 'Enter' && onGrid) {
		event.preventDefault()
		openEditorAt(current.r, current.c)
		return
	}
	if (event.key === ' ' && onGrid) {
		event.preventDefault()
		openRow(current.r)
		return
	}
	if (event.key === 'Escape') {
		focused.value = null
		return
	}
	const next = moveFocus(
		event.key,
		current,
		rows.value.length,
		visibleColumns.value.length,
	)
	if (!next) return
	event.preventDefault()
	scroller.value?.focus({ preventScroll: true })
	focusCell(next.r, next.c)
}

const editing = ref<{
	r: number
	c: number
	rowId: string
	field: string
} | null>(null)
const invalidReason = ref<string | null>(null)

function stagedCell(rowId: string | null, field: string) {
	return rowId === null ? undefined : staged.get(props.tab.id, rowId, field)
}
provideCellStates(focused, editing, invalidReason, stagedCell)

function currentValue(row: GridRow, field: string): CellValue {
	const cell = stagedCell(rowIdOf(row), field)
	return cell ? cell.after : ownValue(row, field)
}

function openEditorAt(r: number, c: number) {
	const column = visibleColumns.value[c]
	const row = rows.value[r]
	if (!column || !row) return
	const value = currentValue(row, column.name)
	const rowId = rowIdOf(row)
	if (isStructured(value)) {
		openJsonEditor(rowId, column.name, value, !isCellEditable(column.name, row))
		return
	}
	if (!isCellEditable(column.name, row) || rowId === null) return
	invalidReason.value = null
	editing.value = { r, c, rowId, field: column.name }
}

function refocusGrid() {
	void nextTick(() => {
		if (document.activeElement === document.body) scroller.value?.focus()
	})
}

function cancelEdit() {
	editing.value = null
	invalidReason.value = null
	refocusGrid()
}

function stage(rowId: string, field: string, value: CellValue) {
	const row = rows.value.find((candidate) => rowIdOf(candidate) === rowId)
	if (!row) return
	staged.stage(props.tab.id, {
		rowId,
		field,
		before: ownValue(row, field),
		after: value,
	})
	if (browserTabs.value.includes(props.tab)) pinTab(props.tab.id)
}

function commitCell(draft: string | boolean, source: 'enter' | 'blur') {
	const cell = editing.value
	if (!cell) return
	const column = visibleColumns.value[cell.c]
	const row = rows.value.find((candidate) => rowIdOf(candidate) === cell.rowId)
	if (!column || !row) return cancelEdit()
	const result = parseDraft(draft, currentValue(row, column.name), column.type)
	if (!result.ok) {
		if (source === 'blur') return cancelEdit()
		invalidReason.value = t(`dms_database.data.grid.invalid_${result.reason}`)
		return
	}
	if (!result.unchanged) stage(cell.rowId, column.name, result.value)
	editing.value = null
	invalidReason.value = null
	refocusGrid()
}

function openJsonEditor(
	rowId: string | null,
	field: string,
	value: CellValue,
	cellReadOnly: boolean,
) {
	const editor = openDrawer<{ value: CellValue } | undefined>({
		direction: 'right',
		component: JsonCellPanel,
		title: t('dms_database.data.json.title', { column: field }),
		componentOptions: { column: field, value, readOnly: cellReadOnly },
	})
	void editor.result
		.then((result) => {
			if (result && !cellReadOnly && rowId !== null)
				stage(rowId, field, result.value)
		})
		.finally(refocusGrid)
}

const pendingCount = computed(() => staged.count(props.tab.id))
const changedFields = computed(() => [
	...new Set(staged.list(props.tab.id).map((change) => change.field)),
])
function showWritten(tab: BrowserTab, row: GridRow) {
	const list = listRead.data.value
	if (tab.id !== props.tab.id || !list) return
	listRead.data.value = {
		...list,
		results: withWrittenRow(list.results ?? [], row, rowIdOf),
	}
	const rowId = rowIdOf(row)
	if (rowId !== null && rowId === shownRowId)
		showRow(rows.value.findIndex((shown) => rowIdOf(shown) === rowId))
}

function afterSave({ fields, gone }: SavedChanges) {
	if (gone > 0 || mayMoveRows(fields, state)) reload()
}

const {
	saving,
	review,
	notice: saveNotice,
	undo,
} = useStagedSave({
	tab: () => props.tab,
	onWritten: showWritten,
	onSaved: afterSave,
})

onKeyStroke('s', async (event) => {
	if (!(event.metaKey || event.ctrlKey) || pendingCount.value === 0) return
	event.preventDefault()
	await review()
})

/** The position over the rows of the page, "Row 3 of 50". */
const ROW_POSITION_KEY = 'dms_database.data.row.position'

function rowNavigation(index: number): RowNavigation {
	return {
		index,
		total: rows.value.length,
		hasPrev: index > 0,
		hasNext: index < rows.value.length - 1,
		prev: () => showRow(index - 1),
		next: () => showRow(index + 1),
	}
}

let drawer: ReturnType<typeof openDrawer> | null = null
/** The row the drawer shows, drawn again once it is written. */
let shownRowId: string | null = null

function rowDrawerOptions(index: number) {
	const row = rows.value[index] ?? {}
	const rowId = rowIdOf(row)
	const heading = rowId ?? t('dms_database.data.row.no_id')
	return {
		componentKey: `${props.tab.id}:${rowId ?? index}`,
		title: heading,
		rowHeader: {
			title: heading,
			positionLabel: `$${ROW_POSITION_KEY}`,
			navigation: rowNavigation(index),
		},
		componentOptions: {
			tab: props.tab,
			row,
			rowId,
			columns: visibleColumns.value,
			table: props.table,
			readOnly: readOnly.value,
			showReferences: showReferences.value,
			onStage: stage,
			onReview: review,
		},
	}
}

function showRow(index: number) {
	const row = rows.value[index]
	if (!row) return
	shownRowId = rowIdOf(row)
	drawer?.patch(rowDrawerOptions(index))
}

function openRow(index: number) {
	const row = rows.value[index]
	if (!row) return
	shownRowId = rowIdOf(row)
	drawer = openDrawer({
		direction: 'right',
		component: RowDrawer,
		...rowDrawerOptions(index),
	})
	void drawer.result.finally(() => {
		drawer = null
		shownRowId = null
	})
}

const ROW_NUMBER_COLUMN = '__row_number'
const GRID_SORTING_OPTIONS = { manualSorting: true }
const GRID_WATCH_OPTIONS = { deep: false }
const GRID_META = { class: { tr: 'group/row' } }
const GRID_UI = {
	root: 'overflow-visible',
	base: 'w-max min-w-full table-fixed border-separate border-spacing-0',
	thead: 'sticky top-0 z-10',
	tbody: 'isolate-auto divide-y-0',
	th: 'border-default text-default h-auto border-r-thin border-b-thin p-0 text-left font-sans text-sm font-medium tracking-normal normal-case first:ps-0 last:pe-0',
	td: 'border-default text-default h-auto border-r-thin border-b-thin p-0 align-middle text-sm whitespace-normal first:ps-0 last:pe-0',
}

const gridSorting = computed(() =>
	state.sortKey
		? [{ id: state.sortKey, desc: state.sortDirection === 'desc' }]
		: [],
)

const gridColumns = computed<TableColumn<GridRow>[]>(() => [
	{
		id: ROW_NUMBER_COLUMN,
		meta: {
			class: {
				th: 'bg-elevated sticky left-0 z-20',
				td: 'bg-elevated text-dimmed text-2xs sticky left-0 z-0 px-1 py-1 text-right font-label tabular-nums',
			},
			style: { th: { width: 'calc(var(--spacing) * 14)' } },
		},
	},
	...visibleColumns.value.map((column): TableColumn<GridRow> => ({
		id: column.name,
		accessorFn: (row) => ownValue(row, column.name),
		enableSorting: state.sortKey === column.name,
		meta: {
			class: { th: 'bg-elevated group select-none' },
			style: { th: { width: `${widthFor(column.name)}px` } },
		},
	})),
])

function gridRowId(row: GridRow, index: number): string {
	return String(rowKey(row, index))
}

function rowKey(row: GridRow, index: number): string | number {
	const id = rowIdOf(row)
	if (id === null) return index
	return crossInstance.value ? `${cellText(row._instance)}::${id}` : id
}

const hasRefinements = computed(
	() =>
		state.search !== '' ||
		Object.values(state.filters).some((filter) => filter.value),
)

useEventListener('keydown', (event: KeyboardEvent) => {
	if (event.key === '/' && (event.metaKey || event.ctrlKey)) {
		event.preventDefault()
		toolbar.value?.focusSearch()
		return
	}
	const target = event.target
	if (
		target instanceof Element &&
		target.closest('input, textarea, select, [contenteditable=true]')
	)
		return
	if (event.metaKey || event.ctrlKey || event.altKey) return
	if (event.key === 'r' && !editing.value) reload()
})
</script>

<template>
	<div class="flex flex-1 flex-col md:min-h-0">
		<DataGridToolbar
			ref="toolbar"
			v-model:search="searchDraft"
			:table="tab.table"
			:total="total"
			:loading="loading"
			:can-open-query="canOpenQuery"
			@reload="reload"
			@open-query="openInQueryConsole"
		/>

		<DataFilterBar
			:columns="visibleColumns"
			:filters="state.filters"
			@set="setFilter"
			@clear="clearFilters"
		/>

		<DataGridReadOnlyBanner
			v-if="crossInstance"
			:table="tab.table"
			:instances="namedInstances"
			@switch-instance="switchInstance"
		/>

		<div
			ref="scroller"
			class="relative min-h-80 flex-1 scroll-pt-9 scroll-pl-14 overflow-auto outline-none md:min-h-0"
			tabindex="0"
			@keydown="onKeydown"
		>
			<UTable
				v-if="visibleColumns.length > 0 && rows.length > 0"
				v-memo="[rows, gridColumns, gridSorting]"
				:data="rows"
				:watch-options="GRID_WATCH_OPTIONS"
				:columns="gridColumns"
				:get-row-id="gridRowId"
				:sorting="gridSorting"
				:sorting-options="GRID_SORTING_OPTIONS"
				:meta="GRID_META"
				:ui="GRID_UI"
			>
				<template
					v-for="column in visibleColumns"
					:key="`${column.name}-header`"
					#[`${column.name}-header`]
				>
					<DataGridHeaderCell
						:column="column"
						:role="roleOf(column)"
						:sort-key="state.sortKey"
						:sort-direction="state.sortDirection"
						:filter="ownValue(state.filters, column.name) ?? null"
						:width="widthFor(column.name)"
						@sort="toggleSort(column.name)"
						@filter="setFilter(column.name, $event)"
						@resize="resizeColumn(column.name, $event)"
					/>
				</template>
				<template #[`${ROW_NUMBER_COLUMN}-cell`]="{ row: { index: r } }">
					<span class="group-hover/row:hidden">
						{{ state.page * state.pageSize + r + 1 }}
					</span>
					<UButton
						color="neutral"
						variant="link"
						icon="i-ph-arrows-out-simple"
						:ui="{ leadingIcon: 'size-3.5' }"
						class="text-muted hover:text-primary hidden w-full justify-end p-0 group-hover/row:flex"
						:aria-label="t('dms_database.data.grid.open_row')"
						:title="t('dms_database.data.grid.open_row')"
						@click="openRow(r)"
					/>
				</template>
				<template
					v-for="(column, c) in visibleColumns"
					:key="`${column.name}-cell`"
					#[`${column.name}-cell`]="{ row: { original: row, index: r } }"
				>
					<DataGridCell
						:position="cellPosition({ r, c })"
						:column="column.name"
						:value="ownValue(row, column.name)"
						:row-id="rowIdOf(row)"
						:role="roleOf(column)"
						:editable="isCellEditable(column.name, row)"
						@select="focusCell(r, c)"
						@start-edit="openEditorAt(r, c)"
						@commit="commitCell"
						@cancel="cancelEdit"
					/>
				</template>
			</UTable>

			<DataGridEmpty
				:table="tab.table"
				:load-error="loadError"
				:loading="loading"
				:empty="rows.length === 0"
				:has-refinements="hasRefinements"
				:read-only="!canSearchAllInstances"
				@reload="reload"
				@clear-refinements="clearRefinements"
				@search-all="switchInstance(CROSS_INSTANCE_VALUE)"
			/>
			<div v-if="loading" class="absolute inset-x-0 top-0">
				<UProgress size="xs" />
			</div>
		</div>

		<DataGridSaveStatus
			:pending-count="pendingCount"
			:changed-fields="changedFields"
			:saving="saving"
			:notice="saveNotice"
			@discard="staged.discard(tab.id)"
			@save="review"
			@undo="undo"
		/>

		<DataGridFooter
			v-model:page="state.page"
			v-model:page-size="state.pageSize"
			:total="total"
		/>
	</div>
</template>
