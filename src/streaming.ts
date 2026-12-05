export type StreamEvent = {
  id: string
  title: string
  competition: string
  startsAt: string
  status: 'upcoming' | 'live' | 'ended'
  rightsStatus: 'pending' | 'approved' | 'expired'
}

// Events must come from the authenticated backend after rights approval.
// Never add scraped or unauthorised third-party stream URLs here.
export async function fetchStreamEvents(signal?: AbortSignal): Promise<StreamEvent[]> {
  const response = await fetch('/api/streams', {
    headers: { Accept: 'application/json' },
    signal
  })
  if (!response.ok) throw new Error('Unable to load the broadcast schedule.')
  const payload = await response.json() as { events?: StreamEvent[] }
  if (!Array.isArray(payload.events)) throw new Error('Invalid broadcast schedule response.')
  return payload.events.filter(event =>
    event.rightsStatus === 'approved' &&
    (event.status === 'live' || event.status === 'upcoming')
  )
}
