<script setup lang="ts">
import {
	type RelationsByTable,
	withCatalogRelations,
} from '../composables/useCatalogReferences'
import { useDiagramDrag } from '../composables/useDiagramDrag'
import { useDiagramNotes } from '../composables/useDiagramNotes'
import { RESET_ZOOM, useDiagramView } from '../composables/useDiagramView'
import { useDiagramSaveStatus } from '../composables/useDiagramSaveStatus'
import { useDiagramSearch } from '../composables/useDiagramSearch'
import {
	type DiagramSource,
	useLiveDiagramSource,
} from '../source/diagramSource'
import type { NodeMouseEvent, VueFlowStore } from '@vue-flow/core'
import { useEventListener } from '@vueuse/core'
import type { ShallowUnwrapRef } from 'vue'
import { DiagramAutosave } from '../diagram/autosave'
import {
	buildGraph,
	type LayoutOptions,
	layOutSchema,
	NOTE_NODE_TYPE,
	neighbourIds,
	RELATION_EDGE_TYPE,
	type Sides,
	STUB_NODE_TYPE,
	TABLE_NODE_TYPE,
	tableNodeId,
} from '../diagram/graph'
import {
	clonePositions,
	DiagramHistory,
	type DiagramOperation,
	type DiagramState,
} from '../diagram/history'
import {
	canvasOwnsKey,
	type DiagramCommand,
	diagramCommand,
} from '../diagram/shortcuts'
import { DiagramSync, noteFromStored } from '../diagram/sync'
import DiagramLegend from './DiagramLegend.vue'
import DiagramSearchBar from './DiagramSearchBar.vue'
import DiagramStatusBar from './DiagramStatusBar.vue'
import DiagramToolbar from './DiagramToolbar.vue'
import DiagramViewBar from './DiagramViewBar.vue'
import DiagramNoteNode from '../../components/DiagramNoteNode.vue'
import DiagramRelationEdge from '../../components/DiagramRelationEdge.vue'
import DiagramStubNode from '../../components/DiagramStubNode.vue'
import DiagramTableNode from '../../components/DiagramTableNode.vue'
import TableInspector from '../../components/TableInspector.vue'

const SAVE_DELAY_MS = 800
const MIN_ZOOM = 0.1
const LARGE_SCHEMA_TABLES = 40

function isTableNodeData(data: unknown): data is { tableName: string } {
	return (
		typeof data === 'object' &&
		data !== null &&
		'tableName' in data &&
		typeof data.tableName === 'string'
	)
}

const props = defineProps<{
	/** Where the board reads and keeps its diagram: the diagram page's when absent. */
	source?: DiagramSource
}>()

const { t } = useI18n()
const toast = useToast()
const diagram = props.source ?? useLiveDiagramSource()
const { schemas, loading: schemasLoading, schemaId, store } = diagram
const readOnly = store === null
const { open: openDrawer } = useDrawer()

const canvas = shallowRef<ShallowUnwrapRef<VueFlowStore> | null>(null)
const canvasWrapper = useTemplateRef<HTMLElement>('canvasWrapper')
const searchBar = useTemplateRef<{ focus: () => void; blur: () => void }>(
	'searchBar',
)

const state = reactive<DiagramState>({ positions: {}, notes: [] })
const history = new DiagramHistory()
const historyRevision = ref(0)
const routing = new Map<string, Sides>()

const selectedId = ref<string | null>(null)
const focusId = ref<string | null>(null)
const panMode = ref(false)
const viewport = ref({ x: 0, y: 0, zoom: RESET_ZOOM })
const preview = ref<{
	from: DiagramState['positions']
	basis: LayoutOptions
} | null>(null)
const expanded = shallowRef(new Set<string>())
const expandedBySchema = new Map<string, Set<string>>()
const layoutBasis = shallowRef<LayoutOptions>({})
const loadedId = ref<string | null>(null)
const loaded = computed(
	() => loadedId.value !== null && loadedId.value === schemaId.value,
)
const editNoteId = ref<string | null>(null)
let sync: DiagramSync | null = null
let autosave: DiagramAutosave | null = null
const { saveState, savedAt, savedLabel, statusReporter } = useDiagramSaveStatus(
	() => sync,
)

const relations = shallowRef<RelationsByTable | null>(null)
const schema = computed(() =>
	withCatalogRelations(
		schemas.value.find((s) => s.id === schemaId.value) ?? null,
		relations.value,
	),
)
const schemaItems = computed(() =>
	schemas.value.map((s) => ({ label: s.id, value: s.id, icon: 'i-ph-stack' })),
)

const { fitAll, startView, centerOn, onNodesInitialized, requestFit } =
	useDiagramView({
		canvas,
		canvasWrapper,
		viewport,
		selectedId,
		schema,
		startTable: diagram.startTable,
	})
const {
	addNote,
	changeNoteText,
	deleteNote,
	endNoteEdit,
	onDeleteNodes,
	selectNode,
} = useDiagramNotes({
	state,
	canvas,
	canvasWrapper,
	schema,
	schemaId,
	viewport,
	selectedId,
	editNoteId,
	record,
	render,
})
const { onNodeDragStart, onNodeDragStop } = useDiagramDrag({
	state,
	preview,
	selectedId,
	record,
	render,
	selectNode,
})

function openSchema(id: string) {
	if (id === schemaId.value) return
	diagram.openSchema(id)
}

/** Opens the table a stub stands for (D-10). */
function openTable(schemaName: string, tableName: string) {
	if (schemaName !== schemaId.value) {
		diagram.openSchema(schemaName, tableName)
		return
	}
	const id = tableNodeId(schemaName, tableName)
	if (focusIds.value && !focusIds.value.has(id)) focusId.value = null
	void nextTick(() => centerOn(id))
}

function warn(title: string) {
	toast.add({ title, color: 'warning', icon: 'i-ph-warning' })
}

const focusIds = computed(() =>
	focusId.value && schema.value
		? neighbourIds(schema.value, focusId.value.split('::')[1] ?? '')
		: null,
)

const fullLayout = computed(() =>
	schema.value ? layOutSchema(schema.value, layoutBasis.value) : undefined,
)

function currentLayoutBasis(): LayoutOptions {
	const rect = canvasWrapper.value?.getBoundingClientRect()
	return {
		aspect: rect?.width && rect.height ? rect.width / rect.height : undefined,
		obstacles: state.notes.map(({ x, y, width, height }) => ({
			x,
			y,
			width,
			height,
		})),
	}
}

function toggleColumns(tableName: string) {
	const next = new Set(expanded.value)
	if (!next.delete(tableName)) next.add(tableName)
	setExpanded(next)
	render()
}

function setExpanded(next: Set<string>) {
	expanded.value = next
	if (schemaId.value) expandedBySchema.set(schemaId.value, next)
}

function render() {
	if (!canvas.value) return
	if (!schema.value || !loaded.value) {
		canvas.value.setNodes([])
		canvas.value.setEdges([])
		return
	}
	const built = buildGraph({
		schema: schema.value,
		positions: state.positions,
		notes: state.notes,
		selectedId: selectedId.value,
		focusIds: focusIds.value,
		noteHandlers: {
			onTextChange: changeNoteText,
			onDelete: deleteNote,
			onEditEnd: endNoteEdit,
		},
		editNoteId: editNoteId.value,
		onOpenSchema: openTable,
		routing,
		layout: fullLayout.value,
		expanded: expanded.value,
		onToggleColumns: toggleColumns,
	})
	canvas.value.setNodes(built.nodes)
	canvas.value.setEdges(built.edges)
}

watch([canvas, schema, selectedId, focusIds, loaded], render)

const { search, searchIndex, searchMissed, searchPosition, runSearch } =
	useDiagramSearch({
		schema,
		schemaId,
		focusIds,
		focusId,
		expanded,
		setExpanded,
		render,
		centerOn,
	})

function stateToSave(): DiagramState {
	return preview.value
		? { positions: preview.value.from, notes: state.notes }
		: state
}

function scheduleSave() {
	autosave?.schedule()
}

function saveNow() {
	autosave?.schedule()
	void autosave?.flush()
}

let loads = 0

async function load(id: string) {
	const current = ++loads
	const leaving = autosave?.flush()
	autosave = null
	loadedId.value = null
	routing.clear()
	history.clear()
	historyRevision.value++
	preview.value = null
	selectedId.value = null
	focusId.value = null
	editNoteId.value = null
	searchIndex.value = -1
	const owner = store ? new DiagramSync(store, id) : null
	sync = owner
	await leaving
	if (current !== loads) return
	const [stored, read] = await Promise.all([
		store?.readDiagram(id).catch(() => null) ?? null,
		diagram.readRelations(id),
	])
	if (current !== loads) return
	if (read === undefined)
		warn(t('dms_database.diagram.references_failed', { schema: id }))
	state.positions = stored?.positions ?? {}
	state.notes = stored?.notes.map(noteFromStored) ?? []
	relations.value = read === undefined ? {} : read
	expanded.value = expandedBySchema.get(id) ?? new Set()
	layoutBasis.value = currentLayoutBasis()
	if (owner) {
		owner.reset(state)
		autosave = new DiagramAutosave(
			owner,
			stateToSave,
			SAVE_DELAY_MS,
			statusReporter(owner),
		)
	}
	saveState.value = 'idle'
	savedAt.value = null
	requestFit()
	loadedId.value = id
}

onMounted(() => watch(schemaId, (id) => id && load(id), { immediate: true }))

function record(op: DiagramOperation) {
	history.push(op)
	historyRevision.value++
	scheduleSave()
}

onBeforeUnmount(() => void autosave?.flush())

const canUndo = computed(
	() => historyRevision.value >= 0 && history.canUndo && !preview.value,
)
const canRedo = computed(
	() => historyRevision.value >= 0 && history.canRedo && !preview.value,
)

function undo() {
	if (!canUndo.value || !history.undo(state)) return
	historyRevision.value++
	render()
	scheduleSave()
}

function redo() {
	if (!canRedo.value || !history.redo(state)) return
	historyRevision.value++
	render()
	scheduleSave()
}

const movedCount = computed(() => {
	if (!preview.value || !schema.value) return 0
	return schema.value.tables.filter((table) => {
		const before = preview.value?.from[table.name]
		const after = state.positions[table.name]
		return Boolean(
			before && after && (before.x !== after.x || before.y !== after.y),
		)
	}).length
})

function startAutoLayout() {
	if (!editable.value || !fullLayout.value || preview.value) return
	preview.value = {
		from: clonePositions(state.positions),
		basis: layoutBasis.value,
	}
	layoutBasis.value = currentLayoutBasis()
	state.positions = clonePositions(fullLayout.value.tables)
	routing.clear()
	render()
	void nextTick(startView)
}

function keepLayout() {
	if (!preview.value) return
	const from = preview.value.from
	preview.value = null
	record({ kind: 'layout', from, to: clonePositions(state.positions) })
}

function discardLayout() {
	if (!preview.value) return
	state.positions = preview.value.from
	layoutBasis.value = preview.value.basis
	preview.value = null
	render()
}

function onNodeClick({ node }: NodeMouseEvent) {
	if (node.type === STUB_NODE_TYPE) return
	selectedId.value = node.type === TABLE_NODE_TYPE ? node.id : null
	if (node.type === TABLE_NODE_TYPE && isTableNodeData(node.data))
		diagram.selectTable?.(node.data.tableName)
}

function onPaneClick() {
	selectedId.value = null
}

let inspector: ReturnType<typeof openDrawer> | null = null

function inspectorOptions(schema: string, name: string) {
	return {
		componentKey: `${schema}::${name}`,
		title: name,
		componentOptions: {
			rowData: { schema, name },
			showRow: async (row: string) => {
				const [toSchema = '', toName = ''] = row.split('::')
				inspector?.patch(inspectorOptions(toSchema, toName))
			},
		},
	}
}

function inspect(tableName: string) {
	if (!schemaId.value) return
	inspector = openDrawer({
		direction: 'right',
		component: TableInspector,
		...inspectorOptions(schemaId.value, tableName),
	})
	void inspector.result.finally(() => {
		inspector = null
	})
}

function onNodeDoubleClick({ node }: NodeMouseEvent) {
	if (readOnly) return
	if (node.type !== TABLE_NODE_TYPE || !isTableNodeData(node.data)) return
	inspect(node.data.tableName)
}

const selectedTable = computed(() => selectedId.value?.split('::')[1] ?? null)

if (diagram.table)
	watch(diagram.table, (table) => {
		const drawn = schema.value
		if (!table || !loaded.value || !drawn || table === selectedTable.value)
			return
		if (drawn.tables.some((entry) => entry.name === table))
			centerOn(tableNodeId(drawn.id, table))
	})

function toggleFocus() {
	focusId.value = focusId.value ? null : selectedId.value
	render()
	void nextTick(fitAll)
}

function leaveSearch() {
	searchBar.value?.blur()
}

const zoomPercent = computed(() => `${Math.round(viewport.value.zoom * 100)}%`)

function onViewportChange(next: { x: number; y: number; zoom: number }) {
	viewport.value = { ...next }
}

function escape(): boolean {
	if (preview.value) {
		discardLayout()
		return true
	}
	if (focusId.value) {
		toggleFocus()
		return true
	}
	const selectedNotes = canvas.value?.getSelectedNodes ?? []
	if (!selectedId.value && !selectedNotes.length) return false
	selectedId.value = null
	canvas.value?.removeSelectedNodes(selectedNotes)
	return true
}

function always(run: () => void): () => boolean {
	return () => {
		run()
		return true
	}
}

/** A command a read-only board leaves to the page: the key keeps its default. */
function unhandled(): boolean {
	return false
}

const COMMANDS: Record<DiagramCommand, () => boolean> = {
	search: always(() => searchBar.value?.focus()),
	note: readOnly ? unhandled : always(() => editable.value && addNote()),
	select: always(() => (panMode.value = false)),
	pan: always(() => (panMode.value = true)),
	fit: always(fitAll),
	resetZoom: always(() => canvas.value?.zoomTo(RESET_ZOOM)),
	undo: readOnly ? unhandled : always(undo),
	redo: readOnly ? unhandled : always(redo),
	escape,
}

useEventListener('keydown', (event: KeyboardEvent) => {
	const command = diagramCommand(event)
	if (!command || event.defaultPrevented) return
	if (!canvasOwnsKey(event.target, canvasWrapper.value)) return
	if (COMMANDS[command]()) event.preventDefault()
})

const nodeTypes = markRaw({
	[TABLE_NODE_TYPE]: DiagramTableNode,
	[STUB_NODE_TYPE]: DiagramStubNode,
	[NOTE_NODE_TYPE]: DiagramNoteNode,
})
const edgeTypes = markRaw({ [RELATION_EDGE_TYPE]: DiagramRelationEdge })

const isEmpty = computed(
	() => loaded.value && (schema.value?.tables.length ?? 0) === 0,
)
const editable = computed(() => !readOnly && loaded.value && !isEmpty.value)
const isLarge = computed(
	() =>
		!focusId.value && (schema.value?.tables.length ?? 0) > LARGE_SCHEMA_TABLES,
)
</script>

<template>
	<div class="flex min-h-0 flex-1 flex-col">
		<DmsEmptyState
			v-if="!schemasLoading && schemas.length === 0"
			class="flex-1"
			icon="i-ph-graph"
			hatched
			:title="t('dms_database.diagram.empty.no_schema')"
		/>
		<DmsClientOnly v-else>
			<div
				ref="canvasWrapper"
				class="border-default relative min-h-0 flex-1 overflow-hidden rounded-xl border"
				:class="panMode ? 'diagram-pan-mode' : ''"
			>
				<DmsFlowCanvas
					ref="canvas"
					:node-types="nodeTypes"
					:edge-types="edgeTypes"
					:controls="false"
					:fit-view-on-init="false"
					:min-zoom="MIN_ZOOM"
					minimap
					:deletable-nodes="!readOnly"
					:delete-badge="false"
					:pan-on-drag="panMode"
					:nodes-draggable="!panMode && !readOnly"
					:select-nodes-on-drag="false"
					@delete-nodes="onDeleteNodes"
					@nodes-initialized="onNodesInitialized"
					@viewport-change="onViewportChange"
					@node-drag-start="onNodeDragStart"
					@node-drag-stop="onNodeDragStop"
					@node-click="onNodeClick"
					@node-double-click="onNodeDoubleClick"
					@pane-click="onPaneClick"
				>
					<template #top-left>
						<DiagramSearchBar
							ref="searchBar"
							v-model:search="search"
							:schema-id="schemaId"
							:schema-items="schemaItems"
							:schema-picker="diagram.schemaPicker"
							:search-missed="searchMissed"
							:search-position="searchPosition"
							@open-schema="openSchema"
							@run-search="runSearch"
							@leave-search="leaveSearch"
						/>
					</template>

					<template v-if="!readOnly" #top-right>
						<DiagramToolbar
							:save-state="saveState"
							:saved-label="savedLabel"
							:can-undo="canUndo"
							:can-redo="canRedo"
							:auto-layout-disabled="!editable || Boolean(preview)"
							@save-now="saveNow"
							@undo="undo"
							@redo="redo"
							@auto-layout="startAutoLayout"
						/>
					</template>

					<template #top-center>
						<DiagramStatusBar
							:preview="Boolean(preview)"
							:moved-count="movedCount"
							:selected-table="selectedTable"
							:focus-id="focusId"
							:is-large="isLarge"
							:table-count="schema?.tables.length ?? 0"
							:can-inspect="!readOnly"
							@discard-layout="discardLayout"
							@keep-layout="keepLayout"
							@inspect="inspect"
							@toggle-focus="toggleFocus"
						/>
					</template>

					<template #bottom-left>
						<DiagramLegend />
					</template>

					<template #bottom-center>
						<DiagramViewBar
							v-model:pan-mode="panMode"
							:zoom-percent="zoomPercent"
							:note-disabled="!editable"
							:can-add-note="!readOnly"
							@zoom-out="canvas?.zoomOut()"
							@reset-zoom="canvas?.zoomTo(RESET_ZOOM)"
							@zoom-in="canvas?.zoomIn()"
							@fit="fitAll"
							@add-note="addNote"
						/>
					</template>
				</DmsFlowCanvas>

				<div
					v-if="isEmpty"
					class="pointer-events-none absolute inset-0 grid place-items-center"
				>
					<DmsEmptyState
						class="pointer-events-auto"
						icon="i-ph-graph"
						:title="t('dms_database.diagram.empty.title', { schema: schemaId })"
						:description="t('dms_database.diagram.empty.description')"
					/>
				</div>
			</div>
		</DmsClientOnly>
	</div>
</template>

<style scoped>
.diagram-pan-mode :deep(.vue-flow__pane) {
	cursor: grab;
}
.diagram-pan-mode :deep(.vue-flow__pane.dragging) {
	cursor: grabbing;
}
:deep(.vue-flow__minimap) {
	border: 1px solid var(--ui-border-accented);
	border-radius: calc(var(--ui-radius) * 0.75);
	background: var(--ui-bg-elevated);
	overflow: hidden;
}
:deep(.vue-flow__minimap-node) {
	fill: var(--ui-border-accented);
}
/* Below md the overview gives its room to the canvas, as the legend does. */
@media (max-width: 767.98px) {
	:deep(.vue-flow__minimap) {
		display: none;
	}
}
</style>
