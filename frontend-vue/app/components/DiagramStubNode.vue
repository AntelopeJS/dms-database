<script setup lang="ts">
import { Handle, Position } from '@vue-flow/core'

import type { StubNodeData } from '../build/diagram/graph'

defineProps<{ data: StubNodeData }>()
</script>

<template>
	<UButton
		color="neutral"
		variant="ghost"
		class="diagram-stub-node border-accented bg-muted text-muted hover:border-primary hover:text-highlighted hover:bg-muted relative h-7 gap-1.5 rounded-sm border border-dashed px-2.5 py-0 font-mono text-xs font-normal active:scale-100"
		:title="
			$t('dms_database.diagram.stub_title', {
				schema: data.targetSchema,
				table: data.targetTable,
			})
		"
		@click="data.onOpenSchema(data.targetSchema, data.targetTable)"
	>
		<Handle id="stub::left::target" type="target" :position="Position.Left" />
		<Handle id="stub::right::target" type="target" :position="Position.Right" />
		<UIcon name="i-ph-arrow-square-out" class="text-dimmed size-3.5" />
		<span>{{ data.targetSchema }}.{{ data.targetTable }}</span>
	</UButton>
</template>

<style scoped>
.diagram-stub-node :deep(.vue-flow__handle) {
	opacity: 0;
	pointer-events: none;
}
</style>
