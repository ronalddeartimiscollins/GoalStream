import { useEffect, useState } from 'react'
import { ExternalLink, Newspaper, RefreshCw } from 'lucide-react'

type Story = { headline: string; description?: string; published?: string; link: string; image?: string; source?: string }
type JsonRecord = Record<string, unknown>

const isRecord = (value: unknown): value is JsonRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const safeHttpsUrl = (value: unknown): string | undefined => {
  if (typeof value !== 'string' || !value.trim()) return undefined
  try {
    const url = new URL(value)
    return url.protocol === 'https:' ? url.toString() : undefined
  } catch {
    return undefined
  }
}

function parseStories(payload: unknown): Story[] {
  if (!isRecord(payload) || !Array.isArray(payload.articles)) {
    throw new Error('The football news provider returned an unexpected response.')
  }

  return payload.articles.flatMap((raw): Story[] => {
    if (!isRecord(raw) || typeof raw.headline !== 'string' || !raw.headline.trim()) return []
    const links = isRecord(raw.links) ? raw.links : undefined
    const webLink = links && isRecord(links.web) ? links.web.href : undefined
    const link = safeHttpsUrl(webLink)
    if (!link) return []

    const images = Array.isArray(raw.images) ? raw.images : []
    const firstImage = images.find(isRecord)
    const image = firstImage ? safeHttpsUrl(firstImage.url) : undefined

    return [{
      headline: raw.headline.trim(),
      ...(typeof raw.description === 'string' ? { description: raw.description } : {}),
      ...(typeof raw.published === 'string' ? { published: raw.published } : {}),
      link,
      ...(image ? { image } : {}),
      ...(typeof raw.source === 'string' ? { source: raw.source } : {}),
    }]
  })
}

export function NewsPage() {
  const [stories, setStories] = useState<Story[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function load(signal?: AbortSignal) {
    setLoading(true)
    setError('')
    try {
      const response = await fetch('https://site.api.espn.com/apis/site/v2/sports/soccer/news', { signal })
      if (!response.ok) throw new Error('The football news provider is temporarily unavailable.')
      const payload: unknown = await response.json()
      const items = parseStories(payload)
      if (!signal?.aborted) setStories(items)
    } catch (cause) {
      if (signal?.aborted) return
      setError(cause instanceof Error ? cause.message : 'Could not load football news.')
    } finally {
      if (!signal?.aborted) setLoading(false)
    }
  }

  useEffect(() => {
    const controller = new AbortController()
    void load(controller.signal)
    return () => controller.abort()
  }, [])

  const publishedLabel = (value?: string) => {
    if (!value) return 'Latest'
    const date = new Date(value)
    return Number.isNaN(date.getTime())
      ? 'Latest'
      : new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium' }).format(date)
  }

  return <section className="news-page">
    <div className="page-title"><span className="eyebrow">AROUND THE GAME</span><h1>Football news</h1><p>Latest football stories from a third-party news provider.</p></div>
    {loading ? <div className="broadcast-empty"><Newspaper size={27}/><b>Loading football news…</b><p>Fetching the latest available stories.</p></div>
      : error ? <div className="broadcast-empty"><Newspaper size={27}/><b>News is temporarily unavailable</b><p>{error}</p><button className="news-retry" onClick={() => void load()}><RefreshCw size={14}/> Try again</button></div>
      : stories.length === 0 ? <div className="broadcast-empty"><Newspaper size={27}/><b>No stories available</b><p>There are no football stories available from the provider right now.</p></div>
      : <div className="news-feed">{stories.slice(0, 20).map(story => <article className="news-feed-card" key={story.link}>
        {story.image && <img src={story.image} alt="" loading="lazy"/>}
        <div className="news-feed-copy"><span>{story.source || 'Football news'} · {publishedLabel(story.published)}</span><h2>{story.headline}</h2>{story.description && <p>{story.description}</p>}<a href={story.link} target="_blank" rel="noopener noreferrer">Read story <ExternalLink size={13}/></a></div>
      </article>)}</div>}
  </section>
}
