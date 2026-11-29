import { describe, expect, it } from 'vitest'
import { serverRender, type MountValue } from './fixtures/serverRender'
import { FLEET_SOURCE, wire } from './fixtures/fleetExplorer'
import SchemaExplorer from '../app/components/SchemaExplorer.vue'

const RELATION_LINK = 'dms_database.data.grid.open_related'

const noBackend = () => {
	throw new Error('a static explorer reads nothing from the backend')
}

function explorer(props: Record<string, MountValue>) {
	return serverRender(
		SchemaExplorer,
		{ source: wire(FLEET_SOURCE), ...props },
		{ respond: noBackend },
	)
}

describe('schema explorer over a static source, in the data view', () => {
	it('shows the rows of the first table with no backend read, which the data browser reads from the API', async () => {
		const page = await explorer({ view: 'data' })
		expect(page.reads).toEqual([])
		expect(page.html).toContain('Durand SA')
		expect(page.html).toContain('Martin &amp; Co')
		expect(page.html).not.toContain('1240')
	})

	it('shows the table it is asked for, and the first one when the table is not one of the schema', async () => {
		const asked = await explorer({ view: 'data', table: 'orders' })
		expect(asked.html).toContain('1240')
		expect(asked.html).not.toContain('Durand SA')
		const unknown = await explorer({ view: 'data', table: 'ghosts' })
		expect(unknown.html).toContain('Durand SA')
		expect(unknown.reads).toEqual([])
	})

	it('lists the tables of the schema beside the grid and marks the one shown', async () => {
		const page = await explorer({ view: 'data', table: 'orders' })
		expect(page.html).toContain('title="customers"')
		expect(page.html).toContain('title="orders"')
		expect(page.html.match(/aria-current="true"/g)).toHaveLength(1)
	})

	it('draws relation cells as links to the table they point at, and no other cell', async () => {
		const page = await explorer({ view: 'data', table: 'orders' })
		const links = page.html.match(
			new RegExp(`<button[^>]*title="${RELATION_LINK} customers"`, 'g'),
		)
		expect(links).toHaveLength(2)
		const plain = await explorer({ view: 'data', table: 'customers' })
		expect(plain.html).not.toContain(RELATION_LINK)
	})

	it('shows the diagram when the caller binds no view, which a required view leaves undecided', async () => {
		const tableList = 'aria-label="dms_database.explorer.tables"'
		expect((await explorer({ view: 'data' })).html).toContain(tableList)
		const unbound = await explorer({})
		expect(unbound.html).not.toContain(tableList)
		expect(unbound.reads).toEqual([])
	})

	it('draws its own view switch unless the caller hides it, which a host with its own switch needs', async () => {
		const views = 'aria-label="dms_database.explorer.views"'
		expect((await explorer({ view: 'data' })).html).toContain(views)
		const hidden = await explorer({ view: 'data', hideViewSwitch: true })
		expect(hidden.html).not.toContain(views)
		expect(hidden.html).toContain('Durand SA')
	})

	it('reads nothing from the backend in the diagram view either', async () => {
		const page = await explorer({ view: 'diagram' })
		expect(page.reads).toEqual([])
	})
})
