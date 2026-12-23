import { Position } from '@vue-flow/core'
import { boundsOf, type Rect } from './packing'

const ARC_MIN_OFFSET = 60
const ARC_DY_FACTOR = 0.35

/** Where an arrow leaves or reaches a table, on its left or right side. */
export interface CurveEnd {
	x: number
	y: number
	position: Position
}

export interface RelationCurve {
	path: string
	labelX: number
	labelY: number
	/** A rectangle that holds the whole curve. */
	bounds: Rect
}

/**
 * The curve of a relation. It bows out of the sides it joins, so it can cross
 * places far from both of its tables.
 */
export function relationCurve(
	source: CurveEnd,
	target: CurveEnd,
): RelationCurve {
	const offset = Math.max(
		ARC_MIN_OFFSET,
		Math.abs(target.y - source.y) * ARC_DY_FACTOR,
	)
	const bow = ({ x, position }: CurveEnd) =>
		position === Position.Right ? x + offset : x - offset
	const from = { x: bow(source), y: source.y }
	const to = { x: bow(target), y: target.y }
	return {
		path: `M${source.x},${source.y} C${from.x},${from.y} ${to.x},${to.y} ${target.x},${target.y}`,
		labelX: (source.x + 3 * from.x + 3 * to.x + target.x) / 8,
		labelY: (source.y + 3 * from.y + 3 * to.y + target.y) / 8,
		bounds: boundsOf(
			[source, from, to, target].map(({ x, y }) => ({
				x,
				y,
				width: 0,
				height: 0,
			})),
		),
	}
}
