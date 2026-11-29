import { describe, expect, it, vi } from 'vitest'
import { reactive, ref } from 'vue'
import type { GridState } from '../app/build/composables/useDataBrowserGrid'
import type { BrowserTab } from '../app/build/composables/useDataBrowserTabs'
import {
	type ExplorerHost,
	explorerScope,
	readOnlyDiagramSource,
	readOnlyGridSource,
} from '../app/build/source/explorerSource'
import { staticExplorerData } from '../app/build/source/staticSource'
import { FLEET, FLEET_SOURCE } from './fixtures/fleetExplorer'
import { inBrowser } from './fixtures/serverRender'

const TAB: BrowserTab = {
	id: 'orders-tab',
	schema: 'fleet',
	instance: '__DEFAULT__',
	table: 'orders',
}

function gridState(overrides: Partial<GridState> = {}): GridState {
	return reactive({
		page: 0,
		pageSize: 50,
		sortKey: null,
		sortDirection: 'asc',
		search: '',
		filters: {},
		columnWidths: {},
		...overrides,
	})
}

function hostOf(open = vi.fn(), asked: string | null = null) {
	const data = staticExplorerData(() => FLEET_SOURCE)
	const host: ExplorerHost = {
		schemas: data.schemas,
		loading: data.loading,
		schemaId: ref(FLEET.id),
		table: ref(asked),
		open,
	}
	return { data, host }
}

describe('read-only diagram source of a static explorer', () => {
	it('draws the schema it was given and keeps nothing, which a source with a store would write layouts to', () => {
		const { data, host } = hostOf()
		const diagram = readOnlyDiagramSource(host, data.readRelations)
		expect(diagram.store).toBeNull()
		expect(diagram.schemas.value).toEqual([FLEET])
		expect(diagram.loading.value).toBe(false)
		expect(diagram.schemaId.value).toBe('fleet')
		expect(diagram.schemaPicker).toBe(false)
	})

	it('makes no backend request, which the live source makes to read the schemas, the relations and the stored layout', async () => {
		const context = inBrowser(
			() => {
				const { data, host } = hostOf()
				const diagram = readOnlyDiagramSource(host, data.readRelations)
				const grid = readOnlyGridSource(host, data.read)
				const read = grid.read(() => TAB, gridState())
				return { diagram, read }
			},
			() => ({}),
		)
		const { diagram, read } = context.value
		expect(await diagram.readRelations('fleet')).toBeNull()
		expect(read.list.value?.total).toBe(2)
		expect(context.reads).toEqual([])
	})

	it('asks for the table the explorer shows when the schema has it, which a start table taken blindly would fail to find', () => {
		const known = readOnlyDiagramSource(hostOf(vi.fn(), 'orders').host, () =>
			Promise.resolve(null),
		)
		expect(known.startTable(FLEET)).toBe('orders')
		const unknown = readOnlyDiagramSource(hostOf(vi.fn(), 'ghosts').host, () =>
			Promise.resolve(null),
		)
		expect(unknown.startTable(FLEET)).toBeNull()
		const none = readOnlyDiagramSource(hostOf().host, () =>
			Promise.resolve(null),
		)
		expect(none.startTable(FLEET)).toBeNull()
	})

	it('reports a table selected on the board as a table of the schema shown, and a stub as a table of its own schema', () => {
		const open = vi.fn()
		const { data, host } = hostOf(open)
		const diagram = readOnlyDiagramSource(host, data.readRelations)
		diagram.selectTable?.('orders')
		diagram.openSchema('billing', 'invoices')
		expect(open.mock.calls).toEqual([
			['fleet', 'orders'],
			['billing', 'invoices'],
		])
	})
})

describe('read-only grid source of a static explorer', () => {
	it('allows nothing but reading, which the live access gives a project database', () => {
		const { data, host } = hostOf()
		const access = readOnlyGridSource(host, data.read).access(() => TAB)
		expect({
			crossInstance: access.crossInstance.value,
			readOnly: access.readOnly.value,
			showReferences: access.showReferences.value,
			canOpenQuery: access.canOpenQuery.value,
			canSearchAllInstances: access.canSearchAllInstances.value,
		}).toEqual({
			crossInstance: false,
			readOnly: true,
			showReferences: false,
			canOpenQuery: false,
			canSearchAllInstances: false,
		})
	})

	it('saves nothing: a review settles at once with no write, which the live save would send to the edit route', async () => {
		const { data, host } = hostOf()
		const save = readOnlyGridSource(host, data.read).save({
			tab: () => TAB,
			onWritten: vi.fn(),
			onSaved: vi.fn(),
		})
		await save.review()
		await save.undo()
		expect(save.saving.value).toBe(false)
		expect(save.notice.value).toBeNull()
	})

	it('follows a relation by opening the table it points at, in the schema it points at', () => {
		const open = vi.fn()
		const { data, host } = hostOf(open)
		const relation = FLEET.tables[1]?.relations[0]
		if (!relation) throw new Error('the fixture has a relation')
		readOnlyGridSource(host, data.read).followRelation?.(relation)
		expect(open).toHaveBeenCalledWith('fleet', 'customers')
	})

	it('reads the columns and the page the grid state asks for, and follows the state as it changes', () => {
		const { data, host } = hostOf()
		const state = gridState({ pageSize: 1 })
		const read = readOnlyGridSource(host, data.read).read(() => TAB, state)
		expect(read.columns.value?.columns).toEqual(['id', 'customerId', 'total'])
		expect(read.columns.value?.primaryKey).toBe('id')
		expect(read.list.value?.results.map((row) => row.id)).toEqual([1042])
		state.page = 1
		expect(read.list.value?.results.map((row) => row.id)).toEqual([1047])
		state.search = 'nothing'
		expect(read.list.value).toMatchObject({ results: [], total: 0 })
	})

	it('reads the rows of the tab, and a table without rows reads as empty', () => {
		const { data, host } = hostOf()
		const grid = readOnlyGridSource(host, data.read)
		const other = grid.read(() => ({ ...TAB, table: 'customers' }), gridState())
		expect(other.list.value?.results.map((row) => row.name)).toEqual([
			'Durand SA',
			'Martin & Co',
		])
		const none = grid.read(() => ({ ...TAB, table: 'ghosts' }), gridState())
		expect(none.list.value).toMatchObject({ results: [], total: 0 })
	})
})

describe('explorer scope', () => {
	it('tells two connections apart, which a scope keyed by the source kind alone would merge', () => {
		const erp = explorerScope({ kind: 'connection', connection: 'erp' })
		expect(explorerScope({ kind: 'connection', connection: 'crm' })).not.toBe(
			erp,
		)
		expect(explorerScope({ kind: 'connection', connection: 'erp' })).toBe(erp)
		expect(explorerScope(FLEET_SOURCE)).not.toBe(erp)
	})
})
