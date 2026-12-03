export interface RuntimeConfig {
  version?: string
  environment?: string
  siteUrl: string
  siteName: string
  mapboxAccessToken?: string
  githubRepo?: string
}

export const DEFAULT_SITE_NAME = 'tellus'

function nonEmpty(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined
}

export async function resolveConfig(fetchImpl: typeof fetch = fetch): Promise<RuntimeConfig> {
  let config: Record<string, unknown> = {}
  try {
    const response = await fetchImpl('/config.json')
    if (response.ok) config = (await response.json()) as Record<string, unknown>
  } catch {
  }
  return {
    version: nonEmpty(config.version),
    environment: nonEmpty(config.environment),
    siteUrl: nonEmpty(config.siteUrl) ?? window.location.origin,
    siteName: nonEmpty(config.siteName) ?? DEFAULT_SITE_NAME,
    mapboxAccessToken: nonEmpty(config.mapboxAccessToken),
    githubRepo: nonEmpty(config.githubRepo),
  }
}
