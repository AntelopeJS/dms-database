import type { SchemaSummary } from '../../app/build/composables/useDatabaseSchemas'
import type { GraphInput } from '../../app/build/diagram/graphModel'

/** Default graph input for `schema` with empty layout, notes and no-op callbacks. */
export function graphInput(
	schema: SchemaSummary,
	overrides: Partial<GraphInput> = {},
): GraphInput {
	return {
		schema,
		positions: {},
		notes: [],
		selectedId: null,
		focusIds: null,
		noteHandlers: {
			onTextChange: () => undefined,
			onDelete: () => undefined,
			onEditEnd: () => undefined,
		},
		onOpenSchema: () => undefined,
		routing: new Map(),
		...overrides,
	}
}
