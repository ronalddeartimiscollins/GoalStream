export type StreamEvent = {
  id: string
  title: string
  competition: string
  startsAt: string
  status: 'upcoming' | 'live' | 'ended'
  rightsStatus: 'pending' | 'approved' | 'expired'
}

type JsonRecord = Record<string, unknown>

const isRecord = (value: unknown): value is JsonRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function parseApprovedEvents(payload: unknown): StreamEvent[] {
  if (!isRecord(payload) || !Array.isArray(payload.events)) {
    throw new Error('Invalid broadcast schedule response.')
  }

  return payload.events.flatMap((raw): StreamEvent[] => {
    if (!isRecord(raw)) return []
    const { id, title, competition, startsAt, status, rightsStatus } = raw
    if (
      typeof id !== 'string' || !id.trim() ||
      typeof title !== 'string' || !title.trim() ||
      typeof competition !== 'string' || !competition.trim() ||
      typeof startsAt !== 'string' || Number.isNaN(Date.parse(startsAt)) ||
      (status !== 'live' && status !== 'upcoming' && status !== 'ended') ||
      (rightsStatus !== 'pending' && rightsStatus !== 'approved' && rightsStatus !== 'expired')
    ) return []

    if (rightsStatus !== 'approved' || (status !== 'live' && status !== 'upcoming')) return []
    return [{ id, title, competition, startsAt, status, rightsStatus }]
  })
}

// Events must come from the authenticated backend after rights approval.
// Never add scraped or unauthorised third-party stream URLs here.
export async function fetchStreamEvents(signal?: AbortSignal): Promise<StreamEvent[]> {
  const response = await fetch('/api/streams', {
    headers: { Accept: 'application/json' },
    signal
  })
  if (!response.ok) throw new Error('Unable to load the broadcast schedule.')
  const payload: unknown = await response.json()
  return parseApprovedEvents(payload)
}
