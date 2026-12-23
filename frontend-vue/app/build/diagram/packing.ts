import type { DiagramPosition } from '../composables/useDiagramPersistence'

export interface Size {
	width: number
	height: number
}

export interface Rect extends Size {
	x: number
	y: number
}

export interface Block extends Size {
	id: string
}

/** Room between two blocks, and between a block and a note. */
export const PACK_GAP = 64
/** Width / height of a canvas whose size is not known: a wide screen. */
export const DEFAULT_ASPECT = 16 / 9
const WIDTH_CANDIDATES = 48
/**
 * Packings this close in aspect to the best one (as a log of the ratio) count
 * as as good: the most compact of them wins.
 */
const ASPECT_TOLERANCE = 0.1

export function overlaps(a: Rect, b: Rect, margin = 0): boolean {
	return (
		a.x < b.x + b.width + margin &&
		b.x < a.x + a.width + margin &&
		a.y < b.y + b.height + margin &&
		b.y < a.y + a.height + margin
	)
}

/** The smallest rectangle around `rects`; an empty one at 0, 0 for none. */
export function boundsOf(rects: Rect[]): Rect {
	if (!rects.length) return { x: 0, y: 0, width: 0, height: 0 }
	const left = Math.min(...rects.map((r) => r.x))
	const top = Math.min(...rects.map((r) => r.y))
	const right = Math.max(...rects.map((r) => r.x + r.width))
	const bottom = Math.max(...rects.map((r) => r.y + r.height))
	return { x: left, y: top, width: right - left, height: bottom - top }
}

/**
 * Moves `rect` right, past every obstacle it would cover, keeping its row.
 */
function clearOf(rect: Rect, obstacles: Rect[]): Rect {
	let placed = rect
	for (;;) {
		const hit = obstacles.find((o) => overlaps(placed, o, PACK_GAP))
		if (!hit) return placed
		placed = { ...placed, x: hit.x + hit.width + PACK_GAP }
	}
}

/** Blocks one under the other, with a gap between them. */
interface Column extends Size {
	blocks: Block[]
}

type PlacedColumn = Column & Rect

/** As high as its tallest block, as wide as its columns and the gaps between them. */
interface Row extends Size {
	columns: Column[]
}

function columnOf(block: Block): Column {
	return { blocks: [block], width: block.width, height: block.height }
}

/**
 * Adds a block no taller than `row` to it: under the last column while that
 * stays within the row's height and `stack`, so short tables can fill the room
 * beside a tall group instead of leaving it empty, else in a new column.
 */
function addToRow(row: Row, block: Block, stack: number): void {
	const last = row.columns.at(-1)
	const limit = Math.min(row.height, stack)
	if (last && last.height + PACK_GAP + block.height <= limit) {
		row.width += Math.max(block.width - last.width, 0)
		last.width = Math.max(last.width, block.width)
		last.height += PACK_GAP + block.height
		last.blocks.push(block)
		return
	}
	row.columns.push(columnOf(block))
	row.width += PACK_GAP + block.width
}

/**
 * The row of `blocks`: its tallest block first, on its own, as it sets the
 * row's height, then the others in order.
 */
function rowOf(blocks: Block[], stack: number): Row {
	const tallest = blocks.reduce((a, b) => (b.height > a.height ? b : a))
	const row: Row = { columns: [columnOf(tallest)], ...sizeOf(tallest) }
	for (const block of blocks) if (block !== tallest) addToRow(row, block, stack)
	return row
}

/**
 * Splits `blocks`, in their order, into rows at most `rowWidth` wide, with
 * columns stacked up to `stack` high.
 */
export function shelfRows(
	blocks: Block[],
	rowWidth: number,
	stack = Infinity,
): Block[][] {
	const rows: Block[][] = []
	let members: Block[] = []
	let row: Row | null = null
	for (const block of blocks) {
		if (row && block.height <= row.height) addToRow(row, block, stack)
		else row = rowOf([...members, block], stack)
		if (members.length && row.width > rowWidth) {
			rows.push(members)
			members = []
			row = rowOf([block], stack)
		}
		members.push(block)
	}
	if (members.length) rows.push(members)
	return rows
}

/**
 * Shelf packing: rows from `shelfRows`, top to bottom, each laid out in its
 * columns; a column that would cover an obstacle moves right past it.
 */
function packRows(
	blocks: Block[],
	rowWidth: number,
	stack: number,
	obstacles: Rect[],
): PlacedColumn[] {
	const placed: PlacedColumn[] = []
	let y = 0
	for (const row of shelfRows(blocks, rowWidth, stack)) {
		let x = 0
		let bottom = y
		for (const column of rowOf(row, stack).columns) {
			const spot = clearOf({ x, y, ...sizeOf(column) }, obstacles)
			placed.push({ ...spot, blocks: column.blocks })
			x = spot.x + column.width + PACK_GAP
			bottom = Math.max(bottom, y + column.height)
		}
		y = bottom + PACK_GAP
	}
	return placed
}

function sizeOf(block: Size): Size {
	return { width: block.width, height: block.height }
}

/**
 * Places blocks (a group of related tables laid out by dagre, or a table on
 * its own) in rows, so a schema of many unrelated tables fills a canvas
 * shaped like the screen instead of one long column.
 *
 * Where each block goes, its top-left corner from 0, 0: the packing closest
 * to `aspect` (width / height) among rows of several widths, short blocks
 * stacked or not; of the ones about as close, the most compact. The order of
 * `blocks` is kept from row to row, and no block covers any of `obstacles`.
 */
export function packBlocks(
	blocks: Block[],
	aspect: number = DEFAULT_ASPECT,
	obstacles: Rect[] = [],
): Map<string, DiagramPosition> {
	if (!blocks.length) return new Map()
	const widest = Math.max(...blocks.map((b) => b.width))
	const total = blocks.reduce((sum, b) => sum + b.width + PACK_GAP, 0)
	const area = blocks.reduce(
		(sum, b) => sum + (b.width + PACK_GAP) * (b.height + PACK_GAP),
		0,
	)
	const ideal = Math.max(widest, Math.sqrt(area * aspect))
	const widths = new Set([widest, total])
	for (let i = 0; i < WIDTH_CANDIDATES; i++) {
		const width = ideal * (0.5 + (1.5 * i) / WIDTH_CANDIDATES)
		if (width >= widest && width <= total) widths.add(width)
	}
	const tries = [...widths].flatMap((width) =>
		[0, width / aspect, Infinity].map((stack) => {
			const bounds = boundsOf(packRows(blocks, width, stack, obstacles))
			const aspectRatio = bounds.width / Math.max(bounds.height, 1) / aspect
			return {
				width,
				stack,
				score: Math.abs(Math.log(aspectRatio)),
				area: bounds.width * bounds.height,
			}
		}),
	)
	const closest = Math.min(...tries.map((t) => t.score))
	const best = tries
		.filter((t) => t.score <= closest + ASPECT_TOLERANCE)
		.reduce((a, b) => (b.area < a.area ? b : a))
	const positions = new Map<string, DiagramPosition>()
	for (const column of packRows(blocks, best.width, best.stack, obstacles)) {
		let top = column.y
		for (const block of column.blocks) {
			positions.set(block.id, { x: column.x, y: top })
			top += block.height + PACK_GAP
		}
	}
	return positions
}

/**
 * Groups `ids` linked by `links`: each group lists its ids in the order of
 * `ids`, and the groups come in the order of their first id.
 */
export function linkedGroups(
	ids: string[],
	links: [string, string][],
): string[][] {
	const parent = new Map(ids.map((id) => [id, id]))
	const root = (id: string): string => {
		let current = id
		while (parent.get(current) !== current)
			current = parent.get(current) ?? current
		parent.set(id, current)
		return current
	}
	for (const [a, b] of links) {
		if (!parent.has(a) || !parent.has(b)) continue
		const ra = root(a)
		const rb = root(b)
		if (ra !== rb) parent.set(rb, ra)
	}
	const groups = new Map<string, string[]>()
	for (const id of ids) {
		const key = root(id)
		groups.set(key, [...(groups.get(key) ?? []), id])
	}
	return [...groups.values()]
}

/** The room the floating bars take on each side of a canvas, in pixels. */
export interface Insets {
	top: number
	right: number
	bottom: number
	left: number
}

/** Where a canvas looks from: world origin drawn at (x, y), one world pixel `zoom` pixels wide. */
export interface View {
	x: number
	y: number
	zoom: number
}

/**
 * The view that frames `bounds` whole, centred in the part of a canvas of
 * `size` that `insets` leave free, at most `maxZoom`.
 */
export function fitViewport(
	bounds: Rect,
	size: Size,
	insets: Insets,
	maxZoom: number,
): View {
	const free = {
		width: Math.max(size.width - insets.left - insets.right, 1),
		height: Math.max(size.height - insets.top - insets.bottom, 1),
	}
	const zoom = Math.min(
		free.width / Math.max(bounds.width, 1),
		free.height / Math.max(bounds.height, 1),
		maxZoom,
	)
	return {
		zoom,
		x: insets.left + (free.width - bounds.width * zoom) / 2 - bounds.x * zoom,
		y: insets.top + (free.height - bounds.height * zoom) / 2 - bounds.y * zoom,
	}
}

/**
 * The view that starts the diagram: `fit` when it reads at `minZoom` or
 * closer, else `minZoom` framed on the top-left corner of the free area.
 */
export function startViewport(
	bounds: Rect,
	fit: View,
	minZoom: number,
	insets: Insets,
): View {
	if (fit.zoom >= minZoom) return fit
	return {
		x: insets.left - bounds.x * minZoom,
		y: insets.top - bounds.y * minZoom,
		zoom: minZoom,
	}
}
