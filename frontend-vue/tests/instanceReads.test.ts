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

function server(
	rows: Rows,
	refusesEveryInstance = false,
	refused: string[] = [],
) {
	const held = new Map(rows)
	return ({ query }: BackendRead) => {
		const instance = propText(query.filter_instance ?? 'is:').slice(3)
		const everywhere = instance === CROSS_INSTANCE_VALUE
		if ((everywhere && refusesEveryInstance) || refused.includes(instance))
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

function orderSample(instances: string[]) {
	return useTableSample({
		schemaId: computed(() => 'shop'),
		tableName: computed(() => 'orders'),
		tableKey: computed(() => 'shop.orders'),
		schema: computed(() => shop(instances)),
		tab: ref('sample'),
		loading: computed(() => false),
	})
}

async function sampled(
	rows: Rows,
	{
		instances = NAMED,
		refuses = false,
		refused = [],
	}: { instances?: string[]; refuses?: boolean; refused?: string[] } = {},
) {
	const { value, reads } = inBrowser(
		() => orderSample(instances),
		server(rows, refuses, refused),
	)
	value.loadSample()
	await vi.waitFor(() => expect(value.sampleLoading.value).toBe(false))
	return {
		row: value.sample.value,
		total: value.sampleTotal.value,
		failed: value.sampleFailed.value,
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
		expect(await sampled([])).toMatchObject({
			row: null,
			total: 0,
			requests: 2,
		})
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

/** The instance sampled, after how many rounds of reads, and the most reads open at once. */
async function rounds(rows: Rows) {
	const answer = server(rows)
	let open = 0
	let most = 0
	let count = 0
	const { value } = inBrowser(
		() => orderSample(NAMED),
		async (read) => {
			if (open === 0) count++
			most = Math.max(most, ++open)
			await new Promise((resolve) => setTimeout(resolve))
			open--
			return answer(read)
		},
	)
	value.loadSample()
	await vi.waitFor(() => expect(value.sampleLoading.value).toBe(false))
	return { row: value.sample.value?._id, rounds: count, most }
}

describe('the sample of a table whose default instance is empty', () => {
	it('is searched six instances at a time after the first', async () => {
		expect(await rounds([['tenant-37', 3]])).toEqual({
			row: 'tenant-37',
			rounds: 10,
			most: 6,
		})
	})

	it('takes no more than three reads when the first instance holds rows', async () => {
		const rows: Rows = [
			['tenant-30', 2],
			['tenant-0', 1],
		]
		expect(await sampled(rows)).toMatchObject({
			row: { _id: 'tenant-0' },
			requests: 3,
		})
	})

	it('is of the first instance in order, not of the one that answers first', async () => {
		const answer = server([
			['tenant-10', 2],
			['tenant-9', 1],
		])
		const { value } = inBrowser(
			() => orderSample(NAMED),
			async (read) => {
				const slow = read.query.filter_instance === 'is:tenant-9'
				await new Promise((resolve) => setTimeout(resolve, slow ? 20 : 0))
				return answer(read)
			},
		)
		value.loadSample()
		await vi.waitFor(() => expect(value.sampleLoading.value).toBe(false))
		expect(value.sample.value).toMatchObject({ _id: 'tenant-9' })
	})

	it('is shown when only an instance after it cannot be read', async () => {
		const rows: Rows = [
			['tenant-30', 2],
			['tenant-9', 1],
		]
		const refused = ['tenant-10']
		expect(await sampled(rows, { refused })).toMatchObject({
			row: { _id: 'tenant-9' },
			failed: false,
		})
	})

	it('is shown while an instance after it has not answered', async () => {
		const answer = server([['tenant-1', 1]])
		const { value } = inBrowser(
			() => orderSample(NAMED),
			(read) =>
				read.query.filter_instance === 'is:tenant-2'
					? new Promise(() => undefined)
					: answer(read),
		)
		value.loadSample()
		await vi.waitFor(() =>
			expect(value.sample.value).toMatchObject({ _id: 'tenant-1' }),
		)
	})

	it('fails when an instance before it cannot be read', async () => {
		const rows: Rows = [
			['tenant-30', 2],
			['tenant-9', 1],
		]
		expect(await sampled(rows, { refused: ['tenant-8'] })).toMatchObject({
			row: null,
			failed: true,
		})
	})
})

it('a schema with two named instances costs no read more than theirs', async () => {
	const few = { instances: ['be', 'fr'] }
	expect(await sampled([['be', 1]], few)).toMatchObject({ requests: 2 })
	expect(await foundElsewhere([['be', 1]], few)).toMatchObject({ requests: 2 })
})
