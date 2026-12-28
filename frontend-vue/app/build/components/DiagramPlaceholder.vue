<script setup lang="ts">
defineProps<{
	schemaId: string | null
	/** Whether the stored diagram could not be read; the schema has no table otherwise. */
	unread: boolean
}>()
const emit = defineEmits<{ retry: [] }>()
const { t } = useI18n()
</script>

<template>
	<div class="pointer-events-none absolute inset-0 grid place-items-center">
		<DmsEmptyState
			v-if="!unread"
			class="pointer-events-auto"
			icon="i-ph-graph"
			:title="t('dms_database.diagram.empty.title', { schema: schemaId })"
			:description="t('dms_database.diagram.empty.description')"
		/>
		<DmsEmptyState
			v-else
			class="pointer-events-auto"
			variant="error"
			:title="t('dms_database.diagram.load_failed', { schema: schemaId })"
			:actions="[
				{
					label: t('dms_database.common.retry'),
					icon: 'i-ph-arrows-clockwise',
					color: 'neutral',
					variant: 'outline',
					onClick: () => emit('retry'),
				},
			]"
		/>
	</div>
</template>
