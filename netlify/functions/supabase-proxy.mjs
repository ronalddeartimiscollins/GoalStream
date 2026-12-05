import { Buffer } from 'node:buffer'

const SUPABASE_ORIGIN = 'https://ioxmfljfrflywuucryxf.supabase.co'
const FUNCTION_PREFIX = '/.netlify/functions/supabase-proxy'
const PUBLIC_PREFIX = '/sb'

const REQUEST_HEADERS = [
  'accept',
  'accept-profile',
  'authorization',
  'cache-control',
  'content-profile',
  'content-type',
  'prefer',
  'range',
  'apikey',
  'x-client-info',
  'x-supabase-api-version',
  'x-upsert'
]

const RESPONSE_HEADERS = [
  'cache-control',
  'content-range',
  'content-location',
  'content-type',
  'etag',
  'last-modified',
  'location',
  'range-unit'
]

export const handler = async (event) => {
  const requestUrl = new URL(event.rawUrl || `https://netlify.local${event.path || '/'}`)
  let upstreamPath = requestUrl.pathname

  if (upstreamPath.startsWith(FUNCTION_PREFIX)) {
    upstreamPath = upstreamPath.slice(FUNCTION_PREFIX.length) || '/'
  } else if (upstreamPath === PUBLIC_PREFIX || upstreamPath.startsWith(PUBLIC_PREFIX + '/')) {
    upstreamPath = upstreamPath.slice(PUBLIC_PREFIX.length) || '/'
  } else {
    return { statusCode: 404, headers: { 'cache-control': 'no-store' }, body: 'Not found' }
  }

  const upstreamUrl = new URL(SUPABASE_ORIGIN)
  upstreamUrl.pathname = upstreamPath.startsWith('/') ? upstreamPath : `/${upstreamPath}`
  upstreamUrl.search = requestUrl.search

  const headers = new Headers()
  for (const name of REQUEST_HEADERS) {
    const value = event.headers?.[name] ?? event.headers?.[name.toLowerCase()]
    if (value) headers.set(name, value)
  }

  const method = (event.httpMethod || 'GET').toUpperCase()
  const body = ['GET', 'HEAD'].includes(method) || event.body == null
    ? undefined
    : event.isBase64Encoded
      ? Buffer.from(event.body, 'base64')
      : event.body

  try {
    const upstreamResponse = await fetch(upstreamUrl, {
      method,
      headers,
      body,
      redirect: 'manual'
    })

    const responseHeaders = {}
    for (const name of RESPONSE_HEADERS) {
      const value = upstreamResponse.headers.get(name)
      if (value) responseHeaders[name] = value
    }
    responseHeaders['cache-control'] = 'private, no-store'

    const responseBytes = Buffer.from(await upstreamResponse.arrayBuffer())
    const isText = (responseHeaders['content-type'] || '').includes('text/')
      || (responseHeaders['content-type'] || '').includes('json')
      || (responseHeaders['content-type'] || '').includes('javascript')
      || (responseHeaders['content-type'] || '').includes('xml')

    return {
      statusCode: upstreamResponse.status,
      headers: responseHeaders,
      body: isText ? responseBytes.toString('utf8') : responseBytes.toString('base64'),
      isBase64Encoded: !isText
    }
  } catch (error) {
    console.error('GoalStream Supabase proxy failed', error)
    return {
      statusCode: 502,
      headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
      body: JSON.stringify({ error: 'The GoalStream data service is temporarily unavailable.' })
    }
  }
}
