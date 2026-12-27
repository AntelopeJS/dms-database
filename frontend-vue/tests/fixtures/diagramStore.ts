import type { DiagramNote } from '../../app/build/composables/useDiagramPersistence'
import type { NoteDraft } from '../../app/build/diagram/graph'
import type { DiagramStore } from '../../app/build/diagram/sync'

const STORED_NOTE: DiagramNote = {
	id: 'n0',
	schemaName: 'a',
	text: '',
	x: 0,
	y: 0,
	width: 0,
	height: 0,
	color: null,
	createdAt: '',
	updatedAt: '',
}

/** A store that keeps nothing and lists the writes it was asked for, in order. */
export function memoryStore() {
	const calls: string[] = []
	let next = 0
	const store: DiagramStore = {
		saveLayout: async (schema, positions) => {
			calls.push(`layout ${schema} ${Object.keys(positions).join(',')}`)
		},
		createNote: async (payload) => {
			next += 1
			calls.push(`create ${payload.schemaName} ${payload.text}`)
			return {
				...payload,
				id: `n${next}`,
				color: payload.color ?? null,
				createdAt: '',
				updatedAt: '',
			}
		},
		updateNote: async (id, patch) => {
			calls.push(`update ${id} ${patch.text}`)
			return STORED_NOTE
		},
		deleteNote: async (id) => {
			calls.push(`delete ${id}`)
		},
	}
	return { store, calls }
}

/** A note of the canvas; an id that starts with `temp` is one not stored yet. */
export function note(id: string, text: string, schemaName = 'a'): NoteDraft {
	return {
		id,
		schemaName,
		text,
		x: 0,
		y: 0,
		width: 220,
		height: 140,
		color: null,
		isTemp: id.startsWith('temp'),
	}
}
