import { isNumber, isRecord } from '../utils/values'

const UNSEEN_PX = 0.05

function drawsTheSame<Value>(left: Value, right: Value): boolean {
	if (Object.is(left, right)) return true
	if (isNumber(left) && isNumber(right))
		return Math.abs(left - right) < UNSEEN_PX
	if (!isRecord(left) || !isRecord(right)) return false
	const keys = Object.keys(right)
	return (
		keys.length === Object.keys(left).length &&
		keys.every((key) => drawsTheSame(left[key], right[key]))
	)
}

function changedFields<Item extends object>(now: Item, next: Partial<Item>) {
	const changed: Partial<Item> = {}
	for (const field in next)
		if (!drawsTheSame(now[field], next[field])) changed[field] = next[field]
	return changed
}

/**
 * Writes on each drawn item only the fields its next version changes. Writes
 * nothing and answers false when items come or go.
 */
export function redraw<Shown extends { id: string }>(
	drawn: readonly Shown[],
	next: readonly (Partial<Shown> & { id: string })[],
	find: (id: string) => Shown | undefined,
): boolean {
	const pairs = next.flatMap((item) => {
		const shown = find(item.id)
		return shown ? [{ shown, item }] : []
	})
	if (pairs.length !== next.length || pairs.length !== drawn.length)
		return false
	for (const { shown, item } of pairs)
		Object.assign(shown, changedFields(toRaw(shown), item))
	return true
}
