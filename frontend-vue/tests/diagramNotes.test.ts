import { afterEach, describe, expect, it, vi } from 'vitest'
import { computed, nextTick, ref, shallowRef } from 'vue'
import { useDiagramNotes } from '../app/build/composables/useDiagramNotes'
import type {
	DiagramOperation,
	DiagramState,
} from '../app/build/diagram/history'

afterEach(() => vi.unstubAllGlobals())

describe('diagram notes composable', () => {
	it('deletes a note, clears editing, records the operation, renders and restores canvas focus', () => {
		vi.stubGlobal('nextTick', nextTick)
		const note = {
			id: 'n1',
			schemaName: 'shop',
			text: 'Note text',
			x: 10,
			y: 20,
			width: 220,
			height: 140,
			color: null,
		}
		const state: DiagramState = { positions: {}, notes: [{ ...note }] }
		const recorded: DiagramOperation[] = []
		const render = vi.fn()
		const restoreCanvasFocus = vi.fn()
		const editNoteId = ref<string | null>('n1')
		const notes = useDiagramNotes({
			state,
			canvas: shallowRef(null),
			canvasWrapper: shallowRef(null),
			schema: computed(() => null),
			schemaId: computed(() => 'shop'),
			viewport: ref({ x: 0, y: 0, zoom: 1 }),
			selectedId: ref<string | null>(null),
			editNoteId,
			record: (op) => recorded.push(op),
			render,
			restoreCanvasFocus,
		})

		notes.deleteNote('n1')

		expect(state.notes).toEqual([])
		expect(editNoteId.value).toBeNull()
		expect(recorded).toEqual([{ kind: 'noteDelete', snapshot: note }])
		expect(render).toHaveBeenCalledOnce()
		expect(restoreCanvasFocus).toHaveBeenCalledOnce()
	})
})
