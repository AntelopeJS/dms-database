<script setup lang="ts">
import {
	CROSS_INSTANCE_VALUE,
	DEFAULT_INSTANCE_VALUE,
	instanceBadge,
} from '../build/composables/useDataBrowserTabs'
import { browseSelectionQuery } from '../build/composables/useDataBrowserGrid'
import {
	cellLabel,
	cellText,
	draftText,
	isStructured,
	isWideValue,
	parseDraft,
	parseJsonDraft,
} from '../build/data/cellValues'
import {
	type CellRow as GridRow,
	type CellValue,
	isText,
	ownValue,
} from '../build/utils/values'
import { useStagedEdits } from '../build/data/stagedEdits'
import type { TableSummary } from '../build/composables/useDatabaseSchemas'
import type { BrowserTab } from '../build/composables/useDataBrowserTabs'
import type { GridColumn } from '../build/composables/useDataBrowserGrid'
import { tableLink } from '../build/utils/databaseLinks'
import { describeRuntimeType } from '../build/utils/fieldTypes'
import DrawerTabs from './DrawerTabs.vue'

interface RowReference {
	schema: string
	table: string
	field: string
	/** The column of this row the relation points at. */
	toField: string
	/** Whether `field` holds a list of keys, which no filter compares. */
	many: boolean
	count: number
}

type DrawerTab = 'fields' | 'json' | 'references'

const props = withDefaults(
	defineProps<{
		tab: BrowserTab
		row: GridRow
		rowId: string | null
		columns: GridColumn[]
		table?: TableSummary
		readOnly: boolean
		/** Whether the rows pointing at this one are offered. */
		showReferences?: boolean
		onStage: (rowId: string, field: string, value: CellValue) => void
		onReview: () => void
	}>(),
	{ showReferences: true },
)

const emit = defineEmits<{ success: [] }>()

const { t, n } = useI18n()
const staged = useStagedEdits()

const active = ref<DrawerTab>('fields')
const drafts = reactive(new Map<string, string>())
const errors = reactive<Record<string, string>>({})

const relations = computed(
	() =>
		new Map(
			(props.table?.relations ?? []).map((relation) => [
				relation.fromField,
				relation,
			]),
		),
)

function valueOf(field: string): CellValue {
	if (!props.rowId) return ownValue(props.row, field)
	const cell = staged.get(props.tab.id, props.rowId, field)
	return cell ? cell.after : ownValue(props.row, field)
}

const fields = computed(() =>
	props.columns.map((column) => {
		const relation = relations.value.get(column.name)
		const value = valueOf(column.name)
		return {
			name: column.name,
			column,
			value,
			key: column.isPrimaryKey,
			relation,
			structured: isStructured(value),
			wide: isWideValue(ownValue(props.row, column.name)),
			type: relation
				? relation.toTable
				: describeRuntimeType(column.type, column.name).label,
			icon: column.isPrimaryKey
				? 'i-ph-key'
				: relation
					? 'i-ph-arrow-right'
					: describeRuntimeType(column.type, column.name).icon,
			staged: props.rowId
				? staged.get(props.tab.id, props.rowId, column.name)
				: undefined,
			editable:
				!props.readOnly &&
				!column.isPrimaryKey &&
				column.name !== '_instance' &&
				props.rowId !== null,
		}
	}),
)

const pending = computed(() =>
	props.rowId ? staged.rowCount(props.tab.id, props.rowId) : 0,
)
const tabPending = computed(() => staged.count(props.tab.id))
const stagedRow = computed(() =>
	Object.fromEntries(
		props.columns.map((column) => [column.name, valueOf(column.name)]),
	),
)
const json = computed(() => JSON.stringify(stagedRow.value, null, 2))

function draftOf(field: string, value: CellValue): string {
	return (
		drafts.get(field) ??
		(isStructured(value) ? JSON.stringify(value, null, 2) : draftText(value))
	)
}

function commit(field: (typeof fields.value)[number]) {
	const draft = drafts.get(field.name)
	if (draft === undefined || !props.rowId) return
	Reflect.deleteProperty(errors, field.name)
	if (field.structured) {
		const result = parseJsonDraft(draft)
		if (!result.ok) {
			errors[field.name] =
				result.reason === 'not_structured'
					? t('dms_database.data.json.not_structured')
					: t('dms_database.data.row.invalid_json')
			return
		}
		props.onStage(props.rowId, field.name, result.value)
	} else {
		const result = parseDraft(draft, field.value, field.column.type)
		if (!result.ok) {
			errors[field.name] = t(`dms_database.data.grid.invalid_${result.reason}`)
			return
		}
		if (!result.unchanged) props.onStage(props.rowId, field.name, result.value)
	}
	drafts.delete(field.name)
}

function controlId(field: string): string {
	return `dms-database-row-field-${field.replace(/[^\w-]/g, '_')}`
}

function setNull(field: string) {
	if (!props.rowId) return
	drafts.delete(field)
	Reflect.deleteProperty(errors, field)
	props.onStage(props.rowId, field, null)
}

function setBoolean(field: string, value: boolean) {
	if (props.rowId) props.onStage(props.rowId, field, value)
}

const referencesRead = useApiData<{ items: RowReference[] }>(
	() =>
		props.rowId && props.showReferences
			? '/api/database/browse/references'
			: null,
	{
		query: () => ({ ...browseSelectionQuery(props.tab), id: props.rowId }),
		immediate: false,
		server: false,
	},
)
const references = computed(() => referencesRead.data.value?.items ?? null)
const referencesFailed = computed(() => referencesRead.status.value === 'error')

function loadReferences() {
	void referencesRead.execute()
}

onMounted(loadReferences)

const referenceTotal = computed(() =>
	(references.value ?? []).reduce((sum, reference) => sum + reference.count, 0),
)

const tabs = computed(() => {
	const items: { value: DrawerTab; label: string; badge?: number }[] = [
		{
			value: 'fields',
			label: t('dms_database.data.row.fields'),
			badge: props.columns.length,
		},
		{ value: 'json', label: t('dms_database.data.row.json') },
	]
	if (props.showReferences)
		items.push({
			value: 'references',
			label: t('dms_database.data.row.references'),
			badge: referenceTotal.value,
		})
	return items
})

const scope = computed(() => {
	const badge = instanceBadge(
		props.tab.instance,
		t('dms_database.data.scope.all'),
	)
	return `${props.tab.schema}.${props.tab.table}${badge ? ` ${badge}` : ''}`
})

/** The named instance the row lives in, for its links; a row read across instances says its own. */
const scopedInstance = computed(() => {
	const { instance } = props.tab
	if (instance === DEFAULT_INSTANCE_VALUE) return undefined
	if (instance !== CROSS_INSTANCE_VALUE) return instance
	const own = ownValue(props.row, '_instance')
	return isText(own) && own ? own : undefined
})
</script>

<template>
	<div class="flex w-full min-w-0 flex-1 flex-col gap-4">
		<header class="grid gap-3">
			<p
				class="text-muted font-label flex min-w-0 items-start gap-1.5 text-xs"
				data-row-scope
			>
				<UIcon name="i-ph-table" class="mt-px size-3.5 shrink-0" />
				<span class="min-w-0 [overflow-wrap:anywhere]">{{ scope }}</span>
			</p>
			<DrawerTabs v-model="active" :items="tabs" />
		</header>

		<div class="min-w-0">
			<div v-if="active === 'fields'" class="flex flex-col">
				<DmsFieldRow
					v-for="field in fields"
					:key="field.name"
					:layout="field.wide ? 'stack' : 'form'"
					:data-field-row="field.name"
					:inset="false"
					spacing="row"
					:label-for="field.editable ? controlId(field.name) : undefined"
				>
					<template #label>
						<span class="font-label">{{ field.name }}</span>
					</template>
					<template #details>
						<p
							class="font-label mt-0.5 flex items-center gap-1 text-xs leading-normal"
							:class="
								field.key
									? 'text-warning'
									: field.relation
										? 'text-primary'
										: 'text-muted'
							"
						>
							<UIcon :name="field.icon" class="size-3 shrink-0" />
							{{
								field.key ? t('dms_database.inspector.primary_key') : field.type
							}}
						</p>
						<p
							v-if="field.staged"
							class="text-warning font-label mt-0.5 text-xs leading-normal break-all"
						>
							{{
								t('dms_database.data.row.was', {
									value: cellLabel(field.staged.before),
								})
							}}
						</p>
					</template>

					<p
						v-if="!field.editable"
						class="text-muted font-label pt-1.5 text-xs break-all"
					>
						{{ cellLabel(field.value) }}
						<span v-if="field.key" class="text-dimmed font-sans">
							· {{ t('dms_database.data.row.not_editable') }}
						</span>
					</p>
					<UFormField
						v-else
						:name="field.name"
						:error="errors[field.name] ?? false"
						:data-field="field.name"
						class="min-w-0"
					>
						<div
							class="flex min-w-0 gap-2"
							:class="field.wide ? 'items-start' : 'min-h-8 items-center'"
						>
							<div class="min-w-0 flex-1">
								<DmsInputSwitch
									v-if="typeof field.value === 'boolean'"
									:id="controlId(field.name)"
									:model-value="field.value"
									@update:model-value="setBoolean(field.name, Boolean($event))"
								/>
								<DmsInputTextarea
									v-else-if="field.wide"
									:id="controlId(field.name)"
									:model-value="draftOf(field.name, field.value)"
									:rows="field.structured ? 4 : 2"
									autoresize
									class="font-label w-full"
									:class="{ 'text-xs': field.structured }"
									:color="
										errors[field.name]
											? 'error'
											: field.staged
												? 'warning'
												: 'primary'
									"
									:highlight="Boolean(field.staged || errors[field.name])"
									@update:model-value="drafts.set(field.name, String($event))"
									@blur="commit(field)"
								/>
								<DmsInputText
									v-else
									:id="controlId(field.name)"
									:model-value="draftOf(field.name, field.value)"
									:title="t('dms_database.data.grid.null_hint')"
									:placeholder="
										field.value === null || field.value === undefined
											? 'null'
											: undefined
									"
									class="font-label w-full"
									:color="
										errors[field.name]
											? 'error'
											: field.staged
												? 'warning'
												: 'primary'
									"
									:highlight="Boolean(field.staged || errors[field.name])"
									@update:model-value="drafts.set(field.name, String($event))"
									@blur="commit(field)"
									@keydown.enter.prevent="commit(field)"
								/>
							</div>
							<div class="flex w-8 shrink-0 justify-center" data-null-slot>
								<UButton
									v-if="field.value !== null && field.value !== undefined"
									icon="i-ph-circle-dashed"
									size="sm"
									color="neutral"
									variant="ghost"
									square
									:title="t('dms_database.data.row.set_null')"
									:aria-label="t('dms_database.data.row.set_null')"
									@click="setNull(field.name)"
								/>
							</div>
						</div>
						<template v-if="errors[field.name]" #error="{ error }">
							<DmsFormErrorText :error />
						</template>
					</UFormField>
					<DmsAutoLink
						v-if="
							field.relation &&
							field.value !== null &&
							field.value !== undefined
						"
						:to="
							tableLink('data', {
								schema: field.relation.toSchema,
								table: field.relation.toTable,
								instance:
									field.relation.toSchema === tab.schema
										? scopedInstance
										: undefined,
								match: field.relation.many
									? undefined
									: {
											field: field.relation.toField,
											value: cellText(field.value),
										},
							})
						"
						class="text-primary inline-flex items-center gap-1 justify-self-start text-xs hover:underline"
						@click="emit('success')"
					>
						<UIcon name="i-ph-arrow-square-out" class="size-3" />
						{{
							t('dms_database.data.row.open_relation', {
								table: field.relation.toTable,
							})
						}}
					</DmsAutoLink>
				</DmsFieldRow>
			</div>

			<DmsCodeSnippet
				v-else-if="active === 'json'"
				:code="json"
				language="json"
			/>

			<div v-else class="grid gap-2">
				<DmsEmptyState
					v-if="referencesFailed"
					size="sm"
					variant="error"
					:title="t('dms_database.data.row.references_failed')"
					:actions="[
						{ label: t('dms_database.common.retry'), onClick: loadReferences },
					]"
				/>
				<DmsEmptyState
					v-else-if="references && references.length === 0"
					size="sm"
					:title="t('dms_database.data.row.references_none')"
				/>
				<DmsAutoLink
					v-for="reference in references ?? []"
					:key="`${reference.schema}.${reference.table}.${reference.field}`"
					:to="
						tableLink('data', {
							schema: reference.schema,
							table: reference.table,
							instance:
								reference.schema === tab.schema ? scopedInstance : undefined,
							match: reference.many
								? undefined
								: {
										field: reference.field,
										value: cellText(ownValue(row, reference.toField)),
									},
						})
					"
					class="border-default hover:bg-elevated/50 border-thin font-label flex items-center gap-2 rounded-md px-3 py-2 text-xs"
					@click="emit('success')"
				>
					<UIcon name="i-ph-table" class="text-primary size-3.5" />
					<span class="text-toned">
						{{
							reference.schema === tab.schema
								? reference.table
								: `${reference.schema}.${reference.table}`
						}}
					</span>
					<span class="text-dimmed ml-auto text-xs">
						{{
							t(
								'dms_database.data.row.reference_count',
								{ count: n(reference.count), field: reference.field },
								reference.count,
							)
						}}
					</span>
				</DmsAutoLink>
			</div>
		</div>

		<DmsContainerFooter
			v-if="!readOnly"
			data-row-footer
			class="min-h-14"
			justify="between"
		>
			<span class="text-dimmed flex items-center gap-1.5 text-xs">
				<span v-if="pending" class="bg-warning rounded-pill size-1.5" />
				{{
					pending
						? t('dms_database.data.tabs.unsaved', pending)
						: t('dms_database.data.row.no_change')
				}}
			</span>
			<UButton
				v-if="tabPending > 0"
				size="sm"
				icon="i-ph-check"
				:label="t('dms_database.data.save.review', tabPending)"
				@click="onReview"
			/>
		</DmsContainerFooter>
	</div>
</template>
