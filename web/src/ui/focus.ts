/** Stable ref callback: focuses an element once, when it mounts. */
export function focusOnMount(el: HTMLElement | null) {
  el?.focus()
}
