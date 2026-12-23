import { isObject } from '../utils/values'
import {
	IsStagedObject,
	Schema,
} from '@antelopejs/interface-database/staged-query'
import { interpretQuery } from '../query/interpreter'
import { containsMutations, encodeStaged } from '../utils/stagedSerialization'
import type { SchemaSummary } from './useDatabaseSchemas'

/**
 * A staged query as the server takes it: a plain object whose `stages` list
 * what to run, tagged with the class of the staged object it came from.
 */
export type StagedQuery = {
	__cls?: string
	stages?: unknown[]
}

interface PreparedQuery {
	query: StagedQuery
	source: string
	hasMutations: boolean
}

interface SchemaDefLike {
	[tableName: string]: { fields: unknown; indexes: unknown }
}

function toSchemaDefinition(summary: SchemaSummary): SchemaDefLike {
	const def: SchemaDefLike = {}
	for (const table of summary.tables) {
		def[table.name] = {
			fields: table.fields ?? {},
			indexes: table.indexes ?? {},
		}
	}
	return def
}

function buildSchemasMap(summaries: SchemaSummary[]) {
	return new Map(
		summaries.map((summary) => [
			summary.id,
			Schema.get(summary.id) ??
				new Schema(summary.id, toSchemaDefinition(summary)),
		]),
	)
}

/** Whether a value is a staged query: a plain object, with its stages when it has any. */
function isStagedQuery(value: unknown): value is StagedQuery {
	return (
		isObject(value) &&
		!Array.isArray(value) &&
		(!('__cls' in value) || typeof value.__cls === 'string') &&
		(!('stages' in value) || Array.isArray(value.stages))
	)
}

const TRAILING_SEMICOLONS = /[;\s]+$/

export function prepareQueryPayload(
	editorText: string,
	summaries: SchemaSummary[],
): PreparedQuery {
	const trimmed = editorText.trim()
	if (!trimmed) {
		throw new Error('Query is empty')
	}

	const result = interpretQuery(
		editorText.replace(TRAILING_SEMICOLONS, ''),
		buildSchemasMap(summaries),
	)
	if (!IsStagedObject(result)) {
		throw new TypeError(
			'Query must evaluate to a staged object (e.g. schemas.<id>.instance().table("...").slice(0, 10))',
		)
	}

	const encoded = encodeStaged(result)
	if (!isStagedQuery(encoded)) {
		throw new TypeError('Failed to encode query')
	}

	return {
		query: encoded,
		source: trimmed,
		hasMutations: containsMutations(result),
	}
}
