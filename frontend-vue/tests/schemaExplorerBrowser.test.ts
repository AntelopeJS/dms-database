import { describe, expect, it, vi } from 'vitest'
import {
	browserMount,
	isPropHandler,
	propText,
	type MountProps,
	type MountValue,
} from './fixtures/serverRender'
import { FLEET_SOURCE, wire } from './fixtures/fleetExplorer'
import SchemaExplorer from '../app/components/SchemaExplorer.vue'

const RELATION_LINK = 'dms_database.data.grid.open_related'

const noBackend = () => {
	throw new Error('a static explorer reads nothing from the backend')
}

const isRelationLink = (props: MountProps) =>
	propText(props.title).startsWith(RELATION_LINK)

async function mounted(shows: string, props: Record<string, MountValue>) {
	const page = browserMount(SchemaExplorer, noBackend, {
		source: wire(FLEET_SOURCE),
		view: 'data',
		...props,
	})
	await page.shown
	await vi.waitFor(() => expect(page.text()).toContain(shows))
	return page
}

describe('schema explorer over a static source, in a browser', () => {
	it('sets the table when a relation cell is followed, which a link that only highlights the cell leaves unset', async () => {
		const update = vi.fn()
		const page = await mounted('1240', {
			table: 'orders',
			'onUpdate:table': update,
		})
		const follow = page.find(isRelationLink)?.onClick
		expect(follow).toBeTypeOf('function')
		if (isPropHandler(follow)) follow({ stopPropagation: () => undefined })
		expect(update).toHaveBeenCalledExactlyOnceWith('customers')
		expect(page.reads).toEqual([])
		expect(page.errors).toEqual([])
	})

	it('sets the table when the list of tables is clicked', async () => {
		const update = vi.fn()
		const page = await mounted('1240', {
			table: 'orders',
			'onUpdate:table': update,
		})
		const pick = page.find(
			(props) => props.type === 'button' && props.title === 'customers',
		)?.onClick
		expect(pick).toBeTypeOf('function')
		if (isPropHandler(pick)) pick()
		expect(update).toHaveBeenCalledExactlyOnceWith('customers')
	})

	it('reports the first table it opens, which an explorer that shows it without saying so leaves the host blind to', async () => {
		const update = vi.fn()
		const page = await mounted('Durand SA', { 'onUpdate:table': update })
		expect(update).toHaveBeenCalledExactlyOnceWith('customers')
		expect(page.reads).toEqual([])
	})

	it('reports nothing more when the caller already shows the table it opens', async () => {
		const update = vi.fn()
		await mounted('1240', { table: 'orders', 'onUpdate:table': update })
		expect(update).not.toHaveBeenCalled()
	})
})
