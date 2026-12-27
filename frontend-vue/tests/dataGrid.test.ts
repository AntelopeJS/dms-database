import { expect, it, vi } from 'vitest'
import {
	browserMount,
	callHandler,
	serverRender,
	propText,
	type BackendAnswer,
	type BackendRead,
	type MountValue,
} from './fixtures/serverRender'
import { CONNECTIONS_URL } from './fixtures/connections'
import DataGrid from '../app/components/DataGrid.vue'
import DataGridEmpty from '../app/build/components/DataGridEmpty.vue'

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

async function openGrid() {
	const page = browserMount(DataGrid, rows, { tab: TAB })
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
