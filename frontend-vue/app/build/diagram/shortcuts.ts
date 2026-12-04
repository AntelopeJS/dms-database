/** What a keyboard shortcut of the diagram does. */
export type DiagramCommand =
	| 'search'
	| 'note'
	| 'escape'

type KeyInput = Pick<
	KeyboardEvent,
	'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'
>

const PLAIN_KEYS = new Map<string, DiagramCommand>([
	['f', 'search'],
	['n', 'note'],
	['escape', 'escape'],
])

/**
 * The diagram's own keyboard shortcuts. The tools, fit, zoom and history keys
 * (V, H, Shift+1, Shift+0, ⌘Z) belong to the shared canvas handler, which
 * reads them on the canvas, so none of them is a command here. Letters match
 * whatever their case (Caps Lock, Shift); a Ctrl, ⌘ or Alt chord is not one.
 */
export function diagramCommand(event: KeyInput): DiagramCommand | null {
	if (event.altKey || event.ctrlKey || event.metaKey) return null
	return PLAIN_KEYS.get(event.key.toLowerCase()) ?? null
}

const EDITABLE =
	'input, textarea, select, [contenteditable=""], [contenteditable="true"]'

function hasClosest(target: EventTarget | null): target is Element {
	return (
		target !== null &&
		'closest' in target &&
		typeof target.closest === 'function'
	)
}

/**
 * Whether a key pressed on `target` is the canvas's to handle: not while
 * typing, not while a dialog such as the inspector's drawer is open, and not
 * from an element outside the canvas that has the focus.
 */
export function canvasOwnsKey(
	target: EventTarget | null,
	canvas: Pick<Node, 'contains'> | null,
): boolean {
	if (!hasClosest(target)) return true
	const element = target
	if (element.closest(EDITABLE)) return false
	if (element.ownerDocument?.querySelector('[role="dialog"]')) return false
	const isPage =
		element === element.ownerDocument?.body ||
		element === element.ownerDocument?.documentElement
	return isPage || Boolean(canvas?.contains(element))
}
