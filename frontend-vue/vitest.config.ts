import { resolve } from 'node:path'
import { testTimeouts } from '@antelopejs/tooling-configs/vitest'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'
import { backendBoundary } from './build/backend-boundary.ts'

/**
 * The renderer and the DMS core layer the server-render tests run on: the
 * ones the repository installs at its root (`@antelopejs/dms-frontend`,
 * `@antelopejs/dms`), as `pnpm test:frontend` builds against them.
 */
const root = resolve(__dirname, '..', 'node_modules', '@antelopejs')

/**
 * The test files that mount components, which need them compiled for the
 * browser: a server-render compile leaves out their event handlers.
 */
const clientTests = [
	'tests/clientNavigation.test.ts',
	'tests/apiErrorPresentation.test.ts',
	'tests/connectionStatus.test.ts',
	'tests/databaseSwitcher.test.ts',
	'tests/accessBar.test.ts',
	'tests/lockedPages.test.ts',
	'tests/externalBrowser.test.ts',
	'tests/editRequest.test.ts',
	'tests/diagramDrop.test.ts',
	'tests/queryConsoleBoard.test.ts',
	'tests/rowDrawer.test.ts',
	'tests/dataGrid.test.ts',
]

export default defineConfig({
	plugins: [vue(), backendBoundary()],
	resolve: {
		alias: {
			'#dms/frontend-module': resolve(
				root,
				'dms-frontend/templates/vue/frontend-module.ts',
			),
			'#dms-core': resolve(root, 'dms/frontend-vue/layers/dms-core'),
			'#dms-ui': resolve(root, 'dms/frontend-vue/layers/dms-ui'),
			vue: resolve(__dirname, 'node_modules/vue'),
			'@unhead/vue': resolve(__dirname, 'node_modules/@unhead/vue'),
			'@inertiajs/vue3': resolve(__dirname, 'tests/fixtures/inertia.ts'),
			'vue-i18n': resolve(__dirname, 'tests/fixtures/vueI18n.ts'),
		},
	},
	test: {
		...testTimeouts,
		projects: [
			{
				extends: true,
				test: {
					name: 'server',
					environment: 'node',
					include: ['tests/**/*.test.ts'],
					exclude: clientTests,
				},
			},
			{
				extends: true,
				test: {
					name: 'client',
					environment: './tests/fixtures/clientTransform.ts',
					include: clientTests,
				},
			},
		],
	},
})
