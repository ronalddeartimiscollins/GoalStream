import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { gzipSync } from 'node:zlib'

const dist = path.resolve('dist')
const html = await readFile(path.join(dist, 'index.html'), 'utf8')
const assetDir = path.join(dist, 'assets')
const assets = await readdir(assetDir)
const initialReferences = [
  ...[...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/g)].map(match => match[1]),
  ...[...html.matchAll(/<link\b[^>]*\brel=["']modulepreload["'][^>]*\bhref=["']([^"']+)["']/g)].map(match => match[1]),
]
const initialFiles = [...new Set(initialReferences.map(reference => path.join(dist, reference.replace(/^\//, ''))))]
const initialJs = initialFiles.filter(file => file.endsWith('.js'))
if (initialJs.length === 0) throw new Error('No initial JavaScript assets were found in dist/index.html')

let initialGzipBytes = 0
for (const file of initialJs) initialGzipBytes += gzipSync(await readFile(file)).byteLength
const initialBudgetBytes = 220 * 1024
if (initialGzipBytes > initialBudgetBytes) {
  throw new Error('Initial JavaScript is ' + (initialGzipBytes / 1024).toFixed(1) + ' KiB gzip; budget is ' + (initialBudgetBytes / 1024) + ' KiB')
}

const playerChunk = assets.find(name => /^VideoPlayer-.*\.js$/.test(name))
if (!playerChunk) throw new Error('The secure VideoPlayer chunk is missing; keep video playback independently lazy-loaded')
if (initialReferences.some(reference => reference.includes(playerChunk))) {
  throw new Error('VideoPlayer was added to the initial page bundle; it must remain lazy-loaded')
}
const playerBytes = gzipSync(await readFile(path.join(assetDir, playerChunk))).byteLength
const playerBudgetBytes = 210 * 1024
if (playerBytes > playerBudgetBytes) {
  throw new Error('VideoPlayer is ' + (playerBytes / 1024).toFixed(1) + ' KiB gzip; budget is ' + (playerBudgetBytes / 1024) + ' KiB')
}

const serviceWorker = await readFile(path.join(dist, 'sw.js'), 'utf8')
if (serviceWorker.includes(playerChunk)) {
  throw new Error('VideoPlayer is included in the PWA precache; it should download only when a broadcast is opened')
}
console.log('Build budget passed: initial JS ' + (initialGzipBytes / 1024).toFixed(1) + ' / 220 KiB gzip; VideoPlayer ' + (playerBytes / 1024).toFixed(1) + ' / 210 KiB gzip; player excluded from initial load and PWA precache.')
