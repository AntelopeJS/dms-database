<script setup lang="ts">
import {
	BaseEdge,
	type EdgeProps,
	Position,
	getBezierPath,
} from '@vue-flow/core'
import {
	EDGE_ACTIVE_COLOR,
	EDGE_COLOR,
	type EdgeEnds,
} from '../build/diagram/graph'
import { relationCurve } from '../build/diagram/curve'
import { EDGE_WIDTH } from '../build/diagram/graphModel'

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

const edgeStyle = computed(() => {
	const base = {
		...props.style,
		stroke: props.data?.active ? EDGE_ACTIVE_COLOR : EDGE_COLOR,
		strokeWidth: EDGE_WIDTH,
		transition: 'opacity 150ms',
	}
	if (props.data?.active) return base
	return props.data?.dimmed ? { ...base, opacity: 0.45 } : base
})

function isSide(position: Position): boolean {
	return position === Position.Left || position === Position.Right
}

const computedPath = computed<[string, number, number]>(() => {
	if (isSide(props.sourcePosition) && isSide(props.targetPosition)) {
		const { path, labelX, labelY } = relationCurve(
			{
				x: props.sourceX,
				y: props.sourceY,
				position: props.sourcePosition,
			},
			{
				x: props.targetX,
				y: props.targetY,
				position: props.targetPosition,
			},
		)
		return [path, labelX, labelY]
	}
	const [d, lx, ly] = getBezierPath({
		sourceX: props.sourceX,
		sourceY: props.sourceY,
		sourcePosition: props.sourcePosition,
		targetX: props.targetX,
		targetY: props.targetY,
		targetPosition: props.targetPosition,
	})
	return [d, lx, ly]
})
</script>

<template>
	<BaseEdge
		:id="id"
		:path="computedPath[0]"
		:marker-end="markerEnd"
		:marker-start="markerStart"
		:style="edgeStyle"
		:label-x="computedPath[1]"
		:label-y="computedPath[2]"
		:label="undefined"
		:interaction-width="interactionWidth"
	/>
	<text
		v-if="label"
		class="diagram-edge-label"
		:class="{
			'diagram-edge-label--active': data?.active,
			'diagram-edge-label--dimmed': data?.dimmed,
		}"
		:x="computedPath[1]"
		:y="computedPath[2]"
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
	transition: opacity 150ms;
}
.diagram-edge-label--dimmed {
	opacity: 0.45;
}
.diagram-edge-label--active {
	fill: var(--ui-primary);
}
</style>
