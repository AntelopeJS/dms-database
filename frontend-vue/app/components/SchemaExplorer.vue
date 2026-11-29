<script setup lang="ts">
import SchemaExplorerPanel from '../build/components/SchemaExplorerPanel.vue'
import {
	type ExplorerView,
	explorerScope,
	type SchemaExplorerSource,
} from '../build/source/explorerSource'

defineProps<{
	/** What the explorer shows: schema and rows given by the caller, or a connection of the project. */
	source: SchemaExplorerSource
	/** Hides the explorer's own Diagram and Data switch, for a caller that binds `view` and draws its own. */
	hideViewSwitch?: boolean
}>()
/** Whether the explorer shows the diagram of the schema or the rows of its tables: the diagram when the caller binds none. */
const view = defineModel<ExplorerView>('view', { default: 'diagram' })
/** The table the data view shows and the diagram selects, set by what the user opens. */
const table = defineModel<string | undefined>('table')
</script>

<template>
	<SchemaExplorerPanel
		:key="explorerScope(source)"
		v-model:view="view"
		v-model:table="table"
		:source="source"
		:hide-view-switch="hideViewSwitch"
	/>
</template>
