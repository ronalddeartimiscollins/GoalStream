import { useEffect, useState } from 'react'
import { ExternalLink, Newspaper, RefreshCw } from 'lucide-react'

type Story = { headline: string; description?: string; published?: string; link?: string; image?: string; source?: string }

export function NewsPage() {
  const [stories, setStories] = useState<Story[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function load(signal?: AbortSignal) {
    setLoading(true); setError('')
    try {
      const response = await fetch('https://site.api.espn.com/apis/site/v2/sports/soccer/news', { signal })
      if (!response.ok) throw new Error('The football news provider is temporarily unavailable.')
      const payload = await response.json()
      const items = (payload.articles ?? []).map((item: any) => ({
        headline: item.headline,
        description: item.description,
        published: item.published,
        link: item.links?.web?.href,
        image: item.images?.[0]?.url,
        source: item.source
      })).filter((item: Story) => item.headline && item.link)
      setStories(items)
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

  const publishedLabel = (value?: string) => value ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium' }).format(new Date(value)) : 'Latest'

  return <section className="news-page">
    <div className="page-title"><span className="eyebrow">AROUND THE GAME</span><h1>Football news</h1><p>Latest football stories from a third-party news provider.</p></div>
    {loading ? <div className="broadcast-empty"><Newspaper size={27}/><b>Loading football news…</b><p>Fetching the latest available stories.</p></div>
      : error ? <div className="broadcast-empty"><Newspaper size={27}/><b>News is temporarily unavailable</b><p>{error}</p><button className="news-retry" onClick={() => void load()}><RefreshCw size={14}/> Try again</button></div>
      : stories.length === 0 ? <div className="broadcast-empty"><Newspaper size={27}/><b>No stories available</b><p>There are no football stories available from the provider right now.</p></div>
      : <div className="news-feed">{stories.slice(0, 20).map((story, index) => <article className="news-feed-card" key={story.link ?? index}>
        {story.image && <img src={story.image} alt="" loading="lazy"/>}
        <div className="news-feed-copy"><span>{story.source || 'Football news'} · {publishedLabel(story.published)}</span><h2>{story.headline}</h2>{story.description && <p>{story.description}</p>}<a href={story.link} target="_blank" rel="noreferrer">Read story <ExternalLink size={13}/></a></div>
      </article>)}</div>}
  </section>
}
