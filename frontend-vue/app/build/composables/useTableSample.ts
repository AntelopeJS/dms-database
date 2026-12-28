import type { CellValue } from '../utils/values'
import type { ComputedRef, Ref } from 'vue'
import type { SchemaSummary } from './useDatabaseSchemas'
import { CROSS_INSTANCE_VALUE } from './browserInstance'

const BROWSE_LIST = '/api/database/browse/list'
const READS_AT_ONCE = 6

interface SamplePage {
	results: Record<string, CellValue>[]
	total: number
}

/**
 * The row asked for: its offset in an instance. No instance at offset 0 reads
 * the default one, or the first named instance holding rows when the default
 * one holds none.
 */
interface SampleRequest {
	instance: string | null
	offset: number
}

/** A page of a table, and the instance it was read from. */
interface InstancePage {
	instance: string | null
	page: SamplePage
}

/** A sample read, with the table and the instance it was read from. */
interface SampleRead extends InstancePage {
	table: string
}

/** What the sample reads from: the inspected table, and where it is shown. */
interface SampleSource {
	schemaId: ComputedRef<string>
	tableName: ComputedRef<string>
	tableKey: ComputedRef<string>
	schema: ComputedRef<SchemaSummary | undefined>
	tab: Ref<string>
	loading: ComputedRef<boolean>
}

type ReadSample = (instance: string | null) => Promise<SamplePage>

/**
 * The first of the instances, in order, that holds rows, read a few at a time:
 * its page is taken without waiting for those of the instances after it.
 */
async function firstHolding(
	read: ReadSample,
	instances: string[],
): Promise<InstancePage | undefined> {
	for (let from = 0; from < instances.length; from += READS_AT_ONCE) {
		const reads = instances
			.slice(from, from + READS_AT_ONCE)
			.map((instance) => ({ instance, page: read(instance) }))
		void Promise.allSettled(reads.map(({ page }) => page))
		for (const { instance, page } of reads) {
			const named = await page
			if (named.total > 0) return { instance, page: named }
		}
	}
	return undefined
}

/**
 * The default instance's page, or the first named instance's that holds rows
 * when the default one holds none. Past two named instances, every instance is
 * first read at once, and none by name when no row is anywhere. The first named
 * instance is read alone, then the others only when it holds none.
 */
async function firstFilledInstance(
	read: ReadSample,
	instances: string[],
): Promise<InstancePage> {
	const page = await read(null)
	if (page.total > 0) return { instance: null, page }
	if (instances.length > 2) {
		const anywhere = await read(CROSS_INSTANCE_VALUE).catch(() => undefined)
		if (anywhere?.total === 0) return { instance: null, page }
	}
	return (
		(await firstHolding(read, instances.slice(0, 1))) ??
		(await firstHolding(read, instances.slice(1))) ?? { instance: null, page }
	)
}

/**
 * The inspector's Sample tab: the latest row of the table, or the next one on
 * demand.
 */
export function useTableSample({
	schemaId,
	tableName,
	tableKey,
	schema,
	tab,
	loading,
}: SampleSource) {
	const { t } = useI18n()

	const requested = shallowRef<SampleRequest>({ instance: null, offset: 0 })

	const sampleRead = useApiData<SampleRead>(
		() =>
			schemaId.value && tableName.value
				? `dms-database:sample:${JSON.stringify([
						tableKey.value,
						requested.value.instance,
						requested.value.offset,
					])}`
				: null,
		async ({ $authFetch, signal }) => {
			const table = tableKey.value
			const { instance, offset } = requested.value
			const query = {
				filter_schema: `is:${schemaId.value}`,
				filter_table: `is:${tableName.value}`,
				offset,
				limit: 1,
			}
			const read: ReadSample = (from) =>
				$authFetch<SamplePage>(BROWSE_LIST, {
					query: from ? { ...query, filter_instance: `is:${from}` } : query,
					signal,
				})
			const found =
				instance === null && offset === 0
					? await firstFilledInstance(read, schema.value?.instances ?? [])
					: { instance, page: await read(instance) }
			return { table, ...found }
		},
		{
			immediate: false,
			server: false,
			watch: false,
			refreshOnPageRefresh: false,
		},
	)

	const sampleShown = computed(() => {
		const value = sampleRead.data.value
		return value?.table === tableKey.value ? value : null
	})
	const sample = computed(() => sampleShown.value?.page.results?.[0] ?? null)
	const sampleTotal = computed(() => sampleShown.value?.page.total ?? 0)
	const sampleOffset = computed(() => requested.value.offset)
	const sampleLoading = computed(() => sampleRead.pending.value)
	const sampleFailed = computed(() => sampleRead.status.value === 'error')
	const sampleInstance = computed(() => sampleShown.value?.instance ?? null)

	const sampleInstanceLabel = computed(() =>
		sampleInstance.value === null
			? t('dms_database.inspector.sample.default_instance')
			: t('dms_database.inspector.sample.named_instance', {
					name: sampleInstance.value,
				}),
	)

	function loadSample() {
		if (schemaId.value && tableName.value) void sampleRead.execute()
	}

	function nextSample() {
		const total = sampleTotal.value
		requested.value = {
			instance: sampleInstance.value,
			offset: total > 0 ? (requested.value.offset + 1) % total : 0,
		}
		loadSample()
	}

	watch(tableKey, () => {
		requested.value = { instance: null, offset: 0 }
		if (tab.value === 'sample' && !loading.value) loadSample()
	})

	onMounted(() =>
		watch(
			() => tab.value === 'sample' && !loading.value,
			(ready) => {
				if (ready && !sample.value && !sampleLoading.value) loadSample()
			},
			{ immediate: true },
		),
	)

	const sampleJson = computed(() => {
		if (!sample.value) return ''
		const { _instance: _tag, ...row } = sample.value
		return JSON.stringify(row, null, 2)
	})

	return {
		sample,
		sampleTotal,
		sampleOffset,
		sampleLoading,
		sampleFailed,
		sampleInstanceLabel,
		sampleJson,
		loadSample,
		nextSample,
	}
}
