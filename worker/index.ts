const SUPABASE_ORIGIN = 'https://ioxmfljfrflywuucryxf.supabase.co'
const SUPABASE_PREFIX = '/sb'

type AssetBinding = {
  fetch(request: Request): Promise<Response>
}

export default {
  async fetch(request: Request, env: { ASSETS: AssetBinding }): Promise<Response> {
    const incomingUrl = new URL(request.url)

    // Fail closed for the broadcast API until a rights-verified provider is configured.
    // Returning JSON here prevents SPA fallback from serving index.html to API callers.
    if (request.method === 'GET' && incomingUrl.pathname === '/api/streams') {
      return Response.json(
        { events: [] },
        { headers: { 'Cache-Control': 'private, no-store' } }
      )
    }

    if (
      request.method === 'GET' &&
      /^\/api\/streams\/[^/]+\/playback$/.test(incomingUrl.pathname)
    ) {
      return Response.json(
        { error: 'No authorised stream is available for this event.' },
        { status: 404, headers: { 'Cache-Control': 'private, no-store' } }
      )
    }

    // Only proxy the fixed Supabase origin. Never accept a destination from the
    // request, so this endpoint cannot be abused as an open proxy.
    if (
      incomingUrl.pathname === SUPABASE_PREFIX ||
      incomingUrl.pathname.startsWith(SUPABASE_PREFIX + '/')
    ) {
      const upstreamUrl = new URL(SUPABASE_ORIGIN)
      upstreamUrl.pathname = incomingUrl.pathname.slice(SUPABASE_PREFIX.length) || '/'
      upstreamUrl.search = incomingUrl.search

      try {
        const upstreamRequest = new Request(upstreamUrl.toString(), request)
        const upstreamResponse = await fetch(upstreamRequest, {
          redirect: 'manual',
          cf: { cacheTtl: 0, cacheEverything: false }
        })

        // WebSocket upgrades (Supabase Realtime) must pass through unchanged;
        // a 101 response cannot be reconstructed with the standard Response constructor.
        if (request.headers.get('Upgrade')?.toLowerCase() === 'websocket') {
          return upstreamResponse
        }

        // Keep all Supabase API responses private: auth sessions and user data
        // must never be stored in a shared edge cache.
        const headers = new Headers(upstreamResponse.headers)
        headers.set('Cache-Control', 'private, no-store')
        return new Response(upstreamResponse.body, {
          status: upstreamResponse.status,
          statusText: upstreamResponse.statusText,
          headers
        })
      } catch (error) {
        console.error(JSON.stringify({
          message: 'Supabase upstream request failed',
          path: incomingUrl.pathname,
          error: error instanceof Error ? error.message : 'Unknown upstream error'
        }))
        return Response.json(
          { error: 'The GoalStream data service is temporarily unavailable.' },
          { status: 502, headers: { 'Cache-Control': 'no-store' } }
        )
      }
    }

    return env.ASSETS.fetch(request)
  }
}
