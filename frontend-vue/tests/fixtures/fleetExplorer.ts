import type {
	RelationDeclaration,
	SchemaSummary,
} from '../../app/build/composables/useDatabaseSchemas'
import type { StaticExplorerSource } from '../../app/build/source/explorerSource'
import { isCellValue } from '../../app/build/utils/values'
import type { JsonValue } from './serverRender'

type Wired =
	SchemaSummary | SchemaSummary[] | RelationDeclaration[] | StaticExplorerSource

function isJson(value: unknown): value is JsonValue {
	return value !== undefined && isCellValue(value)
}

/** A fixture as it travels in a request, an answer or a mount's props: plain JSON data. */
export function wire(value: Wired): JsonValue {
	const parsed: unknown = JSON.parse(JSON.stringify(value))
	if (!isJson(parsed)) throw new Error('the fixture is not JSON data')
	return parsed
}

/** A schema of two tables, the orders pointing at their customer. */
export const FLEET: SchemaSummary = {
	id: 'fleet',
	options: {},
	tables: [
		{
			name: 'customers',
			fields: { id: { kind: 'string' }, name: { kind: 'string' } },
			indexes: {},
			relations: [],
		},
		{
			name: 'orders',
			fields: {
				id: { kind: 'number' },
				customerId: { kind: 'string' },
				total: { kind: 'number' },
			},
			indexes: {},
			relations: [
				{
					fromField: 'customerId',
					toSchema: 'fleet',
					toTable: 'customers',
					toField: 'id',
					many: false,
				},
			],
		},
	],
	stats: { tableCount: 2, elementCount: 4, instanceCount: 0 },
	instances: [],
}

/** A second schema, its invoices pointing at the orders of the first. */
export const BILLING: SchemaSummary = {
	id: 'billing',
	options: {},
	tables: [
		{
			name: 'invoices',
			fields: { id: { kind: 'string' }, orderId: { kind: 'number' } },
			indexes: {},
			relations: [
				{
					fromField: 'orderId',
					toSchema: 'fleet',
					toTable: 'orders',
					toField: 'id',
					many: false,
				},
			],
		},
	],
	stats: { tableCount: 1, elementCount: 1, instanceCount: 0 },
	instances: [],
}

export const FLEET_ROWS = {
	customers: [
		{ id: 'c1', name: 'Durand SA' },
		{ id: 'c2', name: 'Martin & Co' },
	],
	orders: [
		{ id: 1042, customerId: 'c1', total: 1240 },
		{ id: 1047, customerId: 'c2', total: 860 },
	],
}

export const FLEET_SOURCE: StaticExplorerSource = {
	kind: 'static',
	schema: FLEET,
	rows: FLEET_ROWS,
}
