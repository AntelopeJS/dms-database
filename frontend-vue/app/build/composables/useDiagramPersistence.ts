export interface DiagramPosition {
	x: number
	y: number
}

export type DiagramPositions = Record<string, DiagramPosition>

export interface DiagramNote {
	id: string
	schemaName: string
	text: string
	x: number
	y: number
	width: number
	height: number
	color: string | null
	createdAt: string
	updatedAt: string
}

export interface DiagramNoteCreate {
	schemaName: string
	text: string
	x: number
	y: number
	width: number
	height: number
	color?: string
}

export type DiagramNoteUpdate = Partial<
	Pick<DiagramNote, 'text' | 'x' | 'y' | 'width' | 'height' | 'color'>
>

/** A schema's diagram as stored: its layout and its notes. */
export interface StoredDiagram {
	positions: DiagramPositions
	notes: DiagramNote[]
}

const BASE = '/api/database/diagram'

/**
 * A request that hangs fails after this, so the canvas shows the error and
 * its "Try again" instead of "Saving…" forever.
 */
const REQUEST_TIMEOUT_MS = 15_000

/**
 * Reads and writes the stored diagrams.
 *
 * @param connection The database this page loaded with: a write names it,
 * and the server refuses it once another tab selected another database.
 */
export function useDiagramPersistence(connection: () => string | undefined) {
	const { $authFetch } = useAuthFetch()
	const written = () => ({ connection: connection() })

	async function readDiagram(schema: string): Promise<StoredDiagram> {
		const [layout, notes] = await Promise.all([
			$authFetch<{ positions: DiagramPositions }>(
				`${BASE}/layout/${encodeURIComponent(schema)}`,
				{ timeout: REQUEST_TIMEOUT_MS },
			),
			$authFetch<{ items: DiagramNote[] }>(`${BASE}/notes`, {
				query: { schema },
				timeout: REQUEST_TIMEOUT_MS,
			}),
		])
		return {
			positions: layout.positions ?? {},
			notes: notes.items ?? [],
		}
	}

	async function saveLayout(
		schema: string,
		positions: DiagramPositions,
	): Promise<void> {
		await $authFetch<{ success: boolean }>(
			`${BASE}/layout/${encodeURIComponent(schema)}`,
			{
				method: 'PUT',
				query: written(),
				body: { positions },
				timeout: REQUEST_TIMEOUT_MS,
			},
		)
	}

	async function createNote(payload: DiagramNoteCreate): Promise<DiagramNote> {
		return $authFetch<DiagramNote>(`${BASE}/notes`, {
			method: 'POST',
			query: written(),
			body: payload,
			timeout: REQUEST_TIMEOUT_MS,
		})
	}

	async function updateNote(
		id: string,
		patch: DiagramNoteUpdate,
	): Promise<DiagramNote> {
		return $authFetch<DiagramNote>(`${BASE}/notes/${encodeURIComponent(id)}`, {
			method: 'PUT',
			query: written(),
			body: patch,
			timeout: REQUEST_TIMEOUT_MS,
		})
	}

	async function deleteNote(id: string): Promise<void> {
		await $authFetch<{ success: boolean }>(
			`${BASE}/notes/${encodeURIComponent(id)}`,
			{ method: 'DELETE', query: written(), timeout: REQUEST_TIMEOUT_MS },
		)
	}

	return {
		readDiagram,
		saveLayout,
		createNote,
		updateNote,
		deleteNote,
	}
}
