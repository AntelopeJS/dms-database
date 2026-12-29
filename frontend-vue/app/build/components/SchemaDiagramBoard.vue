<script setup lang="ts">
import { useCatalogReferences } from '../composables/useCatalogReferences'
import { isText, ownValue } from '../utils/values'
import { useDatabaseConnections } from '../composables/useDatabaseConnections'
import { useDatabaseSchemas } from '../composables/useDatabaseSchemas'
import { useDiagramDrag } from '../composables/useDiagramDrag'
import { useDiagramNotes } from '../composables/useDiagramNotes'
import { RESET_ZOOM, useDiagramView } from '../composables/useDiagramView'
import { useDiagramSaveStatus } from '../composables/useDiagramSaveStatus'
import { useDiagramSearch } from '../composables/useDiagramSearch'
import { useDiagramPersistence } from '../composables/useDiagramPersistence'
import type { NodeMouseEvent, VueFlowStore } from '@vue-flow/core'
import { useEventListener } from '@vueuse/core'
import type { ShallowUnwrapRef } from 'vue'
import { DiagramAutosave } from '../diagram/autosave'
import { buildGraph } from '../diagram/graph'
import {
	clonePositions,
	DiagramHistory,
	type DiagramOperation,
	type DiagramState,
} from '../diagram/history'
import { type LayoutOptions, layOutSchema } from '../diagram/layout'
import {
	canvasOwnsKey,
	type DiagramCommand,
	diagramCommand,
} from '../diagram/shortcuts'
import { redraw } from '../diagram/redraw'
import { DiagramSync, noteFromStored } from '../diagram/sync'
import {
	type DiagramEdge,
	type DiagramNode,
	NOTE_NODE_TYPE,
	neighbourIds,
	RELATION_EDGE_TYPE,
	relationEdges,
	type RoutedEdge,
	STUB_NODE_TYPE,
	TABLE_NODE_TYPE,
	tableNodeId,
} from '../diagram/graphModel'
import DiagramArrowLayer from './DiagramArrowLayer.vue'
import DiagramLegend from './DiagramLegend.vue'
import DiagramPlaceholder from './DiagramPlaceholder.vue'
import DiagramSearchBar from './DiagramSearchBar.vue'
import DiagramStatusBar from './DiagramStatusBar.vue'
import DiagramToolbar from './DiagramToolbar.vue'
import DiagramNoteNode from '../../components/DiagramNoteNode.vue'
import DiagramRelationEdge from '../../components/DiagramRelationEdge.vue'
import DiagramStubNode from '../../components/DiagramStubNode.vue'
import DiagramTableNode from '../../components/DiagramTableNode.vue'
import TableInspector from '../../components/TableInspector.vue'

const SAVE_DELAY_MS = 800
const LARGE_SCHEMA_TABLES = 40

const { t } = useI18n()
const route = useDmsRoute()
const router = useDmsRouter()
const toast = useToast()
const { schemas, isLoading: schemasLoading } = useDatabaseSchemas()
const { selected } = useDatabaseConnections()
const persistence = useDiagramPersistence(() => selected.value?.id)
const catalog = useCatalogReferences()
const { open: openDrawer } = useDrawer()

const canvas = shallowRef<ShallowUnwrapRef<VueFlowStore> | null>(null)
const canvasWrapper = useTemplateRef<HTMLElement>('canvasWrapper')
const searchBar = useTemplateRef<{ focus: () => void; blur: () => void }>(
	'searchBar',
)

const state = reactive<DiagramState>({ positions: {}, notes: [] })
const history = new DiagramHistory()
const historyRevision = ref(0)
const routing = new Map<string, RoutedEdge>()
const largeSchemaArrows = shallowRef<DiagramEdge[]>([])

const selectedId = ref<string | null>(null)
const focusId = ref<string | null>(null)
const viewport = ref({ x: 0, y: 0, zoom: RESET_ZOOM })
const preview = ref<{
	from: DiagramState['positions']
	basis: LayoutOptions
} | null>(null)
const expanded = shallowRef(new Set<string>())
const expandedBySchema = new Map<string, Set<string>>()
const layoutBasis = shallowRef<LayoutOptions>({})
const opened = shallowRef<{ id: string; stored: 'read' | 'unread' }>()
const stored = computed(() =>
	opened.value?.id === schemaId.value ? opened.value?.stored : undefined,
)
const loaded = computed(() => stored.value === 'read')
const editNoteId = ref<string | null>(null)
let sync: DiagramSync | null = null
let autosave: DiagramAutosave | null = null
const { saveState, savedAt, savedLabel, statusReporter } = useDiagramSaveStatus(
	() => sync,
)

const schemaId = computed<string | null>(() => {
	const asked = route.query.schema
	if (isText(asked) && schemas.value.some((s) => s.id === asked)) return asked
	return schemas.value[0]?.id ?? null
})
const schema = computed(() =>
	catalog.apply(schemas.value.find((s) => s.id === schemaId.value) ?? null),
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
		route,
		router,
		warn,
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
	restoreCanvasFocus,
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
	void router.push({ query: { ...route.query, schema: id, table: undefined } })
}

/** Opens the table a stub stands for (D-10). */
function openTable(schemaName: string, tableName: string) {
	if (schemaName !== schemaId.value) {
		void router.push({
			query: { ...route.query, schema: schemaName, table: tableName },
		})
		return
	}
	const id = tableNodeId(schemaName, tableName)
	if (focusIds.value && !focusIds.value.has(id)) focusId.value = null
	void nextTick(() => centerOn(id))
}

function warn(title: string) {
	toast.add({ title, color: 'warning', icon: 'i-ph-warning' })
}

onMounted(() => {
	watch(
		[() => route.query.schema, schemas, schemasLoading],
		() => {
			const asked = route.query.schema
			if (!isText(asked) || schemasLoading.value) return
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

const focusIds = computed(() =>
	focusId.value && schema.value
		? neighbourIds(schema.value, focusId.value.split('::')[1] ?? '')
		: null,
)

const fullLayout = computed(() =>
	schema.value ? layOutSchema(schema.value, layoutBasis.value) : undefined,
)

const relations = computed(() =>
	schema.value ? relationEdges(schema.value, focusIds.value) : undefined,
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
	const flow = canvas.value
	if (!flow) return
	if (!schema.value || !loaded.value) {
		flow.setNodes([])
		flow.setEdges([])
		largeSchemaArrows.value = []
		return
	}
	const drawn = new Set(flow.getNodes.map(({ id }) => id))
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
		relations: relations.value,
		isOffScreen: (id) => isLarge.value && !drawn.has(id),
		expanded: expanded.value,
		onToggleColumns: toggleColumns,
	})
	const sameNodes = showNodes(flow, built.nodes)
	const edges = isLarge.value ? [] : built.edges
	if (!sameNodes || !redraw(flow.edges, edges, flow.findEdge))
		flow.setEdges(edges)
	largeSchemaArrows.value = isLarge.value ? built.edges : []
}

/**
 * Vue Flow's `setNodes` compares each node with all the others, so it runs
 * only when nodes come or go. Vue Flow also moves only the nodes it draws:
 * this moves the others too.
 */
function showNodes(flow: ShallowUnwrapRef<VueFlowStore>, nodes: DiagramNode[]) {
	const sameNodes = redraw(flow.nodes, nodes, flow.findNode)
	if (!sameNodes) flow.setNodes(nodes)
	for (const node of flow.nodes) {
		const { position, computedPosition } = toRaw(node)
		const { x, y } = position
		if (computedPosition.x === x && computedPosition.y === y) continue
		node.computedPosition = { ...computedPosition, x, y }
	}
	return sameNodes
}

watch([canvas, schema, selectedId, focusIds, loaded], render)

const arrowsFade = ref<'together' | 'apart'>()
watch(selectedId, (selected, before) => {
	arrowsFade.value = selected ? (before ? 'apart' : 'together') : undefined
})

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

async function load(id: string) {
	const leaving = autosave?.flush()
	autosave = null
	opened.value = undefined
	routing.clear()
	history.clear()
	historyRevision.value++
	preview.value = null
	selectedId.value = null
	focusId.value = null
	editNoteId.value = null
	searchIndex.value = -1
	const owner = new DiagramSync(persistence, id)
	sync = owner
	await leaving
	if (sync !== owner) return
	const [diagram, relations] = await Promise.all([
		persistence.readDiagram(id).catch(() => null),
		catalog.read(selected.value, id),
	])
	if (sync !== owner) return
	if (!diagram) {
		opened.value = { id, stored: 'unread' }
		return
	}
	if (relations === undefined)
		warn(t('dms_database.diagram.references_failed', { schema: id }))
	state.positions = diagram.positions
	state.notes = diagram.notes.map(noteFromStored)
	catalog.keep(relations)
	expanded.value = expandedBySchema.get(id) ?? new Set()
	layoutBasis.value = currentLayoutBasis()
	owner.reset(state)
	autosave = new DiagramAutosave(
		owner,
		stateToSave,
		SAVE_DELAY_MS,
		statusReporter(owner),
	)
	saveState.value = 'idle'
	savedAt.value = null
	requestFit()
	opened.value = { id, stored: 'read' }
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

/**
 * Gives the canvas the focus a button that disabled or removed itself held, so
 * H, V and Ctrl+Z keep working. A field or a dialog keeps the focus it has.
 */
function restoreCanvasFocus() {
	void nextTick(() => {
		const doc = globalThis.document
		if (!doc || !canvasOwnsKey(doc.activeElement, canvasWrapper.value)) return
		canvasWrapper.value
			?.querySelector<HTMLElement>('.dms-flow-canvas')
			?.focus({ preventScroll: true })
	})
}

function stepHistory(apply: () => boolean) {
	if (!apply()) return
	historyRevision.value++
	render()
	scheduleSave()
	restoreCanvasFocus()
}
const undo = () => canUndo.value && stepHistory(() => history.undo(state))
const redo = () => canRedo.value && stepHistory(() => history.redo(state))

const movedCount = computed(() => {
	if (!preview.value || !schema.value) return 0
	return schema.value.tables.filter((table) => {
		const before = preview.value && ownValue(preview.value.from, table.name)
		const after = ownValue(state.positions, table.name)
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
	restoreCanvasFocus()
}

function keepLayout() {
	if (!preview.value) return
	const from = preview.value.from
	preview.value = null
	record({ kind: 'layout', from, to: clonePositions(state.positions) })
	restoreCanvasFocus()
}

function discardLayout() {
	if (!preview.value) return
	state.positions = preview.value.from
	layoutBasis.value = preview.value.basis
	preview.value = null
	render()
	restoreCanvasFocus()
}

function onNodeClick({ node }: NodeMouseEvent) {
	if (node.type === STUB_NODE_TYPE) return
	selectedId.value = node.type === TABLE_NODE_TYPE ? node.id : null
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

function onNodeDoubleClick({
	node,
}: {
	node: Pick<DiagramNode, 'type' | 'data'>
}) {
	if (node.type !== TABLE_NODE_TYPE || node.data.tableName === undefined) return
	inspect(node.data.tableName)
}

const selectedTable = computed(() => selectedId.value?.split('::')[1] ?? null)

function toggleFocus() {
	focusId.value = focusId.value ? null : selectedId.value
	render()
	void nextTick(fitAll)
}

function leaveSearch() {
	searchBar.value?.blur()
}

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

const COMMANDS: Record<DiagramCommand, () => boolean> = {
	search: always(() => searchBar.value?.focus()),
	note: always(() => editable.value && addNote()),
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
const editable = computed(() => loaded.value && !isEmpty.value)
const isLarge = computed(
	() => (schema.value?.tables.length ?? 0) > LARGE_SCHEMA_TABLES,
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
				class="diagram-board border-default border-thin relative min-h-0 flex-1 overflow-hidden rounded-xl"
				:data-arrows-fade="arrowsFade"
			>
				<DmsFlowCanvas
					ref="canvas"
					:node-types="nodeTypes"
					:edge-types="edgeTypes"
					:fit-view-on-init="false"
					:fit="fitAll"
					:can-undo="canUndo"
					:can-redo="canRedo"
					deletable-nodes
					:delete-badge="false"
					:select-nodes-on-drag="false"
					:only-render-visible-elements="isLarge"
					@undo="undo"
					@redo="redo"
					@delete-nodes="onDeleteNodes"
					@nodes-initialized="onNodesInitialized"
					@viewport-change="onViewportChange"
					@node-drag-start="onNodeDragStart"
					@node-drag-stop="onNodeDragStop"
					@node-click="onNodeClick"
					@node-double-click="onNodeDoubleClick"
					@pane-click="onPaneClick"
				>
					<template #zoom-pane>
						<DiagramArrowLayer v-if="isLarge" :edges="largeSchemaArrows" />
					</template>

					<template #top-left>
						<DiagramSearchBar
							ref="searchBar"
							v-model:search="search"
							:schema-id="schemaId"
							:schema-items="schemaItems"
							:search-missed="searchMissed"
							:search-position="searchPosition"
							@open-schema="openSchema"
							@run-search="runSearch"
							@leave-search="leaveSearch"
						/>
					</template>

					<template #top-right>
						<DiagramToolbar
							:save-state="saveState"
							:saved-label="savedLabel"
							:auto-layout-disabled="!editable || Boolean(preview)"
							@save-now="saveNow"
							@auto-layout="startAutoLayout"
						/>
					</template>

					<template #top-center>
						<DiagramStatusBar
							:preview="Boolean(preview)"
							:moved-count="movedCount"
							:selected-table="selectedTable"
							:focus-id="focusId"
							:is-large="isLarge && !focusId"
							:table-count="schema?.tables.length ?? 0"
							@discard-layout="discardLayout"
							@keep-layout="keepLayout"
							@inspect="inspect"
							@toggle-focus="toggleFocus"
						/>
					</template>

					<template #bottom-left>
						<DiagramLegend />
					</template>

					<template #toolbar>
						<UTooltip
							:text="t('dms_database.diagram.toolbar.note_hint')"
							:kbds="['n']"
						>
							<UButton
								size="sm"
								color="neutral"
								variant="ghost"
								class="rounded-pill"
								icon="i-ph-note-pencil"
								:label="t('dms_database.diagram.toolbar.note')"
								:disabled="!editable"
								@click="addNote"
							/>
						</UTooltip>
					</template>
				</DmsFlowCanvas>

				<DiagramPlaceholder
					v-if="isEmpty || stored === 'unread'"
					:schema-id="schemaId"
					:unread="stored === 'unread'"
					@retry="schemaId && load(schemaId)"
				/>
			</div>
		</DmsClientOnly>
	</div>
</template>

<style scoped>
@property --diagram-arrow-fade {
	syntax: '<number>';
	inherits: true;
	initial-value: 1;
}
.diagram-board :deep(.vue-flow__handle) {
	opacity: 0;
	pointer-events: none;
}
.diagram-board :deep(.vue-flow__edges) {
	transition: --diagram-arrow-fade 150ms;
}
.diagram-board[data-arrows-fade] :deep(.vue-flow__edges) {
	--diagram-arrow-fade: 0.45;
}
.diagram-board :deep(.diagram-edge) {
	transition: opacity 150ms;
}
.diagram-board[data-arrows-fade]
	:deep(.diagram-edge:not(.diagram-edge--active)) {
	opacity: var(--diagram-arrow-fade);
}
.diagram-board[data-arrows-fade='together']
	:deep(.diagram-edge:not(.diagram-edge--active)) {
	transition: none;
}
@media (max-width: 1279.98px) {
	.diagram-board :deep(.vue-flow__minimap) {
		display: none;
	}
}
</style>
