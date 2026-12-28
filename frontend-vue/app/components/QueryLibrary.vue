<script setup lang="ts">
import {
	groupByDay,
	HISTORY_KEPT,
	RUN_DOT_CLASSES,
	runKind,
} from '../build/query/runs'
import { describeTarget, runTarget } from '../build/query/target'
import type {
	HistoryEntry,
	SavedQuery,
} from '../build/composables/useQueryStore'

type LibraryTab = 'history' | 'saved' | 'team'

/** Runs drawn with the page, more than the column shows at once; the others follow once the browser is idle. */
const FIRST_RUNS = 50
const DRAW_ALL_WITHIN_MS = 1000

const props = defineProps<{
	history: HistoryEntry[]
	saved: SavedQuery[]
	team: SavedQuery[]
	/** The saved query open in the editor. */
	activeSavedId: string | null
	activeHistoryId: string | null
	loading: boolean
}>()

const emit = defineEmits<{
	'open-history': [entry: HistoryEntry]
	'save-history': [entry: HistoryEntry]
	'open-saved': [query: SavedQuery]
	'edit-saved': [query: SavedQuery]
	'delete-saved': [query: SavedQuery]
	'clear-history': []
}>()

const { t, n } = useI18n()
const { dateTimeFormat } = useRegionalFormat()

const tab = ref<LibraryTab>('history')
const search = ref('')

const tabs = computed(() => [
	{ value: 'history', label: t('dms_database.query.library.history') },
	{
		value: 'saved',
		label: t('dms_database.query.library.saved'),
		badge: props.saved.length,
	},
	{
		value: 'team',
		label: t('dms_database.query.library.team'),
		badge: props.team.length,
	},
])

function matches(...texts: (string | undefined)[]): boolean {
	const needle = search.value.trim().toLowerCase()
	return !needle || texts.some((text) => text?.toLowerCase().includes(needle))
}

const runs = computed(() =>
	props.history.map((entry) => ({
		entry,
		target: describeTarget(runTarget(entry)),
	})),
)

const drawsAll = ref(false)

function drawAll() {
	drawsAll.value = true
}

onMounted(() => {
	if ('requestIdleCallback' in globalThis)
		requestIdleCallback(drawAll, { timeout: DRAW_ALL_WITHIN_MS })
	else setTimeout(drawAll)
})

const foundRuns = computed(() =>
	runs.value.filter(({ entry, target }) =>
		matches(entry.source, entry.error, target),
	),
)

const historyGroups = computed(() =>
	groupByDay(
		drawsAll.value ? foundRuns.value : foundRuns.value.slice(0, FIRST_RUNS),
		({ entry }) => entry.executedAt,
		regionalDayKey,
	).map((group) => ({ ...group, label: dayLabel(group.date) })),
)

/** "Today", "Yesterday" or the date. */
function dayLabel(date: Date): string {
	const daysAgo = regionalDayNumber(new Date()) - regionalDayNumber(date)
	if (daysAgo === 0) return t('dms_database.query.library.today')
	if (daysAgo === 1) return t('dms_database.query.library.yesterday')
	return dateTimeFormat({ day: 'numeric', month: 'short' }).format(date)
}

const savedItems = computed(() =>
	(tab.value === 'team' ? props.team : props.saved).filter((query) =>
		matches(query.name, query.description, query.source, query.ownerName),
	),
)

function time(iso: string): string {
	return dateTimeFormat({ hour: '2-digit', minute: '2-digit' }).format(
		new Date(iso),
	)
}

function runMeta(entry: HistoryEntry): string {
	if (entry.status === 'error')
		return entry.error ?? t('dms_database.query.library.failed')
	const outcome = entry.mutation
		? t(
				'dms_database.query.library.changed',
				{ count: n(entry.rowCount) },
				entry.rowCount,
			)
		: t(
				'dms_database.query.library.rows',
				{ count: n(entry.rowCount) },
				entry.rowCount,
			)
	return `${time(entry.executedAt)} · ${n(entry.durationMs)} ms · ${outcome}`
}

function savedMeta(query: SavedQuery): string {
	const date = dateTimeFormat({ day: 'numeric', month: 'short' }).format(
		new Date(query.updatedAt ?? query.createdAt),
	)
	return query.ownerName ? `${query.ownerName} · ${date}` : date
}

function initials(name?: string): string {
	return (name ?? '?')
		.split(/\s+/)
		.map((part) => part[0] ?? '')
		.join('')
		.slice(0, 2)
		.toUpperCase()
}
</script>

<template>
	<DmsCardPanel :padded="false" class="flex min-h-0 flex-col overflow-hidden">
		<div class="border-default border-b-thin px-3 pt-2">
			<UTabs
				v-model="tab"
				:items="tabs"
				variant="link"
				size="sm"
				:content="false"
			/>
		</div>
		<div class="p-3 pb-2">
			<UInput
				v-model="search"
				icon="i-ph-magnifying-glass"
				size="sm"
				class="w-full"
				:placeholder="t('dms_database.query.library.search')"
			/>
		</div>

		<div class="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
			<template v-if="tab === 'history'">
				<section v-for="group in historyGroups" :key="group.key" class="mb-2">
					<DmsEyebrowLabel :label="group.label" class="px-2 pt-2 pb-1" />
					<div
						v-for="{ entry, target } in group.items"
						:key="entry.id"
						class="group/run focus-within:bg-elevated hover:bg-elevated relative grid cursor-pointer grid-cols-[auto_1fr_auto] items-start gap-x-2 rounded-md px-2 py-1.5"
						:class="entry.id === activeHistoryId ? 'bg-primary/10' : ''"
						role="button"
						tabindex="0"
						@click="emit('open-history', entry)"
						@keydown.enter.space.self.prevent="emit('open-history', entry)"
					>
						<span
							class="rounded-pill mt-1.5 size-2"
							:class="RUN_DOT_CLASSES[runKind(entry)]"
						/>
						<span class="min-w-0" :title="entry.source">
							<span
								v-if="target"
								class="text-highlighted font-label block truncate text-xs font-medium"
							>
								{{ target }}
							</span>
							<span
								class="text-muted text-2xs font-label line-clamp-2 break-all"
							>
								{{ entry.source }}
							</span>
						</span>
						<UButton
							icon="i-ph-star"
							color="neutral"
							variant="ghost"
							size="xs"
							class="opacity-0 group-focus-within/run:opacity-100 group-hover/run:opacity-100"
							:aria-label="t('dms_database.query.library.save')"
							:title="t('dms_database.query.library.save')"
							@click.stop="emit('save-history', entry)"
						/>
						<span
							class="text-2xs col-start-2 truncate"
							:class="entry.status === 'error' ? 'text-error' : 'text-dimmed'"
						>
							{{ runMeta(entry) }}
						</span>
					</div>
				</section>
				<DmsEmptyState
					v-if="historyGroups.length === 0 && !loading"
					size="sm"
					icon="i-ph-clock-counter-clockwise"
					:title="
						search
							? t('dms_database.query.library.no_match')
							: t('dms_database.query.library.history_empty')
					"
				/>
			</template>

			<template v-else>
				<div
					v-for="query in savedItems"
					:key="query.id"
					class="group/saved hover:bg-elevated focus-within:bg-elevated grid cursor-pointer gap-0.5 rounded-md px-2 py-2"
					:class="query.id === activeSavedId ? 'bg-primary/10' : ''"
					role="button"
					tabindex="0"
					@click="emit('open-saved', query)"
					@keydown.enter.space.self.prevent="emit('open-saved', query)"
				>
					<div class="flex items-center gap-2">
						<span class="text-highlighted text-md truncate font-medium">
							{{ query.name }}
						</span>
						<UBadge
							v-if="query.shared && tab === 'saved'"
							color="neutral"
							variant="outline"
							size="sm"
						>
							{{ t('dms_database.query.library.shared') }}
						</UBadge>
						<span
							v-if="tab === 'saved'"
							class="ml-auto flex opacity-0 group-focus-within/saved:opacity-100 group-hover/saved:opacity-100"
						>
							<UButton
								icon="i-ph-pencil-simple"
								color="neutral"
								variant="ghost"
								size="xs"
								:aria-label="t('dms_database.query.library.edit')"
								:title="t('dms_database.query.library.edit')"
								@click.stop="emit('edit-saved', query)"
							/>
							<UButton
								icon="i-ph-trash"
								color="error"
								variant="ghost"
								size="xs"
								:aria-label="t('dms_database.query.library.delete')"
								:title="t('dms_database.query.library.delete')"
								@click.stop="emit('delete-saved', query)"
							/>
						</span>
					</div>
					<p v-if="query.description" class="text-muted line-clamp-2 text-xs">
						{{ query.description }}
					</p>
					<span class="text-dimmed text-2xs flex items-center gap-1.5">
						<UAvatar
							v-if="tab === 'team'"
							:text="initials(query.ownerName)"
							size="3xs"
						/>
						{{ savedMeta(query) }}
					</span>
				</div>
				<DmsEmptyState
					v-if="savedItems.length === 0 && !loading"
					size="sm"
					icon="i-ph-star"
					:title="
						search
							? t('dms_database.query.library.no_match')
							: tab === 'team'
								? t('dms_database.query.library.team_empty')
								: t('dms_database.query.library.saved_empty')
					"
				/>
			</template>
		</div>

		<footer
			v-if="tab === 'history'"
			class="border-default text-dimmed border-t-thin flex items-center gap-2 px-3 py-2 text-xs"
		>
			{{
				t(
					'dms_database.query.library.history_kept',
					{ count: n(HISTORY_KEPT) },
					HISTORY_KEPT,
				)
			}}
			<UButton
				class="ml-auto"
				size="xs"
				color="neutral"
				variant="ghost"
				:disabled="history.length === 0"
				:label="t('dms_database.query.library.clear')"
				@click="emit('clear-history')"
			/>
		</footer>
	</DmsCardPanel>
</template>
