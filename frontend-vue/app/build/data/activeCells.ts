import type { InjectionKey, Ref } from 'vue'
import type { GridCell } from './gridData'

interface ActiveCell {
	focused: boolean
	editing: boolean
	/** Why the draft was refused, shown under the editor. */
	invalid: string | null
}

export function cellPosition({ r, c }: GridCell): string {
	return `${r}:${c}`
}

/**
 * The cells the user is on, by position. Each cell reads its own entry: were
 * they props, the table would render every cell on each move of the focus.
 */
export const ACTIVE_CELLS: InjectionKey<ReadonlyMap<string, ActiveCell>> =
	Symbol('dms-database:active-cells')

/** Tells the cells below which of them is focused, edited or refused. */
export function provideActiveCells(
	focused: Ref<GridCell | null>,
	editing: Ref<GridCell | null>,
	invalidReason: Ref<string | null>,
): void {
	const cells = shallowReactive(new Map<string, ActiveCell>())
	provide(ACTIVE_CELLS, cells)

	watch([focused, editing, invalidReason], ([focus, edit, invalid]) => {
		const at = focus && cellPosition(focus)
		const editedAt = edit && cellPosition(edit)
		for (const position of cells.keys())
			if (position !== at && position !== editedAt) cells.delete(position)
		for (const position of [at, editedAt]) {
			if (!position) continue
			const isEditing = position === editedAt
			cells.set(position, {
				focused: position === at,
				editing: isEditing,
				invalid: isEditing ? invalid : null,
			})
		}
	})
}
