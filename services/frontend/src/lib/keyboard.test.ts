import { keyboardHeight } from './keyboard'

describe('keyboardHeight', () => {
  it('is what the visible area leaves of the page', () => {
    // An 844 px page whose visible area now ends at 584 px.
    expect(keyboardHeight(844, 0, 584)).toBe(260)
  })

  it('is nothing while the whole page is visible', () => {
    expect(keyboardHeight(844, 0, 844)).toBe(0)
  })

  it('counts from the page, not the window, when the page ends short of it', () => {
    // A phone window 900 px tall with a 855 px page: the keyboard covers 855 - 600 px of it, not 900 - 600.
    expect(keyboardHeight(855, 0, 600)).toBe(255)
  })

  it('allows for the visible area having been scrolled down inside the page', () => {
    expect(keyboardHeight(844, 40, 544)).toBe(260)
  })

  it('ignores a toolbar sliding in or out', () => {
    expect(keyboardHeight(844, 0, 844 - 56)).toBe(0)
    expect(keyboardHeight(844, 0, 844 - 79)).toBe(0)
    expect(keyboardHeight(844, 0, 844 - 80)).toBe(80)
  })

  it('is never negative, when the page ends above the visible area', () => {
    expect(keyboardHeight(700, 0, 844)).toBe(0)
  })

  it('rounds to whole px', () => {
    expect(keyboardHeight(844, 0, 583.6)).toBe(260)
  })
})
