import { useEventListener } from '@vueuse/core'
import { onMounted } from 'vue'

/**
 * Runs `recheck` each time the window regains focus or the page becomes
 * visible again, while the component is mounted: what another tab did to the
 * server's selection in the meantime shows then.
 */
export function useSelectionRecheck(recheck: () => Promise<void>): void {
	onMounted(() => {
		useEventListener(window, 'focus', () => void recheck())
		useEventListener(document, 'visibilitychange', () => {
			if (document.visibilityState === 'visible') void recheck()
		})
	})
}
