<script setup lang="ts">
import { useDatabaseConnections } from '../build/composables/useDatabaseConnections'
import {
	confirmLeave,
	pendingUnsavedChanges,
} from '#dms-ui/app/entries/composables/unsaved-changes/registry'
import { forgetBrowserTabs } from '../build/composables/useDataBrowserTabs'
import { useLockedPages } from '../build/composables/useLockedPages'
import { useSelectionRecheck } from '../build/composables/useSelectionRecheck'
import {
	ONBOARDING_KEY,
	type PublicOnboarding,
} from '../build/data/assistantOnboarding'
import {
	accessOf,
	badgeOf,
	databaseOptions,
	focusTarget,
	iconOf,
	nameOf,
	subtitleOf,
} from '../build/data/databaseOptions'
import DatabaseSubtitle from '../build/components/DatabaseSubtitle.vue'
import DatabaseSwitcherRow from '../build/components/DatabaseSwitcherRow.vue'

const props = defineProps<{ collapsed?: boolean }>()

const KEYS = 'dms_database.connections.switcher'
const { t } = useI18n()
const route = useDmsRoute()
const { connections, selected, select, recheck } = useDatabaseConnections()
const onboarding = inject<PublicOnboarding | null>(ONBOARDING_KEY, null)
useLockedPages(selected)
useSelectionRecheck(recheck)

const isOpen = ref(false)
const switchingId = ref<string | null>(null)

const options = computed(() =>
	databaseOptions(connections.value, selected.value?.id, t),
)
const selectedName = computed(() =>
	selected.value ? nameOf(selected.value, t) : '',
)
const triggerCaption = computed(() =>
	selected.value ? subtitleOf(selected.value, t) : t(`${KEYS}.label`),
)
const triggerBadge = computed(() =>
	selected.value ? badgeOf(selected.value, t) : null,
)
const triggerAccess = computed(() =>
	selected.value ? accessOf(selected.value, t) : null,
)
const triggerLabel = computed(() => selectedName.value || t(`${KEYS}.label`))
const triggerIcon = computed(() => iconOf(selected.value))
const canConnect = computed(() => onboarding?.isAvailable === true)
const popoverPlacement = computed(() =>
	props.collapsed
		? { side: 'right' as const, align: 'start' as const, sideOffset: 12 }
		: { side: 'bottom' as const, align: 'start' as const, sideOffset: 6 },
)

/**
 * The popover stays open until the page reloads on the new database. A switch
 * the server refuses keeps the page, so the changes the user agreed to lose are
 * still there: leaving asks about them again.
 */
async function pick(id: string) {
	const target = options.value.find((option) => option.id === id)
	if (!target || target.unavailable !== null) return
	if (switchingId.value || id === selected.value?.id) return
	switchingId.value = id
	const unsaved = pendingUnsavedChanges()
	if (!(await confirmLeave()) || !(await select(id))) {
		for (const form of unsaved) form.released = false
		switchingId.value = null
		return
	}
	forgetBrowserTabs()
	window.location.assign(route.path)
}

function moveFocus(event: KeyboardEvent) {
	const list = event.currentTarget
	if (!(list instanceof HTMLElement)) return
	const rows = [...list.querySelectorAll<HTMLButtonElement>('button:enabled')]
	const target = focusTarget(
		rows.findIndex((row) => row === document.activeElement),
		rows.length,
		event.key,
	)
	if (target === undefined) return
	event.preventDefault()
	rows[target]?.focus()
}

function connect() {
	isOpen.value = false
	onboarding?.open('connect-database')
}
</script>

<template>
	<div v-if="connections.length > 0" class="pb-2" data-database-switcher>
		<UPopover v-model:open="isOpen" :content="popoverPlacement">
			<UTooltip
				:text="`${t(`${KEYS}.label`)}: ${selectedName}`"
				:disabled="!collapsed"
				:content="{ side: 'right' }"
			>
				<UButton
					color="neutral"
					variant="ghost"
					class="border-default bg-elevated text-highlighted hover:border-accented hover:bg-elevated focus-visible:ring-primary border-thin relative gap-2.5 rounded-md text-left font-normal duration-150 focus-visible:ring-2"
					:class="
						collapsed ? 'size-9 justify-center p-1' : 'w-full px-2.5 py-2.25'
					"
					:aria-label="`${t(`${KEYS}.label`)}: ${selectedName}`"
					:aria-busy="switchingId !== null || undefined"
				>
					<span
						class="text-inverted inline-flex size-6.5 shrink-0 items-center justify-center rounded-md bg-(image:--dms-workspace-mark-image)"
					>
						<UIcon
							:name="switchingId !== null ? 'i-ph-spinner-gap' : triggerIcon"
							class="size-4"
							:class="{ 'animate-spin': switchingId !== null }"
						/>
					</span>
					<template v-if="!collapsed">
						<span class="flex min-w-0 flex-1 flex-col leading-tight">
							<DatabaseSubtitle
								:text="triggerCaption"
								:access="triggerAccess"
								class="text-primary text-3xs font-label tracking-widest uppercase"
							/>
							<span class="flex min-w-0 items-center gap-1.5">
								<span
									class="text-highlighted min-w-0 truncate text-sm font-semibold"
									data-database-trigger-name
								>
									{{ triggerLabel }}
								</span>
								<UBadge
									v-if="triggerBadge"
									:label="triggerBadge.label"
									:color="triggerBadge.tone"
									variant="subtle"
									size="sm"
									class="shrink-0"
								/>
							</span>
						</span>
						<UIcon
							name="i-ph-caret-up-down"
							class="text-dimmed ml-auto size-4 shrink-0"
						/>
					</template>
				</UButton>
			</UTooltip>

			<template #content>
				<div class="flex w-72 flex-col gap-1 p-1.5">
					<p class="text-dimmed text-2xs px-2 pt-1 pb-0.5">
						{{ t(`${KEYS}.menu`) }}
					</p>
					<ul
						class="m-0 flex max-h-72 list-none flex-col gap-0.5 overflow-y-auto p-0"
						:aria-label="t(`${KEYS}.title`)"
						@keydown="moveFocus"
					>
						<li v-for="option in options" :key="option.id">
							<DatabaseSwitcherRow
								:option="option"
								:is-switching="switchingId === option.id"
								:is-disabled="switchingId !== null"
								@select="pick"
							/>
						</li>
					</ul>
					<template v-if="canConnect">
						<USeparator class="my-0.5" />
						<UButton
							color="primary"
							variant="ghost"
							size="sm"
							icon="i-ph-plus"
							class="justify-start"
							:disabled="switchingId !== null"
							@click="connect"
						>
							{{ t(`${KEYS}.connect`) }}
						</UButton>
					</template>
				</div>
			</template>
		</UPopover>
	</div>
</template>
