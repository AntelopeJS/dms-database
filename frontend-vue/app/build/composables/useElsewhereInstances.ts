import type { Ref } from 'vue'
import type { InstanceRows } from '../../components/QueryResultPanel.vue'
import type { QueryTarget } from '../query/target'
import type { SchemaSummary } from './useDatabaseSchemas'
import type { ExecuteResult } from './useQueryStore'
import { CROSS_INSTANCE_VALUE } from './browserInstance'

const BROWSE_COUNT = '/api/database/browse/count'
const COUNTS_AT_ONCE = 6

/**
 * The named instances holding rows of the table a read found empty in the
 * default instance (decision 11): counted after the run, in the browser. Past
 * two of them, every instance is first counted at once, and none by name when
 * the default instance holds every row. The counts by name go out a few at a
 * time, as a schema may have an instance per customer.
 */
export function useElsewhereInstances(schemas: Ref<SchemaSummary[]>) {
	const { $authFetch } = useAuthFetch()
	const elsewhere = ref<InstanceRows[]>([])

	const countRows = (query: Record<string, string>) =>
		$authFetch<{ total: number }>(BROWSE_COUNT, { query })

	async function instancesWithRows(
		target: QueryTarget,
	): Promise<InstanceRows[]> {
		const instances =
			schemas.value.find((schema) => schema.id === target.schema)?.instances ??
			[]
		const table = {
			filter_schema: `is:${target.schema}`,
			filter_table: `is:${target.table}`,
		}
		if (instances.length > 2) {
			const [everywhere, inDefault] = await Promise.allSettled([
				countRows({ ...table, filter_instance: `is:${CROSS_INSTANCE_VALUE}` }),
				countRows(table),
			])
			if (
				everywhere.status === 'fulfilled' &&
				inDefault.status === 'fulfilled' &&
				everywhere.value.total === inDefault.value.total
			)
				return []
		}
		const counts: InstanceRows[] = []
		for (let from = 0; from < instances.length; from += COUNTS_AT_ONCE)
			counts.push(
				...(await Promise.all(
					instances.slice(from, from + COUNTS_AT_ONCE).map((id) =>
						countRows({ ...table, filter_instance: `is:${id}` }).then(
							(res) => ({ id, count: res.total }),
							() => ({ id, count: 0 }),
						),
					),
				)),
			)
		return counts.filter((entry) => entry.count > 0)
	}

	let runId = 0

	async function findElsewhere(
		answer: Pick<ExecuteResult, 'mutation' | 'rows'>,
		next: QueryTarget,
	) {
		const id = ++runId
		elsewhere.value = []
		if (
			answer.mutation ||
			answer.rows.length > 0 ||
			next.instance !== '' ||
			!next.schema ||
			!next.table
		)
			return
		const found = await instancesWithRows(next)
		if (id === runId) elsewhere.value = found
	}

	return { elsewhere, findElsewhere }
}
