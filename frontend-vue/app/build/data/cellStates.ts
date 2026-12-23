import type { InjectionKey, Ref } from 'vue'
import type { GridCell } from './gridData'
import type { StagedCell } from './stagedEdits'

interface ActiveCell {
	focused: boolean
	editing: boolean
	/** Why the draft was refused, shown under the editor. */
	invalid: string | null
}

export function cellPosition({ r, c }: GridCell): string {
	return `${r}:${c}`
}

interface CellStates {
	/** The cells the user is on, by position. */
	active: ReadonlyMap<string, ActiveCell>
	/** The change staged on a cell of a row, none on a row without an id. */
	staged: (rowId: string | null, column: string) => StagedCell | undefined
}

export const CELL_STATES: InjectionKey<CellStates> = Symbol(
	'dms-database:cell-states',
)

/** Tells the cells below which of them is focused, edited, refused or staged. */
export function provideCellStates(
	focused: Ref<GridCell | null>,
	editing: Ref<GridCell | null>,
	invalidReason: Ref<string | null>,
	staged: CellStates['staged'],
): void {
	const cells = shallowReactive(new Map<string, ActiveCell>())
	provide(CELL_STATES, { active: cells, staged })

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
