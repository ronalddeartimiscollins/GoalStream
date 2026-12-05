// Public broadcast schedule endpoint.
// Events are intentionally empty until a rights-approved source is connected.
export default function handler(_req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store')
  return res.status(200).json({ events: [] })
}
