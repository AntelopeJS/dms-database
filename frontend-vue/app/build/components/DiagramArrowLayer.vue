<script setup lang="ts">
import { type HandleType, useVueFlow } from '@vue-flow/core'
import DiagramRelationEdge from '../../components/DiagramRelationEdge.vue'
import { type CurveEnd, relationCurve } from '../diagram/curve'
import { EDGE_ACTIVE_COLOR, EDGE_COLOR } from '../diagram/graph'
import { type DiagramEdge, EDGE_HEAD_SIZE } from '../diagram/graphModel'
import { overlaps } from '../diagram/packing'

const LABEL_OVERHANG = 120

const props = defineProps<{ edges: DiagramEdge[] }>()

const { viewport, dimensions, paneDragging, findNode } = useVueFlow()
const layerId = useId()
const heads = [
	{ id: `${layerId}-arrow`, color: EDGE_COLOR },
	{ id: `${layerId}-arrow-active`, color: EDGE_ACTIVE_COLOR },
]

function endOf(
	nodeId: string,
	type: HandleType,
	handleId: string,
): CurveEnd | null {
	const node = findNode(nodeId)
	const handle = node?.handleBounds[type]?.find(({ id }) => id === handleId)
	if (!node || !handle) return null
	return {
		x:
			node.computedPosition.x +
			handle.x +
			(handle.position === 'right' ? handle.width : 0),
		y: node.computedPosition.y + handle.y + handle.height / 2,
		position: handle.position,
	}
}

function arrowOf(edge: DiagramEdge) {
	const source = endOf(edge.source, 'source', edge.sourceHandle)
	const target = endOf(edge.target, 'target', edge.targetHandle)
	if (!source || !target) return null
	return {
		edge,
		source,
		target,
		bounds: relationCurve(source, target).bounds,
		moves: [edge.source, edge.target].some((id) => findNode(id)?.dragging),
	}
}

const arrowPerEdge = computed(() =>
	props.edges.map((edge) => computed(() => arrowOf(edge))),
)

function drawnSpan(offset: number, size: number, zoom: number) {
	const step = size / zoom / 2
	return {
		start: Math.floor(-offset / zoom / step) * step,
		length: 3 * step,
	}
}

const arrowsNearView = computed(() => {
	const { x, y, zoom } = viewport.value
	const across = drawnSpan(x, dimensions.value.width, zoom)
	const down = drawnSpan(y, dimensions.value.height, zoom)
	const view = {
		x: across.start,
		y: down.start,
		width: across.length,
		height: down.length,
	}
	return arrowPerEdge.value.flatMap(({ value: arrow }) =>
		arrow && overlaps(arrow.bounds, view, LABEL_OVERHANG) ? [arrow] : [],
	)
})

const repaintLayers = computed(() => [
	{ id: 'still', arrows: arrowsNearView.value.filter(({ moves }) => !moves) },
	{ id: 'moving', arrows: arrowsNearView.value.filter(({ moves }) => moves) },
])
</script>

<template>
	<svg
		v-for="{ id, arrows: drawn } in repaintLayers"
		:key="id"
		class="vue-flow__edges vue-flow__container -z-1"
		:class="{
			'will-change-transform':
				paneDragging || (id === 'moving' && drawn.length),
		}"
	>
		<defs v-if="id === 'still'">
			<marker
				v-for="head in heads"
				:id="head.id"
				:key="head.id"
				class="vue-flow__arrowhead"
				viewBox="-10 -10 20 20"
				refX="0"
				refY="0"
				:markerWidth="EDGE_HEAD_SIZE"
				:markerHeight="EDGE_HEAD_SIZE"
				markerUnits="strokeWidth"
				orient="auto-start-reverse"
			>
				<polyline
					:style="{ stroke: head.color, fill: head.color, strokeWidth: 1 }"
					stroke-linecap="round"
					stroke-linejoin="round"
					points="-5,-4 0,0 -5,4 -5,-4"
				/>
			</marker>
		</defs>
		<g
			v-for="{ edge, source, target } in drawn"
			:key="edge.id"
			:data-id="edge.id"
			class="vue-flow__edge nopan"
			role="img"
			aria-roledescription="edge"
			:aria-label="`Edge from ${edge.source} to ${edge.target}`"
		>
			<DiagramRelationEdge
				:id="edge.id"
				:source-x="source.x"
				:source-y="source.y"
				:source-position="source.position"
				:target-x="target.x"
				:target-y="target.y"
				:target-position="target.position"
				:label="edge.label"
				:data="edge.data"
				:marker-end="`url('#${heads[edge.data.active ? 1 : 0]?.id}')`"
			/>
		</g>
	</svg>
</template>
