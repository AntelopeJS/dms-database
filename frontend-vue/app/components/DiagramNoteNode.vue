<script setup lang="ts">
import { useNode } from '@vue-flow/core'
import { onClickOutside } from '@vueuse/core'
import type { NoteNodeData } from '../build/diagram/graph'

const props = defineProps<{
	data: NoteNodeData
	selected?: boolean
	/** Set by Vue Flow once it has measured the node. */
	dimensions?: { width: number; height: number }
}>()

const root = useTemplateRef<HTMLElement>('root')
const textarea = useTemplateRef<{ textareaRef: HTMLTextAreaElement | null }>(
	'textarea',
)
const editing = ref(false)
const textBuffer = ref(props.data.text)

watch(
	() => props.data.text,
	(value) => {
		if (!editing.value) textBuffer.value = value
	},
)

const { node } = useNode()

/**
 * Keeps a note mounted while it is written, even out of view: Vue Flow
 * unmounts every node out of view but a dragged one.
 */
function keepMounted(isEditing: boolean) {
	node.dragging = isEditing
}

watch(editing, keepMounted)

let focusPending = false

function focusField() {
	const field = textarea.value?.textareaRef
	if (!focusPending || !field || !editing.value) return
	field.focus()
	if (document.activeElement !== field) return
	focusPending = false
	field.setSelectionRange(field.value.length, field.value.length)
}

watch(() => props.dimensions?.width, focusField, { flush: 'post' })

async function startEdit() {
	if (editing.value) return
	textBuffer.value = props.data.text
	editing.value = true
	focusPending = true
	await nextTick()
	focusField()
}

function commitText() {
	if (!editing.value) return
	editing.value = false
	focusPending = false
	if (textBuffer.value !== props.data.text) {
		props.data.onTextChange(props.data.noteId, textBuffer.value)
	}
	props.data.onEditEnd(props.data.noteId)
}

onClickOutside(root, () => {
	if (editing.value) commitText()
})

onMounted(async () => {
	if (props.data.autoEdit) await startEdit()
})
</script>

<template>
	<div
		ref="root"
		class="bg-warning/10 border-warning/40 text-toned border-thin relative flex flex-col overflow-hidden rounded-sm shadow-sm backdrop-blur-(--dms-blur-chrome)"
		:class="{ 'ring-warning ring-2': selected || editing }"
		:style="{ width: `${data.width}px`, height: `${data.height}px` }"
		@dblclick="startEdit"
	>
		<div
			class="text-warning flex h-7 shrink-0 cursor-grab items-center gap-1.5 px-3"
		>
			<UIcon name="i-ph-note-pencil" class="size-3.5" />
			<span class="text-3xs font-label font-semibold tracking-widest uppercase">
				{{ $t('dms_database.diagram.notes.label') }}
			</span>
			<UButton
				v-if="selected || editing"
				color="warning"
				variant="ghost"
				size="xs"
				icon="i-ph-trash"
				:ui="{ leadingIcon: 'size-3.5' }"
				class="nodrag hover:bg-warning/20 ml-auto rounded p-0.5"
				:aria-label="$t('dms_database.diagram.notes.delete')"
				:title="$t('dms_database.diagram.notes.delete')"
				@pointerdown.stop
				@click.stop="data.onDelete(data.noteId)"
			/>
		</div>
		<UTextarea
			v-if="editing"
			ref="textarea"
			v-model="textBuffer"
			variant="none"
			class="nodrag nowheel flex w-full flex-1 items-stretch"
			:ui="{
				base: 'text-toned h-full resize-none rounded-none px-3 pt-0 pb-3 text-xs leading-normal md:text-xs md:leading-normal',
			}"
			:placeholder="$t('dms_database.diagram.notes.placeholder')"
			@blur="commitText"
			@keydown.escape.prevent.stop="commitText"
		/>
		<div
			v-else
			class="w-full flex-1 cursor-text overflow-auto px-3 pb-3 text-xs leading-normal break-words whitespace-pre-wrap"
			:class="data.text ? '' : 'text-dimmed'"
		>
			{{ data.text || $t('dms_database.diagram.notes.placeholder') }}
		</div>
	</div>
</template>
