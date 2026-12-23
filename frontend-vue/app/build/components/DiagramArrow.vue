<script setup lang="ts">
import DiagramRelationEdge from '../../components/DiagramRelationEdge.vue'
import type { CurveEnd } from '../diagram/curve'
import type { DiagramEdge } from '../diagram/graphModel'

defineProps<{
	arrow: { edge: DiagramEdge; source: CurveEnd; target: CurveEnd }
	headId: string | undefined
}>()
</script>

<template>
	<g
		:data-id="arrow.edge.id"
		class="vue-flow__edge nopan"
		role="img"
		aria-roledescription="edge"
		:aria-label="`Edge from ${arrow.edge.source} to ${arrow.edge.target}`"
	>
		<DiagramRelationEdge
			:id="arrow.edge.id"
			:source-x="arrow.source.x"
			:source-y="arrow.source.y"
			:source-position="arrow.source.position"
			:target-x="arrow.target.x"
			:target-y="arrow.target.y"
			:target-position="arrow.target.position"
			:label="arrow.edge.label"
			:data="arrow.edge.data"
			:marker-end="`url('#${headId}')`"
		/>
	</g>
</template>
