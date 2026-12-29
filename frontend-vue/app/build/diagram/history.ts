import type {
	DiagramPosition as Point,
	DiagramPositions,
} from '../composables/useDiagramPersistence'
import type { NoteDraft } from './graphModel'

/**
 * One change to the diagram, which knows how to apply itself and how to take
 * itself back.
 */
export type DiagramOperation =
	| { kind: 'tableMove'; tableName: string; from: Point; to: Point }
	| { kind: 'noteMove'; noteId: string; from: Point; to: Point }
	| { kind: 'noteText'; noteId: string; from: string; to: string }
	| { kind: 'noteCreate'; snapshot: NoteDraft }
	| { kind: 'noteDelete'; snapshot: NoteDraft }
	| { kind: 'layout'; from: DiagramPositions; to: DiagramPositions }

export interface DiagramState {
	positions: DiagramPositions
	notes: NoteDraft[]
}

/** Moves and text edits made in quick succession are one step. */
const SQUASH_WINDOW_MS = 600

export function clonePositions(positions: DiagramPositions): DiagramPositions {
	return Object.fromEntries(
		Object.entries(positions).map(([name, point]) => [
			name,
			{ x: point.x, y: point.y },
		]),
	)
}

function findNote(state: DiagramState, noteId: string): NoteDraft | undefined {
	return state.notes.find((note) => note.id === noteId)
}

function moveNote(state: DiagramState, noteId: string, point: Point) {
	const note = findNote(state, noteId)
	if (note) Object.assign(note, { x: point.x, y: point.y })
}

function setNoteText(state: DiagramState, noteId: string, text: string) {
	const note = findNote(state, noteId)
	if (note) note.text = text
}

function addNote(state: DiagramState, snapshot: NoteDraft) {
	if (!findNote(state, snapshot.id)) state.notes.push({ ...snapshot })
}

function removeNote(state: DiagramState, noteId: string) {
	const index = state.notes.findIndex((note) => note.id === noteId)
	if (index >= 0) state.notes.splice(index, 1)
}

function apply(state: DiagramState, op: DiagramOperation, forward: boolean) {
	switch (op.kind) {
		case 'tableMove':
			state.positions = {
				...state.positions,
				[op.tableName]: { ...(forward ? op.to : op.from) },
			}
			return
		case 'noteMove':
			moveNote(state, op.noteId, forward ? op.to : op.from)
			return
		case 'noteText':
			setNoteText(state, op.noteId, forward ? op.to : op.from)
			return
		case 'noteCreate':
		case 'noteDelete':
			if ((op.kind === 'noteCreate') === forward) addNote(state, op.snapshot)
			else removeNote(state, op.snapshot.id)
			return
		case 'layout':
			state.positions = clonePositions(forward ? op.to : op.from)
			return
	}
}

/** Folds `next` into `head` when both edit the same thing in a burst. */
function squash(head: DiagramOperation, next: DiagramOperation): boolean {
	if (head.kind !== next.kind) return false
	if (
		next.kind === 'tableMove' &&
		head.kind === 'tableMove' &&
		head.tableName === next.tableName
	) {
		head.to = next.to
		return true
	}
	if (
		next.kind === 'noteMove' &&
		head.kind === 'noteMove' &&
		head.noteId === next.noteId
	) {
		head.to = next.to
		return true
	}
	if (
		next.kind === 'noteText' &&
		head.kind === 'noteText' &&
		head.noteId === next.noteId
	) {
		head.to = next.to
		return true
	}
	return false
}

/**
 * The diagram's undo stack. The canvas saves whatever state results, so undo
 * and redo are saved like any other change.
 */
export class DiagramHistory {
	private operations: DiagramOperation[] = []
	private cursor = 0
	private lastPushAt = 0

	get canUndo(): boolean {
		return this.cursor > 0
	}

	get canRedo(): boolean {
		return this.cursor < this.operations.length
	}

	clear() {
		this.operations = []
		this.cursor = 0
	}

	/** Records an operation already applied to the state. */
	push(op: DiagramOperation, now = Date.now()) {
		this.operations.splice(this.cursor)
		const head = this.operations[this.cursor - 1]
		const recent = now - this.lastPushAt < SQUASH_WINDOW_MS
		this.lastPushAt = now
		if (head && recent && squash(head, op)) return
		this.operations.push(op)
		this.cursor += 1
	}

	undo(state: DiagramState): boolean {
		const op = this.operations[this.cursor - 1]
		if (!op) return false
		this.cursor -= 1
		apply(state, op, false)
		return true
	}

	redo(state: DiagramState): boolean {
		const op = this.operations[this.cursor]
		if (!op) return false
		apply(state, op, true)
		this.cursor += 1
		return true
	}
}
