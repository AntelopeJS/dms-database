<script setup lang="ts">
import {
	BaseEdge,
	type EdgeProps,
	Position,
	getBezierPath,
} from '@vue-flow/core'
import { relationCurve } from '../build/diagram/curve'
import {
	EDGE_ACTIVE_COLOR,
	EDGE_COLOR,
	EDGE_WIDTH,
	type EdgeEnds,
} from '../build/diagram/graphModel'

const props = defineProps<
	Partial<EdgeProps<EdgeEnds>> &
		Pick<
			EdgeProps<EdgeEnds>,
			| 'id'
			| 'sourceX'
			| 'sourceY'
			| 'sourcePosition'
			| 'targetX'
			| 'targetY'
			| 'targetPosition'
		>
>()

const edgeStyle = computed(() => ({
	...props.style,
	stroke: props.data?.active ? EDGE_ACTIVE_COLOR : EDGE_COLOR,
	strokeWidth: EDGE_WIDTH,
}))

function isSide(position: Position): boolean {
	return position === Position.Left || position === Position.Right
}

const computedPath = computed(() => {
	if (isSide(props.sourcePosition) && isSide(props.targetPosition)) {
		return relationCurve(
			{ x: props.sourceX, y: props.sourceY, position: props.sourcePosition },
			{ x: props.targetX, y: props.targetY, position: props.targetPosition },
		)
	}
	const [path, labelX, labelY] = getBezierPath(props)
	return { path, labelX, labelY }
})
</script>

<template>
	<BaseEdge
		:id="id"
		class="diagram-edge"
		:class="{ 'diagram-edge--active': data?.active }"
		:path="computedPath.path"
		:marker-end="markerEnd"
		:marker-start="markerStart"
		:style="edgeStyle"
		:interaction-width="interactionWidth"
	/>
	<text
		v-if="label"
		class="diagram-edge diagram-edge-label"
		:class="{ 'diagram-edge--active': data?.active }"
		:x="computedPath.labelX"
		:y="computedPath.labelY"
		text-anchor="middle"
		dominant-baseline="middle"
	>
		{{ label }}
	</text>
</template>

<style scoped>
.diagram-edge-label {
	fill: var(--ui-text-muted);
	stroke: var(--ui-bg-muted);
	stroke-width: 4px;
	stroke-linejoin: round;
	paint-order: stroke;
	font: var(--font-weight-medium) var(--text-2xs)
		var(--font-mono, ui-monospace, monospace);
	pointer-events: none;
	user-select: none;
}
.diagram-edge-label.diagram-edge--active {
	fill: var(--ui-primary);
}
</style>
