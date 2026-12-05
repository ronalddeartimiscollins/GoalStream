import { createClient } from '@supabase/supabase-js'

const defaultSupabaseUrl = typeof window !== 'undefined' ? `${window.location.origin}/sb` : ''
const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? defaultSupabaseUrl).trim()
const supabasePublishableKey = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '').trim()

// Validate the URL before creating the client. A malformed Vercel environment
// variable must not crash the entire GoalStream app during startup.
const isValidSupabaseUrl = (() => {
  try {
    const parsed = new URL(supabaseUrl)
    return (parsed.protocol === 'https:' || parsed.protocol === 'http:') && Boolean(parsed.hostname)
  } catch {
    return false
  }
})()

export const supabaseConfigured = isValidSupabaseUrl && Boolean(supabasePublishableKey)

export const supabase = supabaseConfigured
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true
      }
    })
  : null
