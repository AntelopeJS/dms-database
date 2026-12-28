/** Copies through the browser's copy event, which needs neither https nor the focus a drawer keeps. */
function copyByEvent(text: string): boolean {
	let copied = false
	const fill = (event: ClipboardEvent) => {
		event.preventDefault()
		event.clipboardData?.setData('text/plain', text)
		copied = event.clipboardData !== null
	}
	document.addEventListener('copy', fill, { capture: true })
	document.execCommand('copy')
	document.removeEventListener('copy', fill, { capture: true })
	return copied
}

/**
 * Copies a text and says what came of it in a toast: `title` once it is on the
 * clipboard, that it failed otherwise. A page served over plain http has no
 * Clipboard API.
 */
export function useCopyText() {
	const { t } = useI18n()
	const toast = useToast()

	return async (text: string, title: string) => {
		const copied =
			'clipboard' in navigator
				? await navigator.clipboard.writeText(text).then(
						() => true,
						() => copyByEvent(text),
					)
				: copyByEvent(text)
		toast.add(
			copied
				? { title, color: 'success', icon: 'i-ph-check' }
				: {
						title: t('dms_database.common.copy_failed'),
						color: 'error',
						icon: 'i-ph-warning',
					},
		)
	}
}
