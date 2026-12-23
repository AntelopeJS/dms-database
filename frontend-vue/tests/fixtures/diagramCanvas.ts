import { defineComponent } from 'vue'
import {
	type NodeDragEvent,
	useVueFlow,
	type VueFlowStore,
} from '@vue-flow/core'
import { present } from './present'

type Drag = Pick<NodeDragEvent, 'node' | 'nodes'>

interface MountedCanvas {
	flow: VueFlowStore
	emit: (event: 'nodeDragStart' | 'nodeDragStop', drag: Drag) => void
}

export function diagramCanvas() {
	let mounted: MountedCanvas | undefined
	const component = defineComponent({
		name: 'DmsFlowCanvas',
		emits: ['nodeDragStart', 'nodeDragStop'],
		setup(_, { emit, expose }) {
			const flow = useVueFlow()
			expose(flow)
			mounted = { flow, emit }
			return () => null
		},
	})
	const canvas = () => present(mounted, 'the canvas of the diagram')
	return {
		component,
		flow: () => canvas().flow,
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
