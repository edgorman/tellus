/** Less than this much hidden at the bottom is a browser toolbar sliding away, not an on-screen keyboard. */
const MIN_KEYBOARD = 80

/**
 * How many px of the bottom of the page the on-screen keyboard covers: from the page's own bottom edge up to the bottom
 * of what is visible. It is measured from the page and not from `window.innerHeight`: on a phone the page can end short
 * of the window (`100dvh`, the system bars), and measuring from the window then floats the sheet by that difference.
 * All three are in px from the top of the layout viewport, as `getBoundingClientRect` and `visualViewport` give them.
 */
export function keyboardHeight(pageBottom: number, visibleTop: number, visibleHeight: number): number {
  const hidden = Math.round(pageBottom - visibleTop - visibleHeight)
  return hidden < MIN_KEYBOARD ? 0 : hidden
}
