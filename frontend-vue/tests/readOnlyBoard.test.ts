import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import {
	OWN,
	connectionsBackend,
	connectionsState,
} from './fixtures/connections'
import { FLEET, FLEET_SOURCE, wire } from './fixtures/fleetExplorer'
import {
	browserMount,
	type BackendAnswer,
	type BrowserMount,
} from './fixtures/serverRender'
import SchemaDiagram from '../app/components/SchemaDiagram.vue'
import SchemaExplorer from '../app/components/SchemaExplorer.vue'

function nothing() {}

/** A canvas that shows every slot the board gives it, and the attributes it draws with. */
const FlowCanvas = defineComponent({
	name: 'DmsFlowCanvas',
	setup(_, { slots, expose }) {
		expose({ setNodes: nothing, setEdges: nothing })
		return () =>
			h(
				'div',
				{ 'data-stub': 'DmsFlowCanvas' },
				Object.values(slots).map((slot) => slot?.()),
			)
	},
})

const EDIT_CONTROLS = [
	'dms_database.diagram.toolbar.auto_layout',
	'dms_database.diagram.toolbar.undo',
	'dms_database.diagram.toolbar.note',
	'dms_database.diagram.save.idle',
]

async function shown(page: BrowserMount) {
	await page.shown
	await vi.waitFor(() =>
		expect(page.text()).toContain('dms_database.diagram.toolbar.zoom_in'),
	)
	return page.text()
}

describe('the board of a read-only explorer', () => {
	it('keeps no layout and offers no edit: no save bar, undo, auto layout, note, drag or delete, which the diagram page offers', async () => {
		const page = browserMount(
			SchemaExplorer,
			() => {
				throw new Error('a static explorer reads nothing from the backend')
			},
			{ source: wire(FLEET_SOURCE), view: 'diagram' },
			{ components: { DmsFlowCanvas: FlowCanvas } },
		)
		const text = await shown(page)
		for (const control of EDIT_CONTROLS) expect(text).not.toContain(control)
		expect(text).toContain('nodes-draggable="false"')
		expect(text).toContain('deletable-nodes="false"')
		expect(text).not.toContain('dms_database.diagram.schema')
		expect(page.reads).toEqual([])
		expect(page.errors).toEqual([])
	})

	it('is the diagram page that offers them, with the same canvas', async () => {
		const page = browserMount(
			SchemaDiagram,
			connectionsBackend(connectionsState(OWN), {
				others: ({ url }): BackendAnswer =>
					url === '/api/database/schemas' ? { schemas: wire([FLEET]) } : {},
			}),
			{},
			{ components: { DmsFlowCanvas: FlowCanvas } },
		)
		const text = await shown(page)
		for (const control of EDIT_CONTROLS) expect(text).toContain(control)
		expect(text).toContain('nodes-draggable="true"')
		expect(text).toContain('deletable-nodes="true"')
		expect(text).toContain('dms_database.diagram.schema')
	})
})
