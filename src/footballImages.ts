const IMAGE_HOSTS = new Set(['media.api-sports.io', 'assets.football-logos.cc'])

/**
 * Route third-party football badges through GoalStream's same-origin image proxy.
 * Myanmar mobile networks can block the upstream image CDNs even when the app
 * and Supabase API are reachable. Keeping the original URL as the cache key
 * lets the server enforce a strict provider allowlist.
 */
export function footballImageSrc(value?: string | null): string | undefined {
  if (!value) return undefined
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:') return undefined
    if (!IMAGE_HOSTS.has(url.hostname)) return value
    // Version the same-origin URL so mobile browsers discard cached failures.
    return `/football-image?v=3&url=${encodeURIComponent(url.toString())}`
  } catch {
    return undefined
  }
}
