// Playback is denied until a rights-aware backend and approved stream provider are configured.
export default function handler(_req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store')
  return res.status(404).json({ error: 'No authorised broadcast is available for this event.' })
}
