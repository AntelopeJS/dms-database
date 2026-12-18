<script setup lang="ts">
import { isReservedFilterField } from '../build/composables/useDataBrowserGrid'
import type {
	ColumnFilterState,
	GridColumn,
} from '../build/composables/useDataBrowserGrid'
import { describeRuntimeType } from '../build/utils/fieldTypes'

type FilterMode = ColumnFilterState['mode']

const props = defineProps<{
	columns: GridColumn[]
	filters: Record<string, ColumnFilterState>
}>()

const emit = defineEmits<{
	set: [field: string, filter: ColumnFilterState | null]
	clear: []
}>()

const { t } = useI18n()

const chips = computed(() =>
	Object.entries(props.filters)
		.filter(([, filter]) => filter.value)
		.map(([field, filter]) => {
			const column = props.columns.find((candidate) => candidate.name === field)
			return {
				field,
				filter,
				icon: column
					? describeRuntimeType(column.type, column.name).icon
					: 'i-ph-funnel',
			}
		}),
)

const FILTER_MODES: FilterMode[] = ['contains', 'is']

const MODE_LABELS: Record<FilterMode, string> = {
	contains: 'dms_database.data.filters.contains',
	is: 'dms_database.data.filters.is',
}

const addOpen = ref(false)
const draftField = ref<string | undefined>()
const draftMode = ref<FilterMode>('contains')
const draftValue = ref('')

const fieldItems = computed(() =>
	props.columns
		.filter((column) => !isReservedFilterField(column.name))
		.map((column) => ({ label: column.name, value: column.name })),
)
const modeItems = computed(() =>
	FILTER_MODES.map((mode) => ({
		label: t(MODE_LABELS[mode]),
		value: mode,
	})),
)

watch(addOpen, (open) => {
	if (!open) return
	draftField.value = fieldItems.value[0]?.value
	draftMode.value = 'contains'
	draftValue.value = ''
})

function add() {
	const value = draftValue.value.trim()
	if (!draftField.value || !value) return
	emit('set', draftField.value, { mode: draftMode.value, value })
	addOpen.value = false
}
</script>

<template>
	<div
		class="border-default border-b-thin flex flex-wrap items-center gap-1.5 px-3 py-1.5"
	>
		<span
			v-for="chip in chips"
			:key="chip.field"
			class="border-accented bg-elevated border-thin inline-flex h-7 items-center overflow-hidden rounded-md text-xs"
		>
			<span class="text-toned font-label flex items-center gap-1 px-2">
				<UIcon :name="chip.icon" class="text-dimmed size-3" />
				{{ chip.field }}
			</span>
			<span class="text-muted border-default border-l-thin px-2">
				{{ t(MODE_LABELS[chip.filter.mode]) }}
			</span>
			<span
				class="text-highlighted border-default border-l-thin font-label max-w-48 truncate px-2"
			>
				{{ chip.filter.value }}
			</span>
			<UButton
				color="neutral"
				variant="ghost"
				size="xs"
				icon="i-ph-x"
				:ui="{ leadingIcon: 'size-3' }"
				class="text-dimmed hover:text-highlighted hover:bg-default border-default border-l-thin h-full rounded-none px-1.5 py-0"
				:aria-label="
					t('dms_database.data.filters.remove_chip', { column: chip.field })
				"
				:title="
					t('dms_database.data.filters.remove_chip', { column: chip.field })
				"
				@click="emit('set', chip.field, null)"
			/>
		</span>
		<UPopover v-model:open="addOpen">
			<UButton
				size="xs"
				color="neutral"
				variant="ghost"
				icon="i-ph-plus"
				:label="t('dms_database.data.filters.add')"
				:disabled="fieldItems.length === 0"
			/>
			<template #content>
				<form class="grid w-64 gap-2 p-3" @submit.prevent="add">
					<USelect
						v-model="draftField"
						:items="fieldItems"
						size="xs"
						class="font-label w-full"
					/>
					<USelect
						v-model="draftMode"
						:items="modeItems"
						size="xs"
						class="w-full"
					/>
					<UInput
						v-model="draftValue"
						size="xs"
						class="w-full"
						autofocus
						:placeholder="t('dms_database.data.filters.value')"
					/>
					<UButton
						type="submit"
						size="xs"
						class="justify-self-end"
						:label="t('dms_database.data.filters.apply')"
						:disabled="!draftValue.trim()"
					/>
				</form>
			</template>
		</UPopover>
		<UButton
			v-if="chips.length > 0"
			size="xs"
			color="neutral"
			variant="ghost"
			class="ml-auto"
			:label="t('dms_database.data.filters.clear_all')"
			@click="emit('clear')"
		/>
	</div>
</template>
