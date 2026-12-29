<script setup lang="ts">
import { GRID_PAGE_SIZES } from '../composables/useDataBrowserGrid'

const props = defineProps<{
	total: number
}>()
const current = defineModel<number>('page', { required: true })
const pageSize = defineModel<number>('pageSize', { required: true })

const { t, n } = useI18n()

const pageSizeOptions = GRID_PAGE_SIZES.map((size) => ({
	label: String(size),
	value: size,
}))
const pageStart = computed(() =>
	props.total === 0 ? 0 : current.value * pageSize.value + 1,
)
const pageEnd = computed(() =>
	Math.min(props.total, (current.value + 1) * pageSize.value),
)

function setPageSize(size: number) {
	pageSize.value = size
	current.value = 0
}
</script>

<template>
	<footer
		class="border-default text-muted border-t-thin flex flex-wrap items-center gap-3 px-3 py-1.5 text-xs"
	>
		<span class="tabular-nums">
			{{ t('dms_database.data.grid.rows', { count: n(total) }, total) }}
		</span>
		<span class="flex items-center gap-1.5">
			{{ t('dms_database.data.grid.page_size') }}
			<USelect
				:model-value="pageSize"
				:items="pageSizeOptions"
				size="xs"
				class="w-20"
				@update:model-value="setPageSize(Number($event))"
			/>
		</span>
		<span class="text-dimmed hidden items-center gap-1 2xl:flex">
			<UKbd value="enter" size="sm" />
			{{ t('dms_database.data.grid.kbd_edit') }}
			<UKbd value="esc" size="sm" class="ml-1.5" />
			{{ t('dms_database.data.grid.kbd_cancel') }}
			<UKbd value="space" size="sm" class="ml-1.5" />
			{{ t('dms_database.data.grid.kbd_open') }}
			<UKbd value="meta" size="sm" class="ml-1.5" />
			<UKbd value="s" size="sm" />
			{{ t('dms_database.data.grid.kbd_save') }}
		</span>
		<nav
			class="ml-auto flex items-center gap-1"
			:aria-label="t('dms_database.data.grid.pagination')"
		>
			<span class="mr-2 tabular-nums">{{ pageStart }}–{{ pageEnd }}</span>
			<UPagination
				:page="current + 1"
				:items-per-page="pageSize"
				:total="total"
				show-edges
				size="xs"
				variant="ghost"
				active-variant="soft"
				@update:page="current = $event - 1"
			/>
		</nav>
	</footer>
</template>
