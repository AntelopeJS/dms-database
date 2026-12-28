import { describe, expect, it, vi } from 'vitest'
import {
	browserMount,
	callHandler,
	propText,
	type BackendRead,
	type BrowserMount,
	type MountProps,
	type MountValue,
} from './fixtures/serverRender'
import { CROSS_INSTANCE_VALUE } from '../app/build/composables/browserInstance'
import RowDrawer from '../app/components/RowDrawer.vue'

const TAB = {
	id: 't',
	schema: 'shop',
	table: 'customers',
	instance: '__DEFAULT__',
}

const relation = (fromField: string, toField: string, many: boolean) => ({
	fromField,
	toSchema: 'shop',
	toTable: 'tags',
	toField,
	many,
})

const reference = (field: string, toField: string, many: boolean) => ({
	schema: 'shop',
	table: 'orders',
	field,
	toField,
	many,
	count: 1,
})

const column = (name: string, type: string) => ({
	name,
	type,
	isPrimaryKey: name === '_id',
})

function openDrawer(
	onStage: (...args: MountValue[]) => void = () => undefined,
	at: { instance?: string; row?: Record<string, MountValue> } = {},
) {
	return browserMount(
		RowDrawer,
		({ url }: BackendRead) => ({
			items: url.endsWith('/references')
				? [
						reference('customer_code', 'code', false),
						reference('customer_ids', '_id', true),
					]
				: [],
		}),
		{
			tab: { ...TAB, instance: at.instance ?? TAB.instance },
			rowId: 'c1',
			row: { _id: 'c1', code: 'ACME', tag: 'vip', tags: ['a', 'b'], ...at.row },
			columns: [
				column('_id', 'string'),
				column('code', 'string'),
				column('tag', 'string'),
				column('tags', 'array'),
			],
			table: {
				name: 'customers',
				fields: {},
				indexes: {},
				relations: [
					relation('tag', 'slug', false),
					relation('tags', '_id', true),
				],
			},
			readOnly: false,
			showReferences: true,
			onStage,
			onReview: () => undefined,
		},
	)
}

/** A parameter of each link shown, null for a link without it. */
function linkParams(page: BrowserMount, name: string): (string | null)[] {
	const values: (string | null)[] = []
	page.find((props) => {
		const to = propText(props.to)
		if (to.startsWith('/modules/'))
			values.push(new URLSearchParams(to.split('?')[1]).get(name))
		return false
	})
	return values
}

/** The table filter each link shown carries, null for a link to the whole table. */
const linkFilters = (page: BrowserMount) => linkParams(page, 'match')

describe('the links of a row', () => {
	it('filters a relation on the value it holds, and opens the whole table for a list of keys, which no filter compares', async () => {
		const page = openDrawer()
		await page.shown
		expect(linkFilters(page)).toEqual(['slug:vip', null])
	})

	it('filters the rows pointing here on the column they point at, not on the row id', async () => {
		const page = openDrawer()
		await page.shown
		const tabs = page.find((props) =>
			propText(props.items).includes('"references"'),
		)
		callHandler(tabs, 'onUpdate:modelValue', 'references')
		await vi.waitFor(() => expect(linkFilters(page)).toHaveLength(2))
		expect(linkFilters(page)).toEqual(['customer_code:ACME', null])
	})
})

it.each([
	{ instance: CROSS_INSTANCE_VALUE, row: { _instance: 'eu' }, opened: 'eu' },
	{ instance: CROSS_INSTANCE_VALUE, row: { _instance: null }, opened: null },
	{ instance: CROSS_INSTANCE_VALUE, row: {}, opened: null },
	{ instance: 'us', row: {}, opened: 'us' },
	{ instance: TAB.instance, row: {}, opened: null },
])(
	'links a row of $instance ($row) to the instance $opened it lives in, as the linked row does',
	async ({ instance, row, opened }) => {
		const page = openDrawer(undefined, { instance, row })
		await page.shown
		expect(linkParams(page, 'instance')).toEqual([opened, opened])
	},
)

describe('the JSON field of a row', () => {
	const INVALID = 'dms_database.data.row.invalid_json'
	const field = (page: BrowserMount) =>
		page.find(
			(props) =>
				propText(props.id).endsWith('-tags') && 'onUpdate:modelValue' in props,
		)
	const type = async (page: BrowserMount, text: string) => {
		await page.shown
		callHandler(field(page), 'onUpdate:modelValue', text)
		callHandler(field(page), 'onBlur')
		await Promise.resolve()
	}

	it('drops the error of a draft that emptying the cell discards', async () => {
		const page = openDrawer()
		await type(page, '[')
		await vi.waitFor(() => expect(page.text()).toContain(INVALID))
		let clear: MountProps | undefined
		page.find((props) => {
			if (propText(props['aria-label']).endsWith('set_null')) clear = props
			return false
		})
		callHandler(clear, 'onClick')
		await vi.waitFor(() => expect(page.text()).not.toContain(INVALID))
	})

	it('refuses a scalar over an object or a list, as the JSON editor of the grid does', async () => {
		const staged = vi.fn()
		const page = openDrawer(staged)
		await type(page, '5')
		expect(staged).not.toHaveBeenCalled()
		await vi.waitFor(() =>
			expect(page.text()).toContain('dms_database.data.json.not_structured'),
		)
	})
})
