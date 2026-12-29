import { expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import {
	answerConfirmations,
	browserMount,
	callHandler,
	confirmations,
	drawers,
	serverRender,
	propText,
	type Backend,
	type BackendAnswer,
	type BackendRead,
	type MountValue,
} from './fixtures/serverRender'
import {
	CONNECTIONS_URL,
	OWN,
	connectionsBackend,
	connectionsState,
} from './fixtures/connections'
import DataBrowser from '../app/components/DataBrowser.vue'
import DataGrid from '../app/components/DataGrid.vue'
import DataGridEmpty from '../app/build/components/DataGridEmpty.vue'
import DataGridFooter from '../app/build/components/DataGridFooter.vue'

const TAB = {
	id: 'shop::__DEFAULT__::orders',
	schema: 'shop',
	instance: '__DEFAULT__',
	table: 'orders',
}

function rows({ url }: BackendRead): BackendAnswer {
	if (url === '/api/database/browse/list')
		return {
			results: [{ _id: '1', total: 5 }],
			total: 1,
			primaryKey: '_id',
		}
	if (url === '/api/database/browse/columns')
		return {
			columns: ['_id', 'total', 'constructor'],
			types: { _id: 'string', total: 'number', constructor: 'string' },
			primaryKey: '_id',
		}
	return { items: [] }
}

async function openGrid(backend: Backend = rows) {
	const page = browserMount(DataGrid, backend, { tab: TAB })
	await page.shown
	const cell = (position: string) =>
		page.find((props) => props['data-cell'] === position)
	await vi.waitFor(() => expect(cell('0:1')).toBeDefined())
	await vi.waitFor(() =>
		expect(page.reads.map((read) => read.url)).toContain(CONNECTIONS_URL),
	)
	await new Promise((resolve) => setTimeout(resolve, 0))
	return { page, cell }
}

it('leaves Enter to a button of the grid, such as a column sort, and opens the focused cell on Enter on the grid itself', async () => {
	const { page, cell } = await openGrid()
	callHandler(cell('0:1'), 'onClick')
	const scroller = page.find(
		(props) => 'onKeydown' in props && propText(props.tabindex) === '0',
	)
	const grid = { name: 'grid' }
	const prevented = vi.fn()
	const enter = (target: MountValue) => ({
		key: 'Enter',
		target,
		currentTarget: grid,
		preventDefault: () => {
			prevented()
		},
	})
	const editor = () =>
		page.find((props) => propText(props['aria-label']).includes('edit_cell'))
	callHandler(scroller, 'onKeydown', enter({ name: 'sort button' }))
	await new Promise((resolve) => setTimeout(resolve, 0))
	expect(prevented).not.toHaveBeenCalled()
	expect(editor()).toBeUndefined()
	callHandler(scroller, 'onKeydown', enter(grid))
	await vi.waitFor(() => expect(editor()).toBeDefined())
})

it('shows a cell the row does not hold as empty when its column is named like a member of every object', async () => {
	const { page } = await openGrid()
	expect(page.text()).not.toContain('native code')
})

it.each([false, true])(
	'hints at another instance only where every instance can be searched, and counts no searched row, as the total is the 0 matches (no other instance: %s)',
	async (readOnly) => {
		const { html } = await serverRender(DataGridEmpty, {
			table: 'orders',
			loadError: null,
			loading: false,
			empty: true,
			hasRefinements: true,
			readOnly,
		})
		expect(html).toContain('dms_database.data.empty.no_match_title')
		expect(/description="([^"]*)"/.exec(html)?.[1]).toBe(
			readOnly ? undefined : 'dms_database.data.empty.no_match_elsewhere',
		)
	},
)

it('shows the row as stored in the drawer it was saved from, not the values it was opened with', async () => {
	const { page, cell } = await openGrid((read) =>
		read.url === '/api/database/browse/edit'
			? { _id: '1', total: 7 }
			: rows(read),
	)
	callHandler(cell('0:1'), 'onClick')
	callHandler(
		page.find((props) =>
			propText(props['aria-label']).includes('dms_database.data.grid.open_row'),
		),
		'onClick',
	)
	const shown = () => drawers.at(-1)?.componentOptions
	expect(shown()?.row).toMatchObject({ total: 5 })
	shown()?.onStage?.('1', 'total', 7)
	answerConfirmations(true)
	await shown()?.onReview?.()
	await confirmations.at(-1)?.onConfirm?.()
	expect(shown()?.row).toEqual({ _id: '1', total: 7 })
})

it('shows row range and resets page to zero when page size changes in the grid footer', async () => {
	const pages: number[] = []
	const sizes: number[] = []
	const page = browserMount(DataGridFooter, rows, {
		total: 250,
		page: 2,
		pageSize: 50,
		'onUpdate:page': (value: MountValue) => pages.push(Number(value)),
		'onUpdate:pageSize': (value: MountValue) => sizes.push(Number(value)),
	})
	await page.shown
	expect(page.text()).toContain('101–150')
	expect(page.text()).toContain('dms_database.data.grid.rows 250')
	const select = page.find((props) => 'items' in props && props.size === 'xs')
	callHandler(select, 'onUpdate:modelValue', 100)
	expect(sizes).toEqual([100])
	expect(pages).toEqual([0])

	const empty = await serverRender(DataGridFooter, {
		total: 0,
		page: 0,
		pageSize: 50,
	})
	expect(empty.html).toContain('0–0')
})

it('shows the relative opened time for recent tables in the empty state', async () => {
	const recent = JSON.stringify([
		{
			schema: 'shop',
			instance: '__DEFAULT__',
			table: 'orders',
			openedAt: new Date(Date.now() - 3 * 60_000).toISOString(),
		},
	])
	vi.stubGlobal('window', {
		addEventListener: vi.fn(),
		removeEventListener: vi.fn(),
		location: {
			origin: 'http://localhost',
			href: 'http://localhost/modules/database/data',
			pathname: '/modules/database/data',
		},
		localStorage: { getItem: () => recent, setItem: vi.fn() },
		sessionStorage: {
			getItem: () => null,
			setItem: vi.fn(),
			removeItem: vi.fn(),
		},
	})
	try {
		const EmptyStateStub = defineComponent({
			setup:
				(_, { slots }) =>
				() =>
					h('div', { 'data-stub': 'DmsEmptyState' }, [
						slots.default?.(),
						slots.actions?.(),
					]),
		})
		const page = browserMount(
			DataBrowser,
			connectionsBackend(connectionsState(OWN), { others: () => [] }),
			{},
			{ components: { DmsEmptyState: EmptyStateStub } },
		)
		await page.shown
		await new Promise((resolve) => setTimeout(resolve, 0))
		expect(page.text()).toContain('shop.orders')
		expect(page.text()).toContain('3 minutes ago')
	} finally {
		vi.stubGlobal('window', undefined)
	}
})
