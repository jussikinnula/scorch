/**
 * As the ref of a message that has just appeared beside a button: scrolls so far that the box they are both in is
 * wholly in view. The message pushes the button down, which may have been at the lower edge of the screen.
 */
export function bringIntoView(element: HTMLElement | null) {
  element?.parentElement?.scrollIntoView?.({ block: "nearest" });
}
