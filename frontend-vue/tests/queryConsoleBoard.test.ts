import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import {
	browserMount,
	confirmations,
	callHandler,
	propText,
	serverRender,
	type BackendAnswer,
	type BackendRead,
	type BrowserMount,
	type MountValue,
} from './fixtures/serverRender'
import QueryBuilderPanel from '../app/components/QueryBuilderPanel.vue'
import QueryConsole from '../app/components/QueryConsole.vue'
import QueryLibrary from '../app/components/QueryLibrary.vue'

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

const INSERT_QUERY = {
	...REMOVED_SCHEMA_QUERY,
	source: 'schemas.shop.instance().table("orders").insert([{ _id: "a" }])',
}
const COUNT_QUERY = {
	...REMOVED_SCHEMA_QUERY,
	source: 'schemas.shop.instance().table("orders").count()',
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

const labelled = (page: BrowserMount, key: string) =>
	page.find((props) =>
		[props.label, props['aria-label']].some((text) =>
			propText(text).endsWith(key),
		),
	)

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

describe('a run of a write', () => {
	it('asks once, and again only after an answer, when it is started twice while the rows it changes are counted', async () => {
		let answerDryRun!: (answer: BackendAnswer) => void
		const page = browserMount(QueryConsole, (read) => {
			if (read.url.endsWith('/query/saved') && read.query.scope === 'me')
				return { items: [INSERT_QUERY] }
			if (read.url.endsWith('/query/dry-run'))
				return new Promise((resolve) => (answerDryRun = resolve))
			return library(read)
		})
		await showSaved(page)
		callHandler(savedRow(page), 'onClick')
		const editor = () =>
			page.find((props) => props.icon === 'i-ph-play' && !props.disabled)
		await vi.waitFor(() => expect(editor()).toBeDefined())
		const button = editor()
		callHandler(button, 'onClick')
		callHandler(button, 'onClick')
		const dryRuns = () =>
			page.reads.filter((read) => read.url.endsWith('/query/dry-run'))
		await vi.waitFor(() => expect(dryRuns()).not.toHaveLength(0))
		answerDryRun({
			operation: 'insert',
			schema: 'shop',
			table: 'orders',
			rows: 1,
		})
		await vi.waitFor(() => expect(confirmations).not.toHaveLength(0))
		expect(dryRuns()).toHaveLength(1)
		await vi.waitFor(() => expect(editor()).toBeDefined())
		callHandler(editor(), 'onClick')
		await vi.waitFor(() => expect(dryRuns()).toHaveLength(2))
	})
})

describe('a run the server refuses', () => {
	async function failedRun(saved: typeof REMOVED_SCHEMA_QUERY) {
		const page = browserMount(QueryConsole, (read) => {
			if (read.url.endsWith('/query/saved') && read.query.scope === 'me')
				return { items: [saved] }
			if (read.url.endsWith('/query/dry-run'))
				return { operation: 'insert', schema: 'shop', table: 'orders', rows: 1 }
			if (read.url.endsWith('/query/execute'))
				throw Object.assign(new Error('Bad request'), {
					statusCode: 400,
					data: { message: 'Duplicate key', durationMs: 3 },
				})
			return library(read)
		})
		await showSaved(page)
		callHandler(savedRow(page), 'onClick')
		const run = () =>
			page.find(
				(props) => props.icon === 'i-ph-play' && props.disabled === false,
			)
		await vi.waitFor(() => expect(run()).toBeDefined())
		callHandler(run(), 'onClick')
		return page
	}

	it('says that nothing was changed after a read', async () => {
		const page = await failedRun(COUNT_QUERY)
		await vi.waitFor(() =>
			expect(page.text()).toContain(
				'dms_database.query.result.failed_detail 3',
			),
		)
	})

	it('does not say so after a write, whose first rows a database keeps when a later one fails', async () => {
		const page = await failedRun(INSERT_QUERY)
		await vi.waitFor(() => expect(confirmations).toHaveLength(1))
		await confirmations[0]?.onConfirm?.()
		await vi.waitFor(() => expect(page.text()).toContain('Duplicate key'))
		expect(page.text()).toContain('dms_database.query.result.failed_write 3')
		expect(page.text()).not.toContain('dms_database.query.result.failed_detail')
	})
})

const KEPT_RUNS = Array.from({ length: 500 }, (_, index) => ({
	id: `run-${index}`,
	userId: 'me',
	query: {},
	source: `source-${index}.`,
	language: 'aql',
	executedAt: '2026-10-14T08:00:00.000Z',
	durationMs: 1,
	rowCount: 1,
	status: 'ok',
	mutation: false,
}))

const rowsIn = (page: string) => page.split('group/run ').length - 1

describe('the query library', () => {
	const history = {
		history: KEPT_RUNS,
		saved: [],
		team: [],
		activeSavedId: null,
		activeHistoryId: null,
		loading: false,
	}

	it('draws the newest runs with the page and every run right after', async () => {
		const { html } = await serverRender(QueryLibrary, history)
		expect(rowsIn(html)).toBe(50)
		expect(html).toContain('source-0.')
		const page = browserMount(QueryLibrary, library, history)
		await page.shown
		expect(rowsIn(page.text())).toBe(50)
		await vi.waitFor(() => expect(rowsIn(page.text())).toBe(500))
	})

	it.each(['Enter', ' '])(
		'opens a query on the key "%s" on its row only, not on the delete button inside it',
		async (key) => {
			const opened = vi.fn()
			const page = browserMount(QueryLibrary, library, {
				history: [],
				saved: [REMOVED_SCHEMA_QUERY],
				team: [],
				activeSavedId: null,
				activeHistoryId: null,
				loading: false,
				onOpenSaved: () => {
					opened()
				},
			})
			await showSaved(page)
			expect(labelled(page, 'library.delete')).toBeDefined()
			const row = { role: 'button' }
			callHandler(savedRow(page), 'onKeydown', {
				key,
				preventDefault: () => undefined,
				target: { role: 'delete' },
				currentTarget: row,
			})
			expect(opened).not.toHaveBeenCalled()
			callHandler(savedRow(page), 'onKeydown', {
				key,
				preventDefault: () => undefined,
				target: row,
				currentTarget: row,
			})
			expect(opened).toHaveBeenCalledOnce()
		},
	)

	it('renders owner initials and fallback on the team tab', async () => {
		const page = browserMount(QueryLibrary, library, {
			history: [],
			saved: [],
			team: [
				{
					...REMOVED_SCHEMA_QUERY,
					id: 't1',
					shared: true,
					ownerName: 'Ada Lovelace',
				},
				{
					...REMOVED_SCHEMA_QUERY,
					id: 't2',
					shared: true,
					name: 'Unnamed owner',
				},
			],
			activeSavedId: null,
			activeHistoryId: null,
			loading: false,
		})
		await page.shown
		const tabs = page.find((props) => propText(props.items).includes('"team"'))
		callHandler(tabs, 'onUpdate:modelValue', 'team')
		await vi.waitFor(() => expect(page.text()).toContain('Unnamed owner'))
		expect(
			page.find((props) => props.size === '3xs' && props.text === 'AL'),
		).toBeDefined()
		expect(
			page.find((props) => props.size === '3xs' && props.text === '?'),
		).toBeDefined()
	})
})

describe('query builder panel', () => {
	it('formats the query text and emits update:modelValue', async () => {
		const updated: string[] = []
		const page = browserMount(QueryBuilderPanel, library, {
			modelValue: '\n  schemas.shop.instance()  \n  .table("orders")  \n',
			'onUpdate:modelValue': (value: MountValue) =>
				updated.push(propText(value)),
		})
		await page.shown
		const formatButton = page.find((props) => props.icon === 'i-ph-magic-wand')
		expect(formatButton?.disabled).toBe(false)
		callHandler(formatButton, 'onClick')
		expect(updated).toEqual(['  schemas.shop.instance()\n  .table("orders")'])

		const empty = browserMount(QueryBuilderPanel, library, {
			modelValue: '   ',
		})
		await empty.shown
		expect(
			empty.find((props) => props.icon === 'i-ph-magic-wand')?.disabled,
		).toBe(true)
	})
})

describe('save query dialog', () => {
	it('renders the name field inside the save dialog', async () => {
		const page = browserMount(
			QueryConsole,
			library,
			{},
			{ components: { UModal: Dialog } },
		)
		await showSaved(page)
		callHandler(savedRow(page), 'onClick')
		const save = () =>
			page.find((props) => props.icon === 'i-ph-floppy-disk' && !props.disabled)
		await vi.waitFor(() => expect(save()).toBeDefined())
		callHandler(save(), 'onClick')
		await vi.waitFor(() =>
			expect(
				page.find((props) => props.id === 'dms-database-save-query-name'),
			).toBeDefined(),
		)
	})
})
