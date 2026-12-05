<script lang="ts">
import type {
	SchemaSummary,
	FieldDescriptor,
} from '../build/composables/useDatabaseSchemas'

type InspectorTab = 'columns' | 'indexes' | 'relations' | 'sample'

let lastSchemas: SchemaSummary[] | undefined
let lastTab: InspectorTab = 'columns'
</script>

<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import { useClipboard } from '@vueuse/core'
import {
	findTableIn,
	inboundRelationsIn,
	useDatabaseSchemas,
} from '../build/composables/useDatabaseSchemas'
import {
	COLUMN_ROLE_CLASSES,
	type ColumnRole,
	describeField,
	columnModifiers,
	isPrimaryKey,
	valueDescriptor,
} from '../build/utils/fieldTypes'
import { CROSS_INSTANCE_VALUE } from '../build/composables/useDataBrowserTabs'
import { ALL_INSTANCES_PARAM, tableLink } from '../build/utils/databaseLinks'
import { useTableSample } from '../build/composables/useTableSample'
import { useDatabaseConnections } from '../build/composables/useDatabaseConnections'
import DrawerTabs from './DrawerTabs.vue'

export interface TableRow {
	schema: string
	name: string
}

const props = defineProps<{
	rowData?: TableRow
	showRow?: (row: string) => Promise<void>
}>()

const emit = defineEmits<{ success: [] }>()

const NULLISH_KINDS = new Set<FieldDescriptor['kind']>([
	'null',
	'undefined',
	'any',
	'unknown',
])
const BROWSE_COUNT = '/api/database/browse/count'

const { t, n } = useI18n()
const { lacks } = useDatabaseConnections()
const { copy } = useClipboard()
const toast = useToast()

const isBrowser = typeof window !== 'undefined'

const tab = ref<InspectorTab>(lastTab)
watch(tab, (value) => {
	if (isBrowser) lastTab = value
})

const {
	schemas: loadedSchemas,
	isSettled: schemasSettled,
	error: schemasError,
	refresh: refreshSchemas,
} = useDatabaseSchemas()
watch(schemasSettled, (settled) => {
	if (settled && !schemasError.value && isBrowser)
		lastSchemas = loadedSchemas.value
})
const schemas = computed(() =>
	schemasSettled.value && !schemasError.value
		? loadedSchemas.value
		: lastSchemas,
)
const loading = computed(
	() => !schemasSettled.value && schemas.value === undefined,
)
const failed = computed(
	() => schemasSettled.value && schemas.value === undefined,
)

const followed = ref<TableRow | null>(null)
const shown = computed(() => followed.value ?? props.rowData)
const namedInBody = computed(() => followed.value !== null)

const schemaId = computed(() => shown.value?.schema ?? '')
const tableName = computed(() => shown.value?.name ?? '')
const tableKey = computed(() => `${schemaId.value}::${tableName.value}`)
const table = computed(() =>
	findTableIn(schemas.value ?? [], schemaId.value, tableName.value),
)
const missing = computed(
	() => !loading.value && !failed.value && table.value === undefined,
)
const schema = computed(() =>
	schemas.value?.find((s) => s.id === schemaId.value),
)
const instanceCount = computed(() => schema.value?.stats.instanceCount ?? 1)
const address = computed(() => ({
	schema: schemaId.value,
	table: tableName.value,
}))

function isNullable(descriptor: FieldDescriptor): boolean {
	if (NULLISH_KINDS.has(descriptor.kind)) return true
	return (
		descriptor.kind === 'union' &&
		descriptor.members.some((m) => m.kind === 'null' || m.kind === 'undefined')
	)
}

const relationByField = computed(
	() => new Map((table.value?.relations ?? []).map((r) => [r.fromField, r])),
)

const columns = computed(() => {
	const current = table.value
	if (!current) return []
	return Object.entries(current.fields).map(([name, descriptor]) => {
		const relation = relationByField.value.get(name)
		const key = isPrimaryKey(name, current.indexes ?? {})
		const role: ColumnRole = key ? 'key' : relation ? 'relation' : 'plain'
		const type = describeField(valueDescriptor(descriptor), name)
		return {
			name,
			role,
			icon: key ? 'i-ph-key' : relation ? 'i-ph-arrow-right' : type.icon,
			label: key
				? t('dms_database.inspector.primary_key')
				: relation
					? relation.toTable
					: type.label,
			nullable: !key && isNullable(descriptor),
			modifiers: columnModifiers(current.modifiers, name),
		}
	})
})

type InspectorColumn = (typeof columns.value)[number]

function roleClass(column: InspectorColumn): string {
	return COLUMN_ROLE_CLASSES[column.role]
}

const COLUMN_TABLE_UI = {
	root: 'overflow-visible',
	base: 'w-full min-w-[30rem] text-sm',
	tbody: 'divide-default/60',
	th: 'text-dimmed h-auto bg-transparent px-3 py-2 text-left font-sans text-xs font-semibold tracking-normal normal-case first:ps-0 last:pe-0',
	td: 'h-auto px-3 py-2 text-sm whitespace-normal first:ps-0 last:pe-0',
}

const columnTable = computed<TableColumn<InspectorColumn>[]>(() => [
	{
		accessorKey: 'name',
		header: t('dms_database.inspector.cols.column'),
		meta: {
			class: { td: 'text-highlighted pr-3 font-mono text-xs break-all' },
		},
	},
	{ id: 'type', header: t('dms_database.inspector.cols.type') },
	{ id: 'nullable', header: t('dms_database.inspector.cols.null') },
	{
		id: 'modifiers',
		header: t('dms_database.inspector.cols.notes'),
		meta: { class: { td: 'text-muted pl-3 text-xs' } },
	},
])

const indexes = computed(() =>
	Object.entries(table.value?.indexes ?? {}).map(([name, index]) => ({
		name,
		fields: index.fields ?? [],
		compound: (index.fields?.length ?? 0) > 1,
		multi: Boolean(index.multi),
	})),
)

function qualified(schemaOf: string, name: string): string {
	return schemaOf === schemaId.value ? name : `${schemaOf}.${name}`
}

const outgoing = computed(() =>
	(table.value?.relations ?? []).map((r) => ({
		key: `out-${r.fromField}`,
		from: `${tableName.value}.${r.fromField}`,
		to: `${qualified(r.toSchema, r.toTable)}.${r.toField}`,
		cardinality: r.many ? 'N : N' : 'N : 1',
		target: { schema: r.toSchema, name: r.toTable },
	})),
)

const incoming = computed(() =>
	inboundRelationsIn(schemas.value ?? [], schemaId.value, tableName.value).map(
		(r) => ({
			key: `in-${r.fromSchema}-${r.fromTable}-${r.fromField}`,
			from: `${qualified(r.fromSchema, r.fromTable)}.${r.fromField}`,
			to: `${tableName.value}.${r.toField}`,
			cardinality: r.many ? 'N : N' : 'N : 1',
			target: { schema: r.fromSchema, name: r.fromTable },
		}),
	),
)

async function follow(target: TableRow) {
	if (props.showRow) {
		try {
			await props.showRow(`${target.schema}::${target.name}`)
			return
		} catch {}
	}
	const own =
		target.schema === props.rowData?.schema &&
		target.name === props.rowData?.name
	followed.value = own ? null : target
}

const rowTotal = useApiData<{ total: number }>(
	() => (schemaId.value && tableName.value ? BROWSE_COUNT : null),
	{
		query: () => ({
			filter_schema: `is:${schemaId.value}`,
			filter_table: `is:${tableName.value}`,
			filter_instance: `is:${CROSS_INSTANCE_VALUE}`,
		}),
	},
)
const total = computed(() =>
	rowTotal.status.value === 'success'
		? (rowTotal.data.value?.total ?? null)
		: null,
)

const rowsFact = computed(() => {
	const rows = total.value
	return rows === null
		? ''
		: t('dms_database.inspector.facts.rows', { count: n(rows) }, rows)
})

const structureFacts = computed(() =>
	[
		t('dms_database.inspector.facts.columns', columns.value.length),
		t('dms_database.inspector.facts.indexes', indexes.value.length),
		t(
			'dms_database.inspector.facts.relations',
			outgoing.value.length + incoming.value.length,
		),
	].join(' · '),
)

const tabs = computed<{ value: InspectorTab; label: string; badge?: number }[]>(
	() => [
		{
			value: 'columns',
			label: t('dms_database.inspector.tabs.columns'),
			badge: loading.value ? undefined : columns.value.length,
		},
		{
			value: 'indexes',
			label: t('dms_database.inspector.tabs.indexes'),
			badge: loading.value ? undefined : indexes.value.length,
		},
		{
			value: 'relations',
			label: t('dms_database.inspector.tabs.relations'),
			badge: loading.value
				? undefined
				: outgoing.value.length + incoming.value.length,
		},
		{ value: 'sample', label: t('dms_database.inspector.tabs.sample') },
	],
)

const {
	sample,
	sampleTotal,
	sampleOffset,
	sampleLoading,
	sampleFailed,
	sampleInstanceLabel,
	sampleJson,
	loadSample,
	nextSample,
} = useTableSample({ schemaId, tableName, tableKey, schema, tab, loading })

async function copyName() {
	await copy(tableName.value)
	toast.add({
		title: t('dms_database.inspector.copied', { name: tableName.value }),
		color: 'success',
		icon: 'i-ph-check',
	})
}
</script>

<template>
	<div class="flex w-full min-w-0 flex-col gap-4">
		<header class="grid grid-cols-[minmax(0,1fr)] gap-3">
			<div class="flex min-w-0 flex-wrap items-center gap-2">
				<DmsEyebrowLabel
					class="min-w-0 truncate"
					:label="t('dms_database.inspector.eyebrow', { schema: schemaId })"
				/>
				<UBadge
					v-if="!loading && !lacks('instances')"
					color="neutral"
					variant="outline"
					size="sm"
					class="font-mono"
				>
					{{ t('dms_database.inspector.instances', instanceCount) }}
				</UBadge>
				<UButton
					icon="i-ph-copy"
					color="neutral"
					variant="ghost"
					size="xs"
					:aria-label="t('dms_database.inspector.copy_name')"
					:title="t('dms_database.inspector.copy_name')"
					@click="copyName"
				/>
			</div>
			<h3
				v-if="namedInBody"
				class="text-highlighted min-w-0 font-mono text-lg font-semibold break-all"
			>
				{{ tableName }}
			</h3>
			<div v-if="loading" class="grid gap-2" aria-busy="true">
				<USkeleton class="h-4 w-40" />
				<USkeleton class="h-4 w-64 max-w-full" />
			</div>
			<div v-else class="text-muted grid gap-0.5 text-sm tabular-nums">
				<p v-if="rowsFact">
					{{ rowsFact }}
					<template v-if="instanceCount > 1">
						·
						<DmsAutoLink
							:to="
								tableLink('data', { ...address, instance: ALL_INSTANCES_PARAM })
							"
							class="text-primary hover:underline"
							@click="emit('success')"
						>
							{{ t('dms_database.inspector.facts.by_instance') }}
						</DmsAutoLink>
					</template>
				</p>
				<p>{{ structureFacts }}</p>
			</div>
			<div class="flex flex-wrap gap-2">
				<UButton
					:to="tableLink('data', address)"
					icon="i-ph-rows"
					size="sm"
					:label="t('dms_database.inspector.actions.browse')"
					@click="emit('success')"
				/>
				<UButton
					v-if="!lacks('queryConsole')"
					:to="tableLink('query', address)"
					icon="i-ph-code"
					size="sm"
					color="neutral"
					variant="outline"
					:label="t('dms_database.inspector.actions.query')"
					@click="emit('success')"
				/>
				<UButton
					:to="tableLink('diagram', address)"
					icon="i-ph-graph"
					size="sm"
					color="neutral"
					variant="ghost"
					:label="t('dms_database.inspector.actions.diagram')"
					@click="emit('success')"
				/>
			</div>
			<DrawerTabs v-model="tab" :items="tabs" />
		</header>

		<div class="min-w-0">
			<div v-if="loading" class="grid gap-3" aria-busy="true">
				<USkeleton v-for="line in 6" :key="line" class="h-7 w-full" />
			</div>

			<DmsEmptyState
				v-else-if="failed"
				size="sm"
				variant="error"
				:title="t('dms_database.inspector.load_error')"
				:actions="[
					{
						label: t('dms_database.common.retry'),
						icon: 'i-ph-arrows-clockwise',
						onClick: refreshSchemas,
					},
				]"
			/>

			<DmsEmptyState
				v-else-if="missing"
				size="sm"
				variant="no-result"
				icon="i-ph-magnifying-glass"
				:title="t('dms_database.schemas.inspector.not_found')"
				:description="`${schemaId}.${tableName}`"
			/>

			<div
				v-else-if="tab === 'columns'"
				class="min-w-0 overflow-x-auto"
				data-columns-scroller
			>
				<UTable :data="columns" :columns="columnTable" :ui="COLUMN_TABLE_UI">
					<template #type-cell="{ row }">
						<span
							class="inline-flex items-center gap-1.5 font-mono text-xs whitespace-nowrap"
							:class="roleClass(row.original)"
						>
							<UIcon :name="row.original.icon" class="size-3.5 shrink-0" />
							{{ row.original.label }}
						</span>
					</template>
					<template #nullable-cell="{ row }">
						<span
							class="font-mono text-xs"
							:class="row.original.nullable ? 'text-toned' : 'text-dimmed'"
						>
							{{
								row.original.nullable
									? t('dms_database.inspector.cols.nullable')
									: t('dms_database.inspector.cols.not_nullable')
							}}
						</span>
					</template>
					<template #modifiers-cell="{ row }">
						<span
							v-for="modifier in row.original.modifiers"
							:key="modifier.id"
							class="mr-2 inline-flex items-center gap-1"
						>
							<UIcon :name="modifier.icon" class="size-3.5" />
							{{ modifier.labelKey ? t(modifier.labelKey) : modifier.id }}
						</span>
					</template>
				</UTable>
			</div>

			<div v-else-if="tab === 'indexes'" class="grid gap-2">
				<div
					v-for="index in indexes"
					:key="index.name"
					class="border-default flex min-w-0 items-center gap-3 rounded-md border px-3 py-2.5"
				>
					<UBadge
						:color="index.compound ? 'primary' : 'neutral'"
						variant="subtle"
						size="sm"
						class="font-mono"
					>
						{{
							index.compound
								? t('dms_database.inspector.index.compound')
								: t('dms_database.inspector.index.single')
						}}
					</UBadge>
					<span class="text-toned min-w-0 truncate font-mono text-xs">
						{{ index.name }}
					</span>
					<span class="ml-auto flex flex-wrap justify-end gap-1">
						<span
							v-for="field in index.fields"
							:key="field"
							class="bg-elevated text-muted text-2xs rounded px-1.5 py-0.5 font-mono"
						>
							{{ field }}
						</span>
					</span>
				</div>
				<DmsEmptyState
					v-if="indexes.length === 0"
					size="sm"
					icon="i-ph-key"
					:title="t('dms_database.inspector.index.empty')"
				/>
			</div>

			<div v-else-if="tab === 'relations'" class="grid gap-5">
				<section class="grid gap-2">
					<DmsEyebrowLabel
						:label="
							t('dms_database.inspector.relations.out', {
								count: outgoing.length,
							})
						"
					/>
					<UButton
						v-for="relation in outgoing"
						:key="relation.key"
						color="neutral"
						variant="ghost"
						class="border-default hover:bg-elevated/50 grid h-auto w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] items-center gap-2 rounded-md border px-3 py-2 text-left font-mono text-xs font-normal active:scale-100"
						@click="follow(relation.target)"
					>
						<span class="text-toned truncate">{{ relation.from }}</span>
						<UIcon name="i-ph-arrow-right" class="text-info size-3.5" />
						<span class="text-info truncate">{{ relation.to }}</span>
						<span class="text-dimmed text-2xs">
							{{ relation.cardinality }}
						</span>
					</UButton>
					<p v-if="outgoing.length === 0" class="text-dimmed text-sm">
						{{ t('dms_database.inspector.relations.none_out') }}
					</p>
				</section>
				<section class="grid gap-2">
					<DmsEyebrowLabel
						:label="
							t('dms_database.inspector.relations.in', {
								count: incoming.length,
							})
						"
					/>
					<UButton
						v-for="relation in incoming"
						:key="relation.key"
						color="neutral"
						variant="ghost"
						class="border-default hover:bg-elevated/50 grid h-auto w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] items-center gap-2 rounded-md border px-3 py-2 text-left font-mono text-xs font-normal active:scale-100"
						@click="follow(relation.target)"
					>
						<span class="text-info truncate">{{ relation.from }}</span>
						<UIcon name="i-ph-arrow-right" class="text-info size-3.5" />
						<span class="text-toned truncate">{{ relation.to }}</span>
						<span class="text-dimmed text-2xs">
							{{ relation.cardinality }}
						</span>
					</UButton>
					<p v-if="incoming.length === 0" class="text-dimmed text-sm">
						{{ t('dms_database.inspector.relations.none_in') }}
					</p>
				</section>
			</div>

			<div v-else class="grid gap-3">
				<div
					v-if="sampleTotal > 0"
					class="flex min-w-0 items-center justify-between gap-2"
				>
					<DmsEyebrowLabel
						class="min-w-0 truncate"
						:label="
							lacks('instances')
								? t('dms_database.inspector.sample.position_uninstanced', {
										position: sampleOffset + 1,
										total: sampleTotal,
									})
								: t('dms_database.inspector.sample.position', {
										position: sampleOffset + 1,
										total: sampleTotal,
										instance: sampleInstanceLabel,
									})
						"
					/>
					<UButton
						icon="i-ph-arrows-clockwise"
						color="neutral"
						variant="ghost"
						size="xs"
						:disabled="sampleTotal < 2"
						:loading="sampleLoading"
						:label="t('dms_database.inspector.sample.another')"
						@click="nextSample"
					/>
				</div>
				<DmsEmptyState
					v-if="sampleFailed"
					size="sm"
					variant="error"
					:title="t('dms_database.inspector.sample.error')"
					:actions="[
						{
							label: t('dms_database.common.retry'),
							icon: 'i-ph-arrows-clockwise',
							onClick: loadSample,
						},
					]"
				/>
				<div
					v-else-if="sampleLoading && !sample"
					class="grid gap-2"
					aria-busy="true"
				>
					<USkeleton v-for="line in 5" :key="line" class="h-4 w-full" />
				</div>
				<DmsEmptyState
					v-else-if="!sample"
					size="sm"
					:title="t('dms_database.inspector.sample.empty')"
				/>
				<DmsCodeSnippet v-else :code="sampleJson" language="json" />
			</div>
		</div>
	</div>
</template>
