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

const server = http.createServer(async (req, res) => {
  try {
    const requestUrl = new URL(req.url || '/', 'http://localhost')

    if (requestUrl.pathname === '/healthz') {
      res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' })
      res.end('ok')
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
