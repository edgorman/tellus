export function releaseUrl(githubRepo: string, version: string): string {
  const kind = /^v\d/.test(version) ? 'releases/tag' : 'commit'
  return `https://github.com/${githubRepo}/${kind}/${version}`
}
