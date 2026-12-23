<script setup lang="ts">
import {
	cellLabel,
	cellText,
	draftText,
	isStructured,
} from '../build/data/cellValues'
import { CELL_STATES } from '../build/data/cellStates'
import { READ_ONLY_REASON } from '../build/data/readOnlyReason'
import {
	type CellValue,
	isBoolean,
	isNumber as isNumberValue,
	isObject,
} from '../build/utils/values'
import type { ColumnRole } from '../build/utils/fieldTypes'

const props = defineProps<{
	/** Where the cell is in the page, as `cellPosition` writes it. */
	position: string
	/** The row's id, null when it holds none and takes no edit. */
	rowId: string | null
	/** The column's name, which names the editor for assistive technology. */
	column: string
	value: CellValue
	role: ColumnRole
	editable: boolean
}>()

const emit = defineEmits<{
	select: []
	'start-edit': []
	commit: [draft: string | boolean, source: 'enter' | 'blur']
	cancel: []
}>()

const readOnlyReason = inject(READ_ONLY_REASON, ref<string | null>(null))
const states = inject(CELL_STATES)
const active = computed(() => states?.active.get(props.position))
const editing = computed(() => active.value?.editing ?? false)
const staged = computed(() => states?.staged(props.rowId, props.column))
const shown = computed(() => (staged.value ? staged.value.after : props.value))
const isNull = computed(() => shown.value === null || shown.value === undefined)
const isEmptyText = computed(() => shown.value === '')
const structured = computed(() => isStructured(shown.value))
const isNumber = computed(() => isNumberValue(shown.value))
const sizeTag = computed(() => {
	const value = shown.value
	if (!structured.value || !isObject(value)) return ''
	const size = Object.keys(value).length
	return Array.isArray(value) ? `[${size}]` : `{${size}}`
})

const draft = ref('')
const boolDraft = ref(false)
const textInput = useTemplateRef<{ inputRef: HTMLInputElement | null }>(
	'textInput',
)
const BOOLEAN_ITEMS = [
	{ label: 'true', value: true },
	{ label: 'false', value: false },
]
const cancelling = ref(false)

watch(editing, async (isEditing) => {
	if (!isEditing) return
	cancelling.value = false
	if (isBoolean(shown.value)) boolDraft.value = shown.value
	else draft.value = draftText(shown.value)
	await nextTick()
	const field = textInput.value?.inputRef
	field?.focus()
	field?.select()
})

function commit(source: 'enter' | 'blur') {
	if (cancelling.value) return
	emit('commit', isBoolean(shown.value) ? boolDraft.value : draft.value, source)
}

function cancel() {
	cancelling.value = true
	emit('cancel')
}
</script>

<template>
	<div
		:data-cell="position"
		class="relative"
		:class="[
			active?.invalid
				? 'ring-error ring-2 ring-inset'
				: active?.focused
					? 'ring-primary ring-2 ring-inset'
					: '',
			staged ? 'bg-warning/10' : editing ? 'bg-primary/5' : '',
			readOnlyReason ? 'cursor-not-allowed' : 'cursor-default',
		]"
		:title="
			staged
				? $t('dms_database.data.grid.staged_title', {
						before: cellLabel(staged.before),
					})
				: (readOnlyReason ?? undefined)
		"
		@click="emit('select')"
		@dblclick="editable && emit('start-edit')"
	>
		<template v-if="editing">
			<USelect
				v-if="typeof shown === 'boolean'"
				v-model="boolDraft"
				:items="BOOLEAN_ITEMS"
				default-open
				variant="none"
				class="bg-default text-default font-label h-auto w-full rounded-none px-2 py-1 text-xs md:text-xs"
				:aria-label="$t('dms_database.data.grid.edit_cell', { column })"
				@change="commit('enter')"
				@keydown.stop
				@blur="commit('blur')"
			/>
			<UInput
				v-else
				ref="textInput"
				v-model="draft"
				type="text"
				variant="none"
				class="w-full"
				:ui="{
					base: 'bg-default text-default rounded-none px-2 py-1 font-label text-xs md:text-xs',
				}"
				:aria-label="$t('dms_database.data.grid.edit_cell', { column })"
				:title="$t('dms_database.data.grid.null_hint')"
				:aria-invalid="active?.invalid ? true : undefined"
				@keydown.enter.prevent="commit('enter')"
				@keydown.esc.stop="cancel"
				@keydown.stop
				@blur="commit('blur')"
			/>
			<span
				v-if="active?.invalid"
				class="bg-error text-inverted text-2xs absolute top-full left-0 z-20 mt-1 rounded px-2 py-1 whitespace-nowrap shadow"
			>
				{{ active.invalid }}
			</span>
		</template>
		<div
			v-else
			class="flex items-center gap-1.5 overflow-hidden px-2.5 py-1 whitespace-nowrap"
			:class="isNumber ? 'justify-end' : ''"
		>
			<s v-if="staged" class="text-dimmed font-label text-xs">
				{{ cellLabel(staged.before) }}
			</s>
			<span
				v-if="isNull"
				class="text-dimmed text-3xs border-thin font-label rounded border-dashed border-current px-1"
			>
				null
			</span>
			<span
				v-else-if="isEmptyText"
				class="text-dimmed font-label text-xs"
				:title="$t('dms_database.data.grid.empty_text')"
			>
				""
			</span>
			<template v-else-if="structured">
				<span
					class="bg-elevated text-muted text-3xs font-label shrink-0 rounded px-1"
				>
					{{ sizeTag }}
				</span>
				<span
					class="text-muted font-label overflow-hidden text-xs text-ellipsis"
				>
					{{ cellText(shown) }}
				</span>
			</template>
			<span
				v-else
				class="font-label overflow-hidden text-xs text-ellipsis tabular-nums"
				:class="[
					role === 'key'
						? 'text-muted'
						: role === 'relation'
							? 'text-primary'
							: 'text-toned',
					staged ? 'text-highlighted font-medium' : '',
				]"
			>
				{{ cellText(shown) }}
			</span>
			<UIcon
				v-if="role === 'relation' && !isNull"
				name="i-ph-arrow-up-right"
				class="text-primary size-3 shrink-0"
			/>
		</div>
	</div>
</template>
