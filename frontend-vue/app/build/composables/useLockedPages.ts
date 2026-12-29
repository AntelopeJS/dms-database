import type { Ref } from 'vue'
import { DATABASE_PAGES } from '../utils/databaseLinks'
import { lacksFeature, type DatabaseConnection } from './useDatabaseConnections'

const LOCK_REASON = '$dms_database.connections.locked.reason'

/**
 * Keeps the sidebar entries of the pages the selected database cannot serve
 * locked, with the reason as their tooltip, and unlocks them once it can.
 * Applied once mounted: the server renders the sidebar before it knows the
 * selection, so a lock set there would reach the client's state and not the
 * server's markup, and the menu would not hydrate.
 * The lock closes the entry only: each page shows its own locked state for a
 * direct URL.
 *
 * @param selected The connection this user browses
 */
export function useLockedPages(selected: Ref<DatabaseConnection | undefined>) {
	const siteLayout = useSiteLayout()
	const { lock, unlock } = useMenuLocks()
	const fullId = computed(
		() => siteLayout.findMatchingRoute(DATABASE_PAGES.query)?.metadata.fullId,
	)
	const locked = computed(() => lacksFeature(selected.value, 'queryConsole'))
	onMounted(() => {
		watch(
			[fullId, locked],
			([id, isLocked]) => {
				if (!id) return
				if (isLocked) lock({ fullId: id, reason: LOCK_REASON })
				else unlock(id)
			},
			{ immediate: true },
		)
	})
}
