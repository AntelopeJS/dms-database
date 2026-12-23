import { defineComponent, watch } from 'vue'
import {
	type NodeDragEvent,
	useVueFlow,
	type VueFlowStore,
} from '@vue-flow/core'
import { present } from './present'

type Drag = Pick<NodeDragEvent, 'node' | 'nodes'>

interface MountedCanvas {
	flow: VueFlowStore
	lookups: string[]
	emit: (event: 'nodeDragStart' | 'nodeDragStop', drag: Drag) => void
}

export function diagramCanvas() {
	let mounted: MountedCanvas | undefined
	const component = defineComponent({
		name: 'DmsFlowCanvas',
		props: { onlyRenderVisibleElements: Boolean },
		emits: ['nodeDragStart', 'nodeDragStop'],
		setup(props, { emit, expose }) {
			const flow = useVueFlow()
			const lookups: string[] = []
			watch(
				() => props.onlyRenderVisibleElements,
				(only) => (flow.onlyRenderVisibleElements.value = only),
				{ immediate: true },
			)
			expose({
				...flow,
				findNode(id: string) {
					lookups.push(id)
					return flow.findNode(id)
				},
			})
			mounted = { flow, lookups, emit }
			return () => null
		},
	})
	const canvas = () => present(mounted, 'the canvas of the diagram')
	return {
		component,
		flow: () => canvas().flow,
		lookups: () => canvas().lookups,
		drag(held: string, x: number, others: string[]) {
			const { flow, emit } = canvas()
			const find = (id: string) => present(flow.findNode(id), id)
			const node = find(held)
			const nodes = [node, ...others.map(find)]
			const drag = { node, nodes }
			emit('nodeDragStart', drag)
			for (const moved of nodes)
				moved.position = { x: moved.position.x + x, y: moved.position.y }
			emit('nodeDragStop', drag)
		},
	}
}
