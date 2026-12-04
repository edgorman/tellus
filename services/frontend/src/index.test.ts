import indexHtml from '../index.html?raw'

describe('index.html', () => {
  const viewport = /<meta name="viewport" content="([^"]*)"/.exec(indexHtml)?.[1] ?? ''

  // Without it Chrome on Android keeps the page full height and only shrinks the visible area, and the sheet floated above the keyboard (issue 24).
  it('has the page shrink for the on-screen keyboard, so the sheet sits on it', () => {
    expect(viewport).toContain('interactive-widget=resizes-content')
  })

  it('still lets the page extend under the phone’s system bars', () => {
    expect(viewport).toContain('viewport-fit=cover')
  })
})
