import {
	CROSS_INSTANCE,
	Datum,
	IsStagedObject,
	Query,
	type QueryStage,
	Schema,
	SchemaInstance,
	Selection,
	SingleSelection,
	type StagedObject,
	Stream,
	Table,
	ValueProxy,
} from '@antelopejs/interface-database/staged-query'
import { type CellValue, isRecord, isScalar } from './values'

type EncodedStage = {
	stage: string
	options?: CellValue
	args: CellValue[]
}

type StagedCtor = new (...args: never[]) => object

const STAGED_CLASSES = new Map<string, StagedCtor>([
	['Schema', Schema],
	['SchemaInstance', SchemaInstance],
	['Table', Table],
	['Selection', Selection],
	['SingleSelection', SingleSelection],
	['Stream', Stream],
	['Datum', Datum],
	['Query', Query],
	['ValueProxy', ValueProxy],
])

function classNameOf(node: StagedObject): string | undefined {
	for (const [name, ctor] of STAGED_CLASSES) {
		if (node instanceof ctor) return name
	}
	return undefined
}

function isCrossInstance(value: unknown): value is typeof CROSS_INSTANCE {
	return value === CROSS_INSTANCE
}

/** The symbol CROSS_INSTANCE, which JSON drops, travels as this sentinel, which the server turns back into the symbol. */
export const CROSS_INSTANCE_SENTINEL = '__CROSS_INSTANCE__'

function encodeStage({ stage, options, args }: QueryStage): EncodedStage {
	const encoded: EncodedStage = { stage, args: args.map(encodeStaged) }
	if (options !== undefined) encoded.options = encodeStaged(options)
	return encoded
}

/** A staged query as JSON: its classes by name with their stages, anything else as the plain data it holds. */
export function encodeStaged(node: unknown): CellValue {
	if (isCrossInstance(node)) return CROSS_INSTANCE_SENTINEL
	if (isScalar(node)) return node
	if (Array.isArray(node)) return node.map(encodeStaged)
	if (IsStagedObject(node)) {
		const cls = classNameOf(node)
		if (cls) {
			return { __cls: cls, stages: node.build().map(encodeStage) }
		}
	}
	if (isRecord(node)) {
		const out: { [key: string]: CellValue } = {}
		for (const [key, value] of Object.entries(node)) {
			out[key] = encodeStaged(value)
		}
		return out
	}
	return undefined
}

const MUTATING_STAGES = new Set(['insert', 'update', 'replace', 'delete'])

function containsMutationsIn(node: unknown, seen: Set<object>): boolean {
	if (isRecord(node)) {
		if (seen.has(node)) return false
		seen.add(node)
		if (IsStagedObject(node)) {
			return node
				.build()
				.some(
					({ stage, options, args }) =>
						MUTATING_STAGES.has(stage) ||
						containsMutationsIn(options, seen) ||
						containsMutationsIn(args, seen),
				)
		}
		if (Array.isArray(node)) {
			const items: unknown[] = node
			return items.some((item) => containsMutationsIn(item, seen))
		}
		return Object.values(node).some((value) => containsMutationsIn(value, seen))
	}
	return false
}

/** Whether a staged query writes: one of its stages, or of the queries it takes, inserts, updates, replaces or deletes. */
export function containsMutations(root: unknown): boolean {
	return IsStagedObject(root) && containsMutationsIn(root, new Set())
}
