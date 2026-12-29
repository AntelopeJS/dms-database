import { describe, expect, it } from 'vitest'
import { ref } from 'vue'
import { inBrowser, type BackendRead } from './fixtures/serverRender'
import { useElsewhereInstances } from '../app/build/composables/useElsewhereInstances'
import type { SchemaSummary } from '../app/build/composables/useDatabaseSchemas'

function schemaWith(instances: string[]): SchemaSummary {
	return {
		id: 'shop',
		options: {},
		tables: [],
		stats: { tableCount: 0, elementCount: 0, instanceCount: instances.length },
		instances,
	}
}

const EMPTY_READ = { mutation: false, rows: [] }
const TARGET = { schema: 'shop', table: 'orders', instance: '' }

describe('elsewhere instances after an empty read', () => {
	it('counts named instances directly when there are at most two and keeps non-zero counts', async () => {
		const schemas = ref([schemaWith(['eu', 'us'])])
		const browser = inBrowser(
			() => useElsewhereInstances(schemas),
			({ query }: BackendRead) => ({
				total: query.filter_instance === 'is:eu' ? 4 : 0,
			}),
		)
		await browser.value.findElsewhere(EMPTY_READ, TARGET)
		expect(browser.value.elsewhere.value).toEqual([{ id: 'eu', count: 4 }])
		expect(browser.reads.map((r) => r.query.filter_instance)).toEqual([
			'is:eu',
			'is:us',
		])
	})

	it('skips per-instance counts when more than two instances exist and default already holds every row', async () => {
		const schemas = ref([schemaWith(['eu', 'us', 'ap'])])
		const browser = inBrowser(
			() => useElsewhereInstances(schemas),
			() => ({ total: 0 }),
		)
		await browser.value.findElsewhere(EMPTY_READ, TARGET)
		expect(browser.value.elsewhere.value).toEqual([])
		expect(browser.reads).toHaveLength(2)
	})

	it('counts each named instance when cross-instance total differs and treats failed counts as zero', async () => {
		const schemas = ref([schemaWith(['eu', 'us', 'ap'])])
		const browser = inBrowser(
			() => useElsewhereInstances(schemas),
			({ query }: BackendRead) => {
				if (query.filter_instance === 'is:__CROSS_INSTANCE__')
					return { total: 5 }
				if (!query.filter_instance) return { total: 0 }
				if (query.filter_instance === 'is:us') throw new Error('timeout')
				return { total: query.filter_instance === 'is:ap' ? 5 : 0 }
			},
		)
		await browser.value.findElsewhere(EMPTY_READ, TARGET)
		expect(browser.value.elsewhere.value).toEqual([{ id: 'ap', count: 5 }])
	})

	it('does nothing for mutations, non-empty reads, named targets, or incomplete targets', async () => {
		const schemas = ref([schemaWith(['eu'])])
		const browser = inBrowser(
			() => useElsewhereInstances(schemas),
			() => ({ total: 3 }),
		)
		await browser.value.findElsewhere({ mutation: true, rows: [] }, TARGET)
		await browser.value.findElsewhere({ mutation: false, rows: [{}] }, TARGET)
		await browser.value.findElsewhere(EMPTY_READ, { ...TARGET, instance: 'eu' })
		await browser.value.findElsewhere(EMPTY_READ, {
			schema: 'shop',
			table: '',
			instance: '',
		})
		expect(browser.reads).toEqual([])
		expect(browser.value.elsewhere.value).toEqual([])
	})

	it('drops a stale answer when a newer search starts first', async () => {
		const schemas = ref([schemaWith(['eu'])])
		let releaseFirst!: () => void
		let calls = 0
		const browser = inBrowser(
			() => useElsewhereInstances(schemas),
			async () => {
				calls += 1
				if (calls === 1) {
					await new Promise<void>((resolve) => {
						releaseFirst = resolve
					})
					return { total: 9 }
				}
				return { total: 2 }
			},
		)
		const first = browser.value.findElsewhere(EMPTY_READ, TARGET)
		const second = browser.value.findElsewhere(EMPTY_READ, TARGET)
		await second
		releaseFirst()
		await first
		expect(browser.value.elsewhere.value).toEqual([{ id: 'eu', count: 2 }])
	})
})
