import { computed, ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { inBrowser, propText, type BackendRead } from './fixtures/serverRender'
import { CROSS_INSTANCE_VALUE } from '../app/build/composables/browserInstance'
import { useElsewhereInstances } from '../app/build/composables/useElsewhereInstances'
import { useTableSample } from '../app/build/composables/useTableSample'

const NAMED = Array.from({ length: 40 }, (_, index) => `tenant-${index}`)
const EMPTY_RUN = { mutation: false, rows: [] }
const DEFAULT_INSTANCE = ''

type Rows = [instance: string, count: number][]

function server(rows: Rows, refusesEveryInstance = false) {
	const held = new Map(rows)
	return ({ query }: BackendRead) => {
		const instance = propText(query.filter_instance ?? 'is:').slice(3)
		const everywhere = instance === CROSS_INSTANCE_VALUE
		if (everywhere && refusesEveryInstance)
			throw Object.assign(new Error('Unavailable'), { statusCode: 503 })
		const total = everywhere
			? rows.reduce((sum, [, count]) => sum + count, 0)
			: (held.get(instance) ?? 0)
		return { results: total ? [{ _id: instance }] : [], total }
	}
}

function shop(instances: string[]) {
	return {
		id: 'shop',
		label: 'Shop',
		options: {},
		tables: [],
		stats: { tableCount: 1, elementCount: 0, instanceCount: 1 },
		instances,
	}
}

async function sampled(
	rows: Rows,
	{ instances = NAMED, refuses = false } = {},
) {
	const { value, reads } = inBrowser(
		() =>
			useTableSample({
				schemaId: computed(() => 'shop'),
				tableName: computed(() => 'orders'),
				tableKey: computed(() => 'shop.orders'),
				schema: computed(() => shop(instances)),
				tab: ref('sample'),
				loading: computed(() => false),
			}),
		server(rows, refuses),
	)
	value.loadSample()
	await vi.waitFor(() => expect(value.sampleLoading.value).toBe(false))
	return {
		row: value.sample.value,
		total: value.sampleTotal.value,
		requests: reads.length,
	}
}

async function foundElsewhere(
	rows: Rows,
	{ instances = NAMED, refuses = false } = {},
) {
	const { value, reads } = inBrowser(
		() => useElsewhereInstances(ref([shop(instances)])),
		server(rows, refuses),
	)
	await value.findElsewhere(EMPTY_RUN, {
		schema: 'shop',
		table: 'orders',
		instance: DEFAULT_INSTANCE,
	})
	return { elsewhere: value.elsewhere.value, requests: reads.length }
}

describe('a table of a schema with many named instances', () => {
	it('is not read once per instance when it is empty', async () => {
		expect(await sampled([])).toEqual({ row: null, total: 0, requests: 2 })
		expect(await foundElsewhere([])).toEqual({ elsewhere: [], requests: 2 })
	})

	it('shows the first named instance in order that holds rows', async () => {
		const rows: Rows = [
			['tenant-7', 2],
			['tenant-3', 1],
		]
		expect(await sampled(rows)).toMatchObject({
			row: { _id: 'tenant-3' },
			total: 1,
		})
		expect((await foundElsewhere(rows)).elsewhere).toEqual([
			{ id: 'tenant-3', count: 1 },
			{ id: 'tenant-7', count: 2 },
		])
	})

	it('is counted a few instances at a time, not in one request per instance at once', async () => {
		const answer = server([['tenant-39', 1]])
		let open = 0
		let most = 0
		const { value } = inBrowser(
			() => useElsewhereInstances(ref([shop(NAMED)])),
			async (read) => {
				most = Math.max(most, ++open)
				await new Promise((resolve) => setTimeout(resolve))
				open--
				return answer(read)
			},
		)
		await value.findElsewhere(EMPTY_RUN, {
			schema: 'shop',
			table: 'orders',
			instance: DEFAULT_INSTANCE,
		})
		expect(value.elsewhere.value).toEqual([{ id: 'tenant-39', count: 1 }])
		expect(most).toBeLessThanOrEqual(6)
	})

	it('names no other instance when a filter matches none of the default rows', async () => {
		expect(await foundElsewhere([[DEFAULT_INSTANCE, 5]])).toEqual({
			elsewhere: [],
			requests: 2,
		})
	})

	it('names the others when the default instance holds rows too', async () => {
		const rows: Rows = [
			[DEFAULT_INSTANCE, 5],
			['tenant-3', 5],
		]
		expect((await foundElsewhere(rows)).elsewhere).toEqual([
			{ id: 'tenant-3', count: 5 },
		])
	})

	it('is still found when every instance at once cannot be read', async () => {
		const rows: Rows = [['tenant-3', 1]]
		const refuses = { refuses: true }
		expect((await sampled(rows, refuses)).row).toEqual({ _id: 'tenant-3' })
		expect((await foundElsewhere(rows, refuses)).elsewhere).toEqual([
			{ id: 'tenant-3', count: 1 },
		])
	})
})

it('a schema with two named instances costs no read more than theirs', async () => {
	const few = { instances: ['be', 'fr'] }
	expect(await sampled([['be', 1]], few)).toMatchObject({ requests: 2 })
	expect(await foundElsewhere([['be', 1]], few)).toMatchObject({ requests: 2 })
})
