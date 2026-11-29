<script setup lang="ts">
import { DEFAULT_INSTANCE_VALUE } from '../composables/browserInstance'
import { useDataBrowserGrid } from '../composables/useDataBrowserGrid'
import type { BrowserTab } from '../composables/useDataBrowserTabs'
import { useConnectionExplorerData } from '../source/connectionSource'
import {
	type ExplorerHost,
	type ExplorerView,
	explorerScope,
	readOnlyDiagramSource,
	readOnlyGridSource,
	type SchemaExplorerSource,
} from '../source/explorerSource'
import { staticExplorerData } from '../source/staticSource'
import DataGrid from '../../components/DataGrid.vue'
import SchemaDiagramBoard from './SchemaDiagramBoard.vue'

const props = defineProps<{
	source: SchemaExplorerSource
	hideViewSwitch?: boolean
}>()
const view = defineModel<ExplorerView>('view', { required: true })
const table = defineModel<string | undefined>('table')

const { t } = useI18n()
const grid = useDataBrowserGrid()
const explorerId = useId()
const data =
	props.source.kind === 'static'
		? staticExplorerData(() => props.source)
		: useConnectionExplorerData(() => props.source)
const { schemas, loading } = data

const scopeKey = computed(() => explorerScope(props.source))
const schemaChoice = ref<string | null>(null)
const schema = computed(
	() =>
		schemas.value.find((entry) => entry.id === schemaChoice.value) ??
		schemas.value[0] ??
		null,
)
const schemaId = computed(() => schema.value?.id ?? null)
const shown = computed(
	() =>
		schema.value?.tables.find((entry) => entry.name === table.value) ??
		schema.value?.tables[0],
)

function open(schemaName: string, tableName?: string) {
	const target = schemas.value.find((entry) => entry.id === schemaName)
	if (!target) return
	schemaChoice.value = target.id
	table.value = target.tables.some((entry) => entry.name === tableName)
		? tableName
		: target.tables[0]?.name
}

function pick(tableName: string) {
	if (schemaId.value !== null) open(schemaId.value, tableName)
}

watch(
	shown,
	(opened) => {
		if (opened && table.value !== opened.name) table.value = opened.name
	},
	{ immediate: true },
)

const host: ExplorerHost = {
	schemas,
	loading,
	schemaId,
	table: computed(() => table.value ?? null),
	open,
}
const diagramSource = readOnlyDiagramSource(host, data.readRelations)
const gridSource = readOnlyGridSource(host, data.read)

const tab = computed<BrowserTab | null>(() =>
	schemaId.value !== null && shown.value
		? {
				id: `${explorerId}::${scopeKey.value}::${schemaId.value}::${shown.value.name}`,
				schema: schemaId.value,
				instance: DEFAULT_INSTANCE_VALUE,
				table: shown.value.name,
			}
		: null,
)
const openedTabs = new Set<string>()
watch(
	tab,
	(next) => {
		if (next) openedTabs.add(next.id)
	},
	{ immediate: true },
)
onBeforeUnmount(() => {
	for (const id of openedTabs) grid.drop(id)
})

const viewItems = computed(() => [
	{
		label: t('dms_database.explorer.view.diagram'),
		value: 'diagram',
		icon: 'i-ph-graph',
	},
	{
		label: t('dms_database.explorer.view.data'),
		value: 'data',
		icon: 'i-ph-rows',
	},
])

function setView(next: string | number) {
	if (next === 'diagram' || next === 'data') view.value = next
}

const offersSchemas = computed(
	() => props.source.kind === 'connection' && schemas.value.length > 1,
)
const schemaItems = computed(() =>
	schemas.value.map((entry) => ({
		label: entry.id,
		value: entry.id,
		icon: 'i-ph-stack',
	})),
)
</script>

<template>
	<div class="flex min-h-[32rem] flex-1 flex-col gap-2">
		<div class="flex flex-wrap items-center gap-2">
			<UTabs
				v-if="!hideViewSwitch"
				:model-value="view"
				:items="viewItems"
				:content="false"
				size="sm"
				:aria-label="t('dms_database.explorer.views')"
				@update:model-value="setView"
			/>
			<USelect
				v-if="offersSchemas"
				:model-value="schemaId ?? undefined"
				:items="schemaItems"
				icon="i-ph-stack"
				size="sm"
				class="min-w-36 font-mono"
				:aria-label="t('dms_database.explorer.schema')"
				@update:model-value="open(String($event))"
			/>
		</div>
		<DmsEmptyState
			v-if="!loading && schemas.length === 0"
			class="flex-1"
			icon="i-ph-graph"
			hatched
			:title="t('dms_database.explorer.no_schema')"
		/>
		<SchemaDiagramBoard
			v-else-if="view === 'diagram'"
			:source="diagramSource"
		/>
		<div
			v-else
			class="border-default flex min-h-0 flex-1 overflow-hidden rounded-xl border"
		>
			<nav
				class="border-default w-44 shrink-0 overflow-y-auto border-r p-1.5"
				:aria-label="t('dms_database.explorer.tables')"
			>
				<button
					v-for="entry in schema?.tables ?? []"
					:key="entry.name"
					type="button"
					:title="entry.name"
					class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors"
					:class="
						entry.name === shown?.name
							? 'bg-primary/10 text-primary'
							: 'text-toned hover:bg-elevated'
					"
					:aria-current="entry.name === shown?.name ? 'true' : undefined"
					@click="pick(entry.name)"
				>
					<UIcon name="i-ph-table" class="size-3.5 shrink-0" />
					<span class="min-w-0 flex-1 truncate font-mono text-xs">
						{{ entry.name }}
					</span>
				</button>
			</nav>
			<div class="flex min-w-0 flex-1 flex-col">
				<DataGrid
					v-if="tab"
					:key="tab.id"
					:tab="tab"
					:table="shown"
					:source="gridSource"
				/>
				<DmsEmptyState
					v-else
					class="flex-1"
					icon="i-ph-table"
					:title="t('dms_database.explorer.no_table')"
				/>
			</div>
		</div>
	</div>
</template>
