<script setup lang="ts">
withDefaults(
	defineProps<{
		table: string
		total: number
		loading: boolean
		canOpenQuery?: boolean
	}>(),
	{ canOpenQuery: true },
)

const search = defineModel<string>('search', { required: true })

const emit = defineEmits<{
	reload: []
	openQuery: []
}>()

const { t, n } = useI18n()
const searchInput = useTemplateRef<{ inputRef?: HTMLInputElement }>(
	'searchInput',
)

defineExpose({
	focusSearch: () => searchInput.value?.inputRef?.focus(),
})
</script>

<template>
	<div
		class="border-default border-b-thin flex flex-wrap items-center gap-2 px-3 py-2"
	>
		<div class="flex items-baseline gap-2">
			<span class="text-highlighted font-label text-sm font-semibold">
				{{ table }}
			</span>
			<span class="text-dimmed font-label text-xs tabular-nums">
				{{ t('dms_database.data.grid.rows', { count: n(total) }, total) }}
			</span>
		</div>
		<UInput
			ref="searchInput"
			v-model="search"
			icon="i-ph-magnifying-glass"
			size="sm"
			class="w-64"
			:placeholder="t('dms_database.data.grid.search')"
		>
			<template #trailing>
				<UKbd value="meta" size="sm" />
				<UKbd value="/" size="sm" />
			</template>
		</UInput>
		<div class="ml-auto flex items-center gap-1.5">
			<UTooltip :text="t('dms_database.data.grid.refresh')">
				<UButton
					icon="i-ph-arrows-clockwise"
					color="neutral"
					variant="ghost"
					size="sm"
					:loading="loading"
					:aria-label="t('dms_database.data.grid.refresh')"
					@click="emit('reload')"
				/>
			</UTooltip>
			<UButton
				v-if="canOpenQuery"
				icon="i-ph-code"
				color="neutral"
				variant="ghost"
				size="sm"
				:label="t('dms_database.data.grid.open_query')"
				@click="emit('openQuery')"
			/>
		</div>
	</div>
</template>
