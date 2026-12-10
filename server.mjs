import http from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), 'dist')
const projectRef = process.env.SUPABASE_PROJECT_REF
const port = Number(process.env.PORT || 10000)
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2'
}

if (!projectRef) throw new Error('SUPABASE_PROJECT_REF is required')
const supabaseOrigin = new URL(`https://${projectRef}.supabase.co`)

const footballImageCache = new Map()
const MAX_FOOTBALL_IMAGE_BYTES = 3 * 1024 * 1024

function getAllowedFootballImageUrl(value) {
  let url
  try { url = new URL(value) } catch { return null }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null
  const apiSportsPath = /^\/football\/(?:teams|leagues)\/\d+\.png$/
  const footballLogosPath = /^\/logos\/[a-z0-9-]+\/512x512\/[a-z0-9-]+(?:\.[a-f0-9]{6,})?\.(?:png|webp|svg)$/
  if (url.hostname === 'media.api-sports.io' && apiSportsPath.test(url.pathname)) return url
  if (url.hostname === 'assets.football-logos.cc' && footballLogosPath.test(url.pathname)) return url
  return null
}

function sendFootballImage(res, image, headOnly = false) {
  res.writeHead(200, {
    'content-type': image.contentType,
    'content-length': image.body.length,
    'cache-control': 'public, max-age=86400, stale-while-revalidate=604800',
    'x-content-type-options': 'nosniff',
    'cross-origin-resource-policy': 'same-origin'
  })
  res.end(headOnly ? undefined : image.body)
}

const server = http.createServer(async (req, res) => {
  try {
    const requestUrl = new URL(req.url || '/', 'http://localhost')

    if (requestUrl.pathname === '/healthz') {
      res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' })
      res.end('ok')
      return
    }

    // Rights-aware streaming API: remain fail-closed until an approved feed source
    // and a verified rights record are configured. These routes must return JSON,
    // never the SPA index.html fallback, so the Watch client can handle empty state.
    if (requestUrl.pathname === '/api/streams') {
      if (req.method !== 'GET') {
        res.writeHead(405, { 'allow': 'GET', 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
        res.end(JSON.stringify({ error: 'Method not allowed.' }))
        return
      }
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, no-store' })
      res.end(JSON.stringify({ events: [] }))
      return
    }

    const playbackMatch = requestUrl.pathname.match(/^\\/api\\/streams\\/([^/]+)\\/playback$/)
    if (playbackMatch) {
      if (req.method !== 'GET') {
        res.writeHead(405, { 'allow': 'GET', 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
        res.end(JSON.stringify({ error: 'Method not allowed.' }))
        return
      }
      res.writeHead(404, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, no-store' })
      res.end(JSON.stringify({ error: 'No authorised broadcast is available for this event.' }))
      return
    }

    if (requestUrl.pathname === '/football-image') {
      if (!['GET', 'HEAD'].includes(req.method || 'GET')) {
        res.writeHead(405, { allow: 'GET, HEAD', 'cache-control': 'no-store' })
        res.end()
        return
      }
      const imageUrl = getAllowedFootballImageUrl(requestUrl.searchParams.get('url') || '')
      if (!imageUrl) {
        res.writeHead(400, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' })
        res.end('Unsupported football image URL')
        return
      }
      const cacheKey = imageUrl.toString()
      const cached = footballImageCache.get(cacheKey)
      if (cached && cached.expiresAt > Date.now()) {
        sendFootballImage(res, cached, req.method === 'HEAD')
        return
      }
      const upstream = await fetch(imageUrl, {
        method: req.method,
        headers: { accept: 'image/png,image/jpeg,image/webp,image/svg+xml' },
        redirect: 'manual',
        signal: AbortSignal.timeout(10000)
      })
      if (!upstream.ok || upstream.status >= 300) {
        res.writeHead(upstream.status === 404 ? 404 : 502, { 'cache-control': 'public, max-age=300' })
        res.end()
        return
      }
      const contentType = (upstream.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()
      if (!['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'].includes(contentType)) {
        res.writeHead(415, { 'cache-control': 'no-store' })
        res.end()
        return
      }
      const declaredLength = Number(upstream.headers.get('content-length') || 0)
      if (declaredLength > MAX_FOOTBALL_IMAGE_BYTES) {
        res.writeHead(413, { 'cache-control': 'no-store' })
        res.end()
        return
      }
      if (req.method === 'HEAD') {
        res.writeHead(200, {
          'content-type': contentType,
          ...(declaredLength ? { 'content-length': declaredLength } : {}),
          'cache-control': 'public, max-age=86400, stale-while-revalidate=604800',
          'x-content-type-options': 'nosniff'
        })
        res.end()
        return
      }
      const body = Buffer.from(await upstream.arrayBuffer())
      if (!body.length || body.length > MAX_FOOTBALL_IMAGE_BYTES) {
        res.writeHead(413, { 'cache-control': 'no-store' })
        res.end()
        return
      }
      const image = { body, contentType, expiresAt: Date.now() + 86400000 }
      footballImageCache.set(cacheKey, image)
      if (footballImageCache.size > 300) footballImageCache.delete(footballImageCache.keys().next().value)
      sendFootballImage(res, image)
      return
    }

    // Same-origin Supabase proxy: browser credentials stay in the browser;
    // the public publishable key and the user's own access token are forwarded.
    if (requestUrl.pathname === '/sb' || requestUrl.pathname.startsWith('/sb/')) {
      const upstreamPath = requestUrl.pathname.slice(3) || '/'
      const upstreamUrl = new URL(upstreamPath + requestUrl.search, supabaseOrigin)
      const headers = new Headers()
      for (const [key, value] of Object.entries(req.headers)) {
        if (value && !['host', 'connection', 'content-length', 'accept-encoding'].includes(key.toLowerCase())) {
          headers.set(key, Array.isArray(value) ? value.join(', ') : value)
        }
      }
      const hasBody = !['GET', 'HEAD'].includes(req.method || 'GET')
      const body = hasBody ? await new Promise((resolve, reject) => {
        const chunks = []
        req.on('data', chunk => chunks.push(chunk))
        req.on('end', () => resolve(Buffer.concat(chunks)))
        req.on('error', reject)
      }) : undefined
      const upstream = await fetch(upstreamUrl, {
        method: req.method,
        headers,
        body,
        redirect: 'manual'
      })
      const responseHeaders = {}
      for (const name of ['content-type', 'cache-control', 'content-range', 'accept-ranges', 'etag', 'last-modified', 'content-disposition', 'preference-applied', 'vary', 'location']) {
        const value = upstream.headers.get(name)
        if (value) responseHeaders[name] = value
      }
      responseHeaders['cache-control'] ??= 'no-store'
      res.writeHead(upstream.status, responseHeaders)
      if (req.method === 'HEAD' || upstream.status === 204 || upstream.status === 304) res.end()
      else res.end(Buffer.from(await upstream.arrayBuffer()))
      return
    }

    let pathname = decodeURIComponent(requestUrl.pathname)
    if (pathname.includes('\\0')) {
      res.writeHead(400)
      res.end('Bad request')
      return
    }
    let filePath = path.resolve(root, `.${pathname}`)
    if (!filePath.startsWith(root + path.sep) && filePath !== root) {
      res.writeHead(403)
      res.end('Forbidden')
      return
    }
    try {
      const info = await stat(filePath)
      if (info.isDirectory()) filePath = path.join(filePath, 'index.html')
      const content = await readFile(filePath)
      const extension = path.extname(filePath).toLowerCase()
      res.writeHead(200, {
        'content-type': mime[extension] || 'application/octet-stream',
        'cache-control': extension === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable'
      })
      res.end(content)
    } catch {
      const html = await readFile(path.join(root, 'index.html'))
      res.writeHead(200, { 'content-type': mime['.html'], 'cache-control': 'no-cache' })
      res.end(html)
    }
  } catch (error) {
    console.error('Request failed:', error)
    if (!res.headersSent) res.writeHead(502, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' })
    res.end('Upstream request failed')
  }
})

server.listen(port, '0.0.0.0', () => console.log(`GoalStream listening on port ${port}`))
