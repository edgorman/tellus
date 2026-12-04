import { eventUrl, linkedEventId, withoutEvent } from './link'

describe('eventUrl', () => {
  it('points at the event on the given site', () => {
    expect(eventUrl('https://tellus.example.com', 'avjz5r')).toBe('https://tellus.example.com/?event=avjz5r')
    expect(eventUrl('http://localhost:5173', 'a-2')).toBe('http://localhost:5173/?event=a-2')
  })

  it('escapes an id that needs it', () => {
    expect(eventUrl('https://tellus.example.com', 'a&b c')).toBe('https://tellus.example.com/?event=a%26b+c')
  })
})

describe('linkedEventId', () => {
  it('reads the event from an address', () => {
    expect(linkedEventId('?event=avjz5r')).toBe('avjz5r')
    expect(linkedEventId('?utm=x&event=a-2')).toBe('a-2')
    expect(linkedEventId('?event=a%26b+c')).toBe('a&b c')
  })

  it('finds none when there is none, or it is empty', () => {
    expect(linkedEventId('')).toBeNull()
    expect(linkedEventId('?other=1')).toBeNull()
    expect(linkedEventId('?event=')).toBeNull()
  })
})

describe('withoutEvent', () => {
  it('drops the event and keeps the rest of the address', () => {
    expect(withoutEvent('https://tellus.example.com/?event=avjz5r')).toBe('/')
    expect(withoutEvent('https://tellus.example.com/?utm=x&event=avjz5r#top')).toBe('/?utm=x#top')
  })
})
