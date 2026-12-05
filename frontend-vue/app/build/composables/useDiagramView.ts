import { isText } from '../utils/values'
import type { VueFlowStore } from '@vue-flow/core'
import type { ComputedRef, Ref, ShallowRef, ShallowUnwrapRef } from 'vue'
import { NODE_WIDTH, tableNodeId } from '../diagram/graph'
import {
	boundsOf,
	fitViewport,
	startViewport,
	type Insets,
} from '../diagram/packing'
import type { SchemaSummary } from './useDatabaseSchemas'

export const RESET_ZOOM = 1

/** Room kept between the tables a fit frames and the canvas edges and floating bars, in pixels. */
const FIT_GAP = 24

/**
 * Below this zoom a table cannot be read: a diagram too large to fit at it
 * starts there, on its top-left corner, clear of the toolbars.
 */
const START_MIN_ZOOM = 0.2

/**
 * The room the floating bars take on each side of the canvas as they are laid
 * out: a bar on the top edge reserves the canvas down to its bottom, a bar on
 * the bottom edge up to its top, so a fit keeps every table clear of them.
 */
function barInsets(pane: HTMLElement): Insets {
	const canvas = pane.getBoundingClientRect()
	const insets = {
		top: FIT_GAP,
		right: FIT_GAP,
		bottom: FIT_GAP,
		left: FIT_GAP,
	}
	for (const bar of pane.querySelectorAll('.vue-flow__panel')) {
		const rect = bar.getBoundingClientRect()
		if (!rect.width || !rect.height) continue
		if (bar.classList.contains('top'))
			insets.top = Math.max(insets.top, rect.bottom - canvas.top + FIT_GAP)
		else if (bar.classList.contains('bottom'))
			insets.bottom = Math.max(
				insets.bottom,
				canvas.bottom - rect.top + FIT_GAP,
			)
	}
	return insets
}

/** What the view reads and writes of the diagram page. */
interface ViewContext {
	canvas: ShallowRef<ShallowUnwrapRef<VueFlowStore> | null>
	canvasWrapper: Readonly<ShallowRef<HTMLElement | null>>
	viewport: Ref<{ x: number; y: number; zoom: number }>
	selectedId: Ref<string | null>
	schema: ComputedRef<SchemaSummary | null>
	route: ReturnType<typeof useDmsRoute>
	router: ReturnType<typeof useDmsRouter>
	warn: (title: string) => void
}

/** Where the canvas looks: the first frame, a fit, a table centred. */
export function useDiagramView({
	canvas,
	canvasWrapper,
	viewport,
	selectedId,
	schema,
	route,
	router,
	warn,
}: ViewContext) {
	const { t } = useI18n()
	let fitPending = true

	function requestFit() {
		fitPending = true
	}

	function onNodesInitialized() {
		if (!fitPending) return
		fitPending = false
		if (!centerOnQueryTable()) startView()
	}

	function framing() {
		const flow = canvas.value
		const pane = canvasWrapper.value?.querySelector<HTMLElement>('.vue-flow')
		const size = pane?.getBoundingClientRect()
		if (!flow || !pane || !size?.width || !size.height) return null
		const nodes = flow.getNodes
		if (!nodes.length) return null
		const bounds = boundsOf(
			nodes.map((node) => ({
				x: node.position.x,
				y: node.position.y,
				width: node.dimensions.width,
				height: node.dimensions.height,
			})),
		)
		const insets = barInsets(pane)
		return {
			flow,
			bounds,
			insets,
			fit: fitViewport(bounds, size, insets, RESET_ZOOM),
		}
	}

	function fitAll() {
		const framed = framing()
		if (framed) void framed.flow.setViewport(framed.fit)
	}

	function startView() {
		const framed = framing()
		if (!framed) return
		void framed.flow.setViewport(
			startViewport(framed.bounds, framed.fit, START_MIN_ZOOM, framed.insets),
		)
	}

	function centerOn(nodeId: string): boolean {
		const node = canvas.value?.findNode(nodeId)
		if (!node) return false
		selectedId.value = nodeId
		void canvas.value?.setCenter(
			node.position.x + NODE_WIDTH / 2,
			node.position.y + 120,
			{
				zoom: Math.max(viewport.value.zoom, RESET_ZOOM),
				duration: 300,
			},
		)
		return true
	}

	function centerOnQueryTable(): boolean {
		const table = route.query.table
		const asked = route.query.schema
		if (!isText(table) || !schema.value) return false
		if (isText(asked) && asked !== schema.value.id) return false
		if (!schema.value.tables.some((entry) => entry.name === table)) {
			warn(
				t('dms_database.diagram.not_found.table', {
					schema: schema.value.id,
					table,
				}),
			)
			void router.replace({ query: { ...route.query, table: undefined } })
			return false
		}
		return centerOn(tableNodeId(schema.value.id, table))
	}

	return {
		RESET_ZOOM,
		fitAll,
		startView,
		centerOn,
		onNodesInitialized,
		requestFit,
	}
}
