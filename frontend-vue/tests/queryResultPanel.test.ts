import { expect, it } from 'vitest'
import { serverRender } from './fixtures/serverRender'
import QueryResultPanel from '../app/components/QueryResultPanel.vue'

it('leads from a misspelled table to the tables of its schema', async () => {
	const { html } = await serverRender(
		QueryResultPanel,
		{
			result: null,
			failure: {
				message: 'Unknown table',
				durationMs: null,
				unknown: { kind: 'table', name: 'reading' },
			},
			target: { schema: 'metrics', table: 'reading', instance: '' },
			schemas: [],
		},
		{ url: '/modules/database/query', respond: () => ({}) },
	)
	expect(html).toContain('to="/modules/database/schemas?scope=metrics"')
})
