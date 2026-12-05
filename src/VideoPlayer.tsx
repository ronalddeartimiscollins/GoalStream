import { useEffect, useRef, useState } from 'react'
import Hls from 'hls.js'
import { CirclePlay, LoaderCircle, ShieldAlert } from 'lucide-react'

type PlaybackResponse = { playbackUrl: string }

export function VideoPlayer({ eventId }: { eventId: string }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [state, setState] = useState<'loading' | 'unavailable' | 'ready' | 'error'>('loading')
  const [message, setMessage] = useState('Checking for an authorised stream…')

  useEffect(() => {
    const controller = new AbortController()
    let hls: Hls | null = null
    let cancelled = false

    async function load() {
      try {
        // The server must verify event rights and return a short-lived playback URL.
        const response = await fetch(`/api/streams/${encodeURIComponent(eventId)}/playback`, {
          headers: { Accept: 'application/json' },
          signal: controller.signal
        })
        if (response.status === 404 || response.status === 410) {
          if (!cancelled) { setState('unavailable'); setMessage('The organiser has not published an authorised live feed for this match yet.') }
          return
        }
        if (!response.ok) throw new Error('Playback service is not available.')
        const payload = await response.json() as PlaybackResponse
        if (!payload.playbackUrl || !/^https:\/\//i.test(payload.playbackUrl)) throw new Error('The playback service returned an invalid stream URL.')
        const video = videoRef.current
        if (!video) return
        if (video.canPlayType('application/vnd.apple.mpegurl')) {
          video.src = payload.playbackUrl
        } else if (Hls.isSupported()) {
          hls = new Hls({ enableWorker: true, lowLatencyMode: true })
          hls.loadSource(payload.playbackUrl)
          hls.attachMedia(video)
          hls.on(Hls.Events.ERROR, (_event, data) => {
            if (data.fatal && !cancelled) { setState('error'); setMessage('Playback failed. Please try again later.') }
          })
        } else {
          throw new Error('This browser does not support HLS playback.')
        }
        if (!cancelled) setState('ready')
      } catch (error) {
        if (controller.signal.aborted || cancelled) return
        setState('unavailable')
        setMessage(error instanceof Error ? error.message : 'No authorised stream is available.')
      }
    }
    void load()
    return () => { cancelled = true; controller.abort(); hls?.destroy() }
  }, [eventId])

  return <div className="video-frame">
    <video ref={videoRef} controls playsInline preload="none" onPlaying={() => setState('ready')} aria-label="GoalStream live football video"/>
    {state !== 'ready' && <div className="video-overlay">
      {state === 'loading' ? <LoaderCircle className="spin" size={28}/> : state === 'error' ? <ShieldAlert size={28}/> : <CirclePlay size={30}/>}
      <b>{state === 'loading' ? 'Connecting to GoalStream' : state === 'error' ? 'Playback unavailable' : 'Stream not available yet'}</b>
      <p>{message}</p>
    </div>}
  </div>
}
