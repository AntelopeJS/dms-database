import { type EdgeMarker, type GraphNode, Position } from '@vue-flow/core'
import type {
	SchemaSummary,
	TableSummary,
} from '../composables/useDatabaseSchemas'
import type { DiagramPositions } from '../composables/useDiagramPersistence'
import { isPrimaryKey } from '../utils/fieldTypes'

export const NODE_WIDTH = 232
const NODE_HEIGHT_PER_FIELD = 24
const NODE_HEIGHT_HEADER = 44
const NODE_BORDER = 1
const NODE_ROWS_TOP = NODE_BORDER + 40
const HANDLE_SIZE = 9
export const STUB_NODE_WIDTH = 180
export const STUB_NODE_HEIGHT = 28
export const LAYOUT = { rankdir: 'LR', nodesep: 48, ranksep: 120 } as const
/** Columns a folded table shows, besides the ones an arrow ends on. */
export const FOLDED_COLUMNS = 12
const HYSTERESIS_PX = 15
/** Notes sit above the tables, so a new one is never hidden under a table. */
export const NOTE_Z_INDEX = 10

/** Arrow colours are theme tokens, so they follow the light and dark themes. */
export const EDGE_COLOR = 'var(--ui-border-accented)'
/** The size of a relation's closed arrow head, in pixels. */
export const EDGE_HEAD_SIZE = 10
/** The width of a relation line, lit or not. */
export const EDGE_WIDTH = 1
export const EDGE_ACTIVE_COLOR = 'var(--ui-primary)'

export const TABLE_NODE_TYPE = 'tableNode'
export const STUB_NODE_TYPE = 'stubNode'
export const NOTE_NODE_TYPE = 'noteNode'
export const RELATION_EDGE_TYPE = 'relationEdge'

export interface NoteDraft {
	id: string
	schemaName: string
	text: string
	x: number
	y: number
	width: number
	height: number
	color: string | null
	/** Not stored yet: created on the canvas, waiting for its save. */
	isTemp: boolean
}

export interface TableNodeData {
	schemaId: string
	tableName: string
	table: TableSummary
	/** Columns of the selected table's relations, drawn highlighted. */
	highlighted: string[]
	/** Columns the schema's relations point at: an arrow may end on them. */
	targeted: string[]
	/** Picked on the canvas, by a search or from a link. */
	selected: boolean
	/** The columns drawn, in the table's order: all of them when unfolded. */
	columns: string[]
	/** Columns the folded table leaves out; 0 when it shows them all. */
	hiddenCount: number
	/** Has more columns than a folded table shows. */
	foldable: boolean
	expanded: boolean
	onToggleColumns: (tableName: string) => void
}

/** Whether a node's data is a table's: Vue Flow's events do not type it. */
export function isTableNodeData(data: unknown): data is { tableName: string } {
	return (
		typeof data === 'object' &&
		data !== null &&
		'tableName' in data &&
		typeof data.tableName === 'string'
	)
}

export interface NoteNodeData {
	noteId: string
	text: string
	width: number
	height: number
	/** Opens the note in edit mode when it mounts: a note just created. */
	autoEdit: boolean
	onTextChange: (noteId: string, text: string) => void
	onDelete: (noteId: string) => void
	/** The note left edit mode, changed or not. */
	onEditEnd: (noteId: string) => void
}

/** The data of a diagram node, whichever kind it is: a table, a stub or a note. */
type DiagramNodeData = Partial<TableNodeData & StubNodeData & NoteNodeData>

export interface DiagramNode {
	id: string
	type: string
	position: { x: number; y: number }
	selectable?: boolean
	draggable?: boolean
	deletable?: boolean
	zIndex?: number
	/** Set on a table the canvas leaves out, which it cannot measure. */
	dimensions?: GraphNode['dimensions']
	handleBounds?: GraphNode['handleBounds']
	data: DiagramNodeData
}

export interface EdgeEnds {
	sourceBase: string
	targetBase: string
	isStubTarget: boolean
	active: boolean
}

export interface DiagramEdge {
	id: string
	type: typeof RELATION_EDGE_TYPE
	source: string
	target: string
	sourceHandle: string
	targetHandle: string
	label: string
	animated: boolean
	markerEnd: Pick<
		EdgeMarker,
		'type' | 'color' | 'width' | 'height' | 'strokeWidth'
	>
	data: EdgeEnds
}

type HandleSide = 'left' | 'right'
export interface Sides {
	source: HandleSide
	target: HandleSide
}

/** Opens a table, in its own schema's diagram when it belongs to another. */
export type OpenTable = (schemaId: string, tableName: string) => void

/** Where dagre puts each table of a schema, and each stub of another one. */
export interface SchemaLayout {
	tables: DiagramPositions
	/** Keyed by stub node id. */
	stubs: DiagramPositions
}

export interface GraphInput {
	schema: SchemaSummary
	positions: DiagramPositions
	notes: NoteDraft[]
	/** Node id of the selected table: its edges and columns light up. */
	selectedId: string | null
	/** When set, only these tables are drawn (a table and its neighbours). */
	focusIds: Set<string> | null
	noteHandlers: Pick<NoteNodeData, 'onTextChange' | 'onDelete' | 'onEditEnd'>
	/** The note to open in edit mode: the one just created. */
	editNoteId?: string | null
	/** Opens the table a stub stands for. */
	onOpenSchema: OpenTable
	/**
	 * Each edge as drawn last, by its id: it keeps its sides, so it does not
	 * flip on every drag.
	 */
	routing: Map<string, RoutedEdge>
	/**
	 * Where the layout puts every table of the whole schema; computed when
	 * absent. The canvas keeps it per schema, so a render does not lay out
	 * again.
	 */
	layout?: SchemaLayout
	relations?: Relations
	/** Whether the canvas leaves a node out, so it cannot measure it. */
	isOffScreen?: (nodeId: string) => boolean
	/** Tables showing all their columns; the others are folded. */
	expanded?: Set<string>
	onToggleColumns?: (tableName: string) => void
}

export interface BuiltGraph {
	nodes: DiagramNode[]
	edges: DiagramEdge[]
}

export function tableNodeId(schemaId: string, tableName: string): string {
	return `${schemaId}::${tableName}`
}

function stubNodeId(schemaId: string, tableName: string): string {
	return `stub::${schemaId}::${tableName}`
}

export function noteNodeId(noteId: string): string {
	return `note::${noteId}`
}

/** A relation seen from the table it points at. */
interface InboundRelation {
	fromTable: string
	toField: string
}

interface SchemaIndex {
	tables: Map<string, TableSummary>
	inboundByTable: Map<string, InboundRelation[]>
	drawings: Map<string, TableDrawing>
}

const schemaIndexes = new WeakMap<SchemaSummary, SchemaIndex>()

function schemaIndex(schema: SchemaSummary): SchemaIndex {
	const known = schemaIndexes.get(schema)
	if (known) return known
	const index: SchemaIndex = {
		tables: new Map(),
		inboundByTable: new Map(),
		drawings: new Map(),
	}
	for (const table of schema.tables) {
		index.tables.set(table.name, table)
		for (const { toSchema, toTable, toField } of table.relations) {
			if (toSchema !== schema.id) continue
			const inbound = index.inboundByTable.get(toTable) ?? []
			inbound.push({ fromTable: table.name, toField })
			index.inboundByTable.set(toTable, inbound)
		}
	}
	schemaIndexes.set(schema, index)
	return index
}

/** The relations of `schema` that point at one of its tables. */
export function inboundRelations(
	schema: SchemaSummary,
	tableName: string,
): InboundRelation[] {
	return schemaIndex(schema).inboundByTable.get(tableName) ?? []
}

/**
 * Columns of `table` an arrow ends on: its primary key, its relation
 * columns, and the columns relations of `schema` point at.
 */
function anchorColumns(
	schema: SchemaSummary,
	table: TableSummary,
): Set<string> {
	const anchors = new Set(table.relations.map((r) => r.fromField))
	for (const field of Object.keys(table.fields))
		if (isPrimaryKey(field, table.indexes ?? {})) anchors.add(field)
	for (const { toField } of inboundRelations(schema, table.name))
		anchors.add(toField)
	return anchors
}

export interface ShownColumns {
	columns: string[]
	hiddenCount: number
	foldable: boolean
}

/**
 * The columns a table node draws: every one when expanded; folded, the first
 * FOLDED_COLUMNS and every column an arrow ends on, so no edge points to a
 * row that is not drawn.
 */
export function shownColumns(
	schema: SchemaSummary,
	table: TableSummary,
	expanded: boolean,
): ShownColumns {
	const all = Object.keys(table.fields)
	const foldable = all.length > FOLDED_COLUMNS
	if (!foldable || expanded) return { columns: all, hiddenCount: 0, foldable }
	const anchors = anchorColumns(schema, table)
	const columns = all.filter(
		(name, i) => i < FOLDED_COLUMNS || anchors.has(name),
	)
	return { columns, hiddenCount: all.length - columns.length, foldable }
}

/**
 * The height of a table node: its header, its rows, and the row that folds
 * or unfolds it when it has one.
 */
export function nodeHeight(
	schema: SchemaSummary,
	table: TableSummary,
	expanded = false,
): number {
	const shown = shownColumns(schema, table, expanded)
	const rows = shown.columns.length + (shown.foldable ? 1 : 0)
	return NODE_HEIGHT_HEADER + rows * NODE_HEIGHT_PER_FIELD
}

const SIDES = { left: Position.Left, right: Position.Right }
const HANDLE_TYPES = ['source', 'target'] as const

/** A point of a table node an arrow starts or ends on. */
interface TableHandle {
	id: string
	type: (typeof HANDLE_TYPES)[number]
	position: Position
}

function handlesOf(base: string, types: readonly TableHandle['type'][]) {
	return Object.entries(SIDES).flatMap(([side, position]) =>
		types.map((type): TableHandle => ({
			id: `${base}::${side}::${type}`,
			type,
			position,
		})),
	)
}

/** The handles of a table as a whole, for a relation whose column it lacks. */
export const TABLE_HANDLES = handlesOf('__node__', HANDLE_TYPES)

/** The handles of a column: none unless a relation starts or ends on it. */
export function columnHandles(
	{ table, targeted }: Pick<TableNodeData, 'table' | 'targeted'>,
	column: string,
): TableHandle[] {
	const linked = {
		source: table.relations.some(({ fromField }) => fromField === column),
		target: targeted.includes(column),
	}
	return handlesOf(
		column,
		HANDLE_TYPES.filter((type) => linked[type]),
	)
}

/**
 * The size and handles of a table node as the browser draws them, for one the
 * canvas has not mounted: its arrows then end where they do once it is.
 */
function tableGeometry(
	nodeId: string,
	data: Pick<TableNodeData, 'table' | 'targeted' | 'columns' | 'foldable'>,
): Pick<GraphNode, 'dimensions' | 'handleBounds'> {
	const rows = data.columns.length + (data.foldable ? 1 : 0)
	const height =
		2 * NODE_BORDER + NODE_HEIGHT_HEADER + rows * NODE_HEIGHT_PER_FIELD
	const bounds = (handles: TableHandle[], inset: number, middle: number) =>
		handles.map((handle) => ({
			...handle,
			nodeId,
			x:
				(handle.position === Position.Left ? inset : NODE_WIDTH - inset) -
				HANDLE_SIZE / 2,
			y: middle - HANDLE_SIZE / 2,
			width: HANDLE_SIZE,
			height: HANDLE_SIZE,
		}))
	const all = [
		...bounds(TABLE_HANDLES, 0, height / 2),
		...data.columns.flatMap((column, row) =>
			bounds(
				columnHandles(data, column),
				NODE_BORDER,
				NODE_ROWS_TOP + (row + 0.5) * NODE_HEIGHT_PER_FIELD,
			),
		),
	]
	return {
		dimensions: { width: NODE_WIDTH, height },
		handleBounds: {
			source: all.filter(({ type }) => type === 'source'),
			target: all.filter(({ type }) => type === 'target'),
		},
	}
}

interface TableDrawing {
	data: ShownColumns & Pick<TableNodeData, 'targeted'>
	geometry: ReturnType<typeof tableGeometry>
}

export function tableDrawing(
	schema: SchemaSummary,
	table: TableSummary,
	expanded: boolean,
): TableDrawing {
	const { drawings } = schemaIndex(schema)
	const key = `${expanded}::${table.name}`
	const known = drawings.get(key)
	if (known) return known
	const data = {
		...shownColumns(schema, table, expanded),
		targeted: inboundRelations(schema, table.name).map(
			({ toField }) => toField,
		),
	}
	const geometry = tableGeometry(tableNodeId(schema.id, table.name), {
		...data,
		table,
	})
	const drawing = { data, geometry }
	drawings.set(key, drawing)
	return drawing
}

/** Column names of `table` that hold `needle`, as the search reads it. */
export function matchingColumns(table: TableSummary, needle: string): string[] {
	const text = needle.trim().toLowerCase()
	if (!text) return []
	return Object.keys(table.fields).filter((field) =>
		field.toLowerCase().includes(text),
	)
}

/**
 * The expanded tables once a search lands on `tableName`: it unfolds when a
 * column the search finds is folded away.
 */
export function expandForSearch(
	schema: SchemaSummary,
	tableName: string,
	needle: string,
	expanded: Set<string>,
): Set<string> {
	const table = schema.tables.find((t) => t.name === tableName)
	if (!table || expanded.has(tableName)) return expanded
	const shown = new Set(shownColumns(schema, table, false).columns)
	const folded = matchingColumns(table, needle).some((c) => !shown.has(c))
	return folded ? new Set([...expanded, tableName]) : expanded
}

/** Ids of a table and of every table it points to or is pointed at from. */
export function neighbourIds(
	schema: SchemaSummary,
	tableName: string,
): Set<string> {
	const ids = new Set([tableNodeId(schema.id, tableName)])
	for (const table of schema.tables) {
		for (const relation of table.relations) {
			if (table.name === tableName)
				ids.add(tableNodeId(relation.toSchema, relation.toTable))
			if (relation.toSchema === schema.id && relation.toTable === tableName) {
				ids.add(tableNodeId(schema.id, table.name))
			}
		}
	}
	return ids
}

function keepRange(previous: Sides, width: number): [number, number] {
	if (previous.source === 'right')
		return previous.target === 'left'
			? [width - HYSTERESIS_PX, Infinity]
			: [-HYSTERESIS_PX, width + HYSTERESIS_PX]
	return previous.target === 'left'
		? [-width - HYSTERESIS_PX, HYSTERESIS_PX]
		: [-Infinity, -width + HYSTERESIS_PX]
}

/**
 * Picks the handle sides of an edge from the horizontal distance between its
 * nodes, keeping the previous sides within a small margin.
 */
export function pickSides(dx: number, width: number, previous?: Sides): Sides {
	const pure: Sides =
		dx >= width
			? { source: 'right', target: 'left' }
			: dx >= 0
				? { source: 'right', target: 'right' }
				: dx >= -width
					? { source: 'left', target: 'left' }
					: { source: 'left', target: 'right' }
	if (!previous) return pure
	const [min, max] = keepRange(previous, width)
	return dx > min && dx < max ? previous : pure
}

export interface PendingEdge {
	id: string
	sourceId: string
	targetId: string
	realTargetId: string
	ends: Omit<EdgeEnds, 'active'>
	label: string
	many: boolean
}

export interface RoutedEdge {
	relation: PendingEdge
	sides: Sides
	edge: DiagramEdge
}

export interface StubTarget {
	schema: string
	table: string
}

export interface Relations {
	stubs: Map<string, StubTarget>
	pending: PendingEdge[]
}

/**
 * The relations from the tables of `schema`, or from those of `focusIds`, and
 * a stub for each table they point to that is not drawn.
 */
export function relationEdges(
	schema: SchemaSummary,
	focusIds: Set<string> | null = null,
): Relations {
	const visible = new Set(
		schema.tables
			.map((table) => tableNodeId(schema.id, table.name))
			.filter((id) => !focusIds || focusIds.has(id)),
	)
	const stubs = new Map<string, StubTarget>()
	const pending: PendingEdge[] = []
	const { tables } = schemaIndex(schema)
	for (const table of schema.tables) {
		const sourceId = tableNodeId(schema.id, table.name)
		if (!visible.has(sourceId)) continue
		for (const relation of table.relations) {
			const realTargetId = tableNodeId(relation.toSchema, relation.toTable)
			const isStubTarget = !visible.has(realTargetId)
			const targetId = isStubTarget
				? stubNodeId(relation.toSchema, relation.toTable)
				: realTargetId
			if (isStubTarget && !stubs.has(targetId)) {
				stubs.set(targetId, {
					schema: relation.toSchema,
					table: relation.toTable,
				})
			}
			const target = tables.get(relation.toTable)
			pending.push({
				id: `${sourceId}::${relation.fromField}->${realTargetId}`,
				sourceId,
				targetId,
				realTargetId,
				label: relation.fromField,
				many: relation.many,
				ends: {
					sourceBase: Object.hasOwn(table.fields, relation.fromField)
						? relation.fromField
						: '__node__',
					targetBase: isStubTarget
						? 'stub'
						: target && Object.hasOwn(target.fields, relation.toField)
							? relation.toField
							: '__node__',
					isStubTarget,
				},
			})
		}
	}
	return { stubs, pending }
}

export interface StubNodeData {
	targetSchema: string
	targetTable: string
	onOpenSchema: OpenTable
}
