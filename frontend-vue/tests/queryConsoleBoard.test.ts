import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import {
	browserMount,
	callHandler,
	propText,
	type BackendAnswer,
	type BackendRead,
	type BrowserMount,
} from './fixtures/serverRender'
import QueryConsole from '../app/components/QueryConsole.vue'

const REMOVED_SCHEMA_QUERY = {
	id: 'q1',
	userId: 'me',
	name: 'Late orders',
	description: '',
	query: {},
	source: 'schemas.gone.instance().table("orders").count()',
	language: 'aql',
	shared: false,
	createdAt: '2026-10-14T08:00:00.000Z',
	updatedAt: '2026-10-14T08:00:00.000Z',
}

function library({ url, query }: BackendRead): BackendAnswer {
	if (url === '/api/database/schemas')
		return {
			schemas: [
				{
					id: 'shop',
					options: {},
					tables: [{ name: 'orders', fields: {}, indexes: {}, relations: [] }],
					stats: { tableCount: 1, elementCount: 0, instanceCount: 0 },
					instances: [],
				},
			],
		}
	if (url === '/api/database/query/saved' && query.scope === 'me')
		return { items: [REMOVED_SCHEMA_QUERY] }
	return { items: [] }
}

/** A dialog that shows its body while open, as `UModal` does. */
const Dialog = defineComponent({
	props: { open: Boolean },
	setup:
		(props, { slots }) =>
		() =>
			h('dialog', props.open ? slots.body?.() : []),
})

async function showSaved(page: BrowserMount) {
	await page.shown
	const tabs = page.find((props) => propText(props.items).includes('"saved"'))
	callHandler(tabs, 'onUpdate:modelValue', 'saved')
	await vi.waitFor(() => expect(page.text()).toContain('Late orders'))
}

const savedRow = (page: BrowserMount) =>
	page.find((props) => propText(props.class).includes('group/saved'))

describe('saving over the open saved query', () => {
	it('says why a query that cannot be sent was not saved, which an error kept in a closed dialog never shows', async () => {
		const page = browserMount(
			QueryConsole,
			library,
			{},
			{
				components: { UModal: Dialog },
			},
		)
		await showSaved(page)
		callHandler(savedRow(page), 'onClick')
		const save = () =>
			page.find((props) => props.icon === 'i-ph-floppy-disk' && !props.disabled)
		await vi.waitFor(() => expect(save()).toBeDefined())
		callHandler(save(), 'onClick')
		await vi.waitFor(() =>
			expect(page.text()).toContain(
				'dms_database.query.errors.unknown_schema gone',
			),
		)
		expect(page.reads.some((read) => read.method === 'PUT')).toBe(false)
	})
})
