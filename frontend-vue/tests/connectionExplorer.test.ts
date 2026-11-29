import { describe, expect, it, vi } from 'vitest'
import { useConnectionExplorerData } from '../app/build/source/connectionSource'
import type { SchemaExplorerSource } from '../app/build/source/explorerSource'
import {
	CONNECTIONS_URL,
	OWN,
	connectionsBackend,
	connectionsState,
} from './fixtures/connections'
import { isText } from '../app/build/utils/values'
import { BILLING, FLEET, FLEET_ROWS, wire } from './fixtures/fleetExplorer'
import {
	browserMount,
	inBrowser,
	isPropHandler,
	propText,
	type BackendAnswer,
	type BackendRead,
	type BrowserMount,
	type JsonValue,
	type MountProps,
	type MountValue,
} from './fixtures/serverRender'
import SchemaExplorer from '../app/components/SchemaExplorer.vue'

const SCHEMAS_URL = '/api/database/schemas'
const COLUMNS_URL = '/api/database/browse/columns'
const LIST_URL = '/api/database/browse/list'
const REFERENCES_URL = `${CONNECTIONS_URL}/warehouse/schemas/fleet/references`

const ROWS = new Map(
	Object.entries({ ...FLEET_ROWS, invoices: [{ id: 'i1', orderId: 1042 }] }),
)

function rowsOf(selection: JsonValue | undefined) {
	return (isText(selection) && ROWS.get(selection.replace('is:', ''))) || []
}

function others({ url, query }: BackendRead): BackendAnswer {
	const rows = rowsOf(query.filter_table)
	if (url === SCHEMAS_URL) return { schemas: wire([FLEET, BILLING]) }
	if (url === COLUMNS_URL)
		return {
			columns: Object.keys(rows[0] ?? {}),
			types: {},
			primaryKey: 'id',
		}
	if (url === LIST_URL)
		return { results: rows, total: rows.length, primaryKey: 'id' }
	if (url === REFERENCES_URL)
		return { tables: { orders: wire(FLEET.tables[1]?.relations ?? []) } }
	return {}
}

const WAREHOUSE_SOURCE = {
	kind: 'connection',
	connection: 'warehouse',
} satisfies SchemaExplorerSource

function mountConnection(props: Record<string, MountValue> = {}) {
	return browserMount(
		SchemaExplorer,
		connectionsBackend(connectionsState(OWN), { others }),
		{ source: WAREHOUSE_SOURCE, view: 'data', ...props },
	)
}

const readsOf = (page: BrowserMount, url: string) =>
	page.reads.filter((read) => read.url === url)

const isSchemaSelect = (props: MountProps) =>
	props['aria-label'] === 'dms_database.explorer.schema'

describe('schema explorer over a connection', () => {
	it('reads the schemas and the rows of the connection it names while the user browses another, which a read of the selection alone gets wrong', async () => {
		const page = mountConnection()
		await page.shown
		await vi.waitFor(() => expect(readsOf(page, LIST_URL)).toHaveLength(1))
		expect(readsOf(page, SCHEMAS_URL).map((read) => read.query)).toEqual([
			{ connection: 'warehouse' },
		])
		const selection = {
			connection: 'warehouse',
			filter_schema: 'is:fleet',
			filter_table: 'is:customers',
		}
		expect(readsOf(page, COLUMNS_URL)[0]?.query).toEqual(selection)
		expect(readsOf(page, LIST_URL)[0]?.query).toMatchObject({
			...selection,
			offset: 0,
			limit: 50,
		})
		expect(page.errors).toEqual([])
	})

	it('offers the choice of schema only when the connection has several, and opens the first table of the one picked', async () => {
		const update = vi.fn()
		const page = mountConnection({ 'onUpdate:table': update })
		await page.shown
		await vi.waitFor(() => expect(page.find(isSchemaSelect)).toBeDefined())
		expect(update).toHaveBeenCalledExactlyOnceWith('customers')
		update.mockClear()
		const pick = page.find(isSchemaSelect)?.['onUpdate:modelValue']
		expect(pick).toBeTypeOf('function')
		if (isPropHandler(pick)) pick('billing')
		expect(update).toHaveBeenCalledExactlyOnceWith('invoices')
		await vi.waitFor(() =>
			expect(
				readsOf(page, LIST_URL).map((read) => read.query.filter_schema),
			).toContain('is:billing'),
		)
	})

	it('follows a relation into another schema of the connection, which a follow within the schema shown cannot', async () => {
		const update = vi.fn()
		const page = mountConnection({ 'onUpdate:table': update })
		await page.shown
		await vi.waitFor(() => expect(page.find(isSchemaSelect)).toBeDefined())
		expect(update).toHaveBeenCalledExactlyOnceWith('customers')
		update.mockClear()
		const pick = page.find(isSchemaSelect)?.['onUpdate:modelValue']
		if (isPropHandler(pick)) pick('billing')
		await vi.waitFor(() => expect(page.text()).toContain('i1'))
		const follow = page.find((props) =>
			propText(props.title).startsWith('dms_database.data.grid.open_related'),
		)?.onClick
		expect(follow).toBeTypeOf('function')
		if (isPropHandler(follow)) follow({ stopPropagation: () => undefined })
		expect(update.mock.calls).toEqual([['invoices'], ['orders']])
		await vi.waitFor(() =>
			expect(
				readsOf(page, LIST_URL).map((read) => read.query.filter_table),
			).toContain('is:orders'),
		)
		expect(
			readsOf(page, LIST_URL).map((read) => read.query.filter_schema),
		).toContain('is:fleet')
	})
})

describe('the relations a connection explorer draws', () => {
	function sourceOf(connection: string) {
		return inBrowser(
			() =>
				useConnectionExplorerData(() => ({ kind: 'connection', connection })),
			connectionsBackend(
				connectionsState({ ...OWN, id: 'own' }, { selected: 'own' }),
				{ others },
			),
		)
	}

	it("reads an external connection's foreign keys from its catalog", async () => {
		const context = sourceOf('warehouse')
		expect(await context.value.readRelations('fleet')).toEqual({
			orders: FLEET.tables[1]?.relations,
		})
		expect(context.reads.map((read) => read.url)).toContain(REFERENCES_URL)
	})

	it("declares no foreign keys of its own for the project's database, which has none to read", async () => {
		const context = sourceOf('own')
		expect(await context.value.readRelations('fleet')).toBeNull()
		expect(context.reads.map((read) => read.url)).not.toContain(REFERENCES_URL)
	})
})
