<script setup lang="ts">
const { t } = useI18n()
</script>

<template>
	<div class="diagram-legend">
		<span>
			<UIcon name="i-ph-key" class="text-warning" />
			{{ t('dms_database.diagram.legend.key') }}
		</span>
		<span>
			<UIcon name="i-ph-arrow-right" class="text-primary" />
			{{ t('dms_database.diagram.legend.relation') }}
		</span>
		<span>
			<UIcon name="i-ph-brackets-curly" />
			{{ t('dms_database.diagram.legend.object') }}
		</span>
		<span>
			<UIcon name="i-ph-lock-key" />
			{{ t('dms_database.modifiers.encrypted') }}
		</span>
	</div>
</template>

<style scoped>
.diagram-legend {
	display: flex;
	gap: calc(var(--spacing) * 3);
	padding: calc(var(--spacing) * 1.5) calc(var(--spacing) * 2.5);
	border: var(--border-width-thin) solid var(--ui-border);
	border-radius: calc(var(--ui-radius) * 0.75);
	background: color-mix(in srgb, var(--ui-bg-elevated) 88%, transparent);
	font: var(--font-weight-medium) var(--text-2xs)
		var(--font-mono, ui-monospace, monospace);
	color: var(--ui-text-muted);
}
.diagram-legend span {
	display: inline-flex;
	align-items: center;
	gap: calc(var(--spacing) * 1.25);
}
@media (max-width: 1279.98px) {
	.diagram-legend {
		gap: calc(var(--spacing) * 2);
	}
	.diagram-legend span {
		font-size: 0;
		gap: 0;
	}
	.diagram-legend :deep(.iconify),
	.diagram-legend :deep([class*='i-']) {
		font-size: var(--text-sm);
	}
}
@media (max-width: 767.98px) {
	.diagram-legend {
		display: none;
	}
}
</style>
