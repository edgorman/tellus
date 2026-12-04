// The few things that reach out of the page: saving a file, sharing, and the clipboard.

/** Offer text as a download. Returns false where the browser refuses. */
export function downloadFile(name: string, text: string, type = 'text/calendar'): boolean {
  try {
    const url = URL.createObjectURL(new Blob([text], { type }))
    const a = document.createElement('a')
    a.href = url
    a.download = name
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    return true
  } catch {
    return false
  }
}

export interface ShareData {
  title: string
  text: string
  url?: string
}

export type ShareOutcome = 'shared' | 'copied' | 'failed' | 'unavailable'

/** The system share sheet where there is one, otherwise the clipboard. */
export async function shareOrCopy({ title, text, url }: ShareData): Promise<ShareOutcome> {
  try {
    if (navigator.share) {
      await navigator.share(url ? { title, text, url } : { title, text }).catch(() => {})
      return 'shared'
    }
    if (!navigator.clipboard) return 'unavailable'
    await navigator.clipboard.writeText(text + (url ? ' ' + url : ''))
    return 'copied'
  } catch {
    return 'failed'
  }
}

/** Where the person is, once, as a position or a reason it could not be had. */
export function locate(): Promise<{ lat: number; lon: number } | 'unavailable' | 'denied'> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return resolve('unavailable')
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }),
      () => resolve('denied'),
      { enableHighAccuracy: false, timeout: 9000, maximumAge: 600000 },
    )
  })
}
