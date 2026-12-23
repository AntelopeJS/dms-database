<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { ExecuteResult } from '../composables/useQueryStore'
import {
	filledColumns,
	numericColumns,
	renderCell,
} from '../query/tableColumns'
import { rowInstance, type QueryTarget } from '../query/target'
import { tableLink } from '../utils/databaseLinks'
import { isNumber, isText, ownValue } from '../utils/values'

type ResultRow = ExecuteResult['rows'][number]

const props = defineProps<{
	rows: ResultRow[]
	/** The columns of every row, the ones null in each of them included. */
	columns: string[]
	target: QueryTarget
}>()

const { t } = useI18n()

const filled = computed(() => filledColumns(props.rows, props.columns))
const rightAligned = computed(
	() => new Set(numericColumns(props.rows, filled.value)),
)
const browsable = computed(() =>
	Boolean(props.target.schema && props.target.table),
)

function rowLink(row: ResultRow): string | null {
	const id = row._id
	if (!browsable.value || !(isText(id) || isNumber(id))) return null
	const instance = rowInstance(props.target, row)
	if (instance === null) return null
	return tableLink('data', {
		schema: props.target.schema ?? '',
		table: props.target.table ?? '',
		instance: instance || undefined,
		match: { field: '_id', value: String(id) },
	})
}

const RESULT_LINK_COLUMN = '__result_link'
const RESULT_WATCH_OPTIONS = { deep: false }
const RESULT_META = {
	class: {
		tr: 'group/result border-default/60 hover:bg-elevated/40 border-b-thin last:border-0',
	},
}
const RESULT_UI = {
	root: 'overflow-visible',
	base: 'w-full text-sm',
	thead: 'bg-elevated sticky top-0',
	tbody: 'divide-y-0',
	th: 'text-dimmed h-auto bg-transparent px-3 py-2 font-label text-xs font-semibold tracking-normal whitespace-nowrap normal-case first:ps-3 last:pe-3',
	td: 'h-auto max-w-80 truncate px-3 py-1.5 font-label text-xs whitespace-nowrap first:ps-3 last:pe-3',
}

const resultTable = computed<TableColumn<ResultRow>[]>(() => [
	...filled.value.map((column): TableColumn<ResultRow> => ({
		id: column,
		header: column,
		accessorFn: (row) => ownValue(row, column),
		meta: {
			class: {
				th: rightAligned.value.has(column) ? 'text-right' : '',
				td: ({ row }) => {
					const value = ownValue(row.original, column)
					return [
						value === null || value === undefined
							? 'text-dimmed'
							: 'text-toned',
						isNumber(value) ? 'text-right tabular-nums' : '',
					].join(' ')
				},
			},
		},
	})),
	...(browsable.value
		? [
				{
					id: RESULT_LINK_COLUMN,
					meta: { class: { th: 'w-8', td: 'px-1 py-0 last:pe-1' } },
				},
			]
		: []),
])
</script>

<template>
	<UTable
		:data="rows"
		:watch-options="RESULT_WATCH_OPTIONS"
		:columns="resultTable"
		:meta="RESULT_META"
		:ui="RESULT_UI"
	>
		<template
			v-for="column in filled"
			:key="column"
			#[`${column}-cell`]="{ row }"
		>
			{{ renderCell(ownValue(row.original, column)) }}
		</template>
		<template #[`${RESULT_LINK_COLUMN}-cell`]="{ row }">
			<ULink
				v-if="rowLink(row.original)"
				:to="rowLink(row.original) ?? undefined"
				raw
				class="text-default hover:bg-elevated hover:text-highlighted outline-inverted/25 inline-flex size-6 items-center justify-center rounded-sm text-xs opacity-0 transition group-hover/result:opacity-100 focus-visible:opacity-100 focus-visible:outline-3 active:scale-[0.98]"
				:aria-label="t('dms_database.query.result.open_row')"
				:title="t('dms_database.query.result.open_row')"
			>
				<UIcon name="i-ph-arrow-square-out" class="size-3.5 shrink-0" />
			</ULink>
		</template>
	</UTable>
</template>
