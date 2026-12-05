import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { ArrowLeft, Crown, LogIn, LogOut, ShieldAlert, ShieldCheck, UserRound } from 'lucide-react'
import { AdminDashboard } from './AdminDashboard'
import { supabase, supabaseConfigured } from './supabase'

const ADMIN_EMAIL = 'ronalddeartimiscollins@gmail.com'

type Role = 'admin' | 'premium' | null

export function AccountPanel() {
  const [session, setSession] = useState<Session | null>(null)
  const [role, setRole] = useState<Role>(null)
  const [authReady, setAuthReady] = useState(!supabaseConfigured)
  const [roleReady, setRoleReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [adminOpen, setAdminOpen] = useState(false)

  useEffect(() => {
    if (!supabase) return
    let active = true
    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return
      if (sessionError) setError(sessionError.message)
      setSession(data.session)
      setAuthReady(true)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setRole(null)
      setRoleReady(!nextSession)
      setError('')
    })
    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!supabase || !session?.user) {
      setRole(null)
      setRoleReady(true)
      return
    }
    let active = true
    setRoleReady(false)
    supabase.from('user_roles').select('role').eq('user_id', session.user.id).maybeSingle()
      .then(({ data, error: roleError }) => {
        if (!active) return
        if (roleError) {
          setError('Account roles are not configured yet. Complete the Supabase database setup first.')
          setRole(null)
        } else {
          setRole(data?.role === 'admin' || data?.role === 'premium' ? data.role : null)
        }
        setRoleReady(true)
      })
    return () => { active = false }
  }, [session?.user.id])

  const signIn = async () => {
    if (!supabase) {
      setError('Supabase is not connected yet. Add the project URL and publishable key to the Vercel environment variables.')
      return
    }
    setBusy(true)
    setError('')
    const { error: signInError } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin }
    })
    if (signInError) {
      setError(signInError.message)
      setBusy(false)
    }
  }

  const signOut = async () => {
    if (!supabase) return
    setBusy(true)
    const { error: signOutError } = await supabase.auth.signOut()
    if (signOutError) setError(signOutError.message)
    setAdminOpen(false)
    setBusy(false)
  }

  const isAdminEmail = session?.user.email?.toLowerCase() === ADMIN_EMAIL
  const isAdmin = isAdminEmail && role === 'admin'
  const isPremium = role === 'premium' || role === 'admin'

  if (adminOpen && isAdmin) {
    return <section className="account-panel">
      <button className="back-link" onClick={() => setAdminOpen(false)}><ArrowLeft size={15}/> Back to account</button>
      <AdminDashboard onBack={() => setAdminOpen(false)}/>
    </section>
  }

  return <section className="account-panel">
    <div className="page-title"><span className="eyebrow">PREFERENCES</span><h1>Settings</h1><p>Watch free without creating an account. Sign in only for Premium or Admin access.</p></div>

    <div className="account-status-card">
      <div className="account-icon"><UserRound size={20}/></div>
      <div className="account-status-copy">
        <b>{session?.user.email || 'Guest supporter'}</b>
        <span>{session ? (isPremium ? 'Premium access active' : 'Google account connected · Free access') : 'No account needed · Free access'}</span>
      </div>
      <span className={isPremium ? 'account-pill premium' : 'account-pill'}>{isPremium ? 'PREMIUM' : 'FREE'}</span>
    </div>

    <div className="settings-list">
      <div><ShieldCheck size={18}/> Official broadcast policy <span>Enabled</span></div>
      <div><span aria-hidden="true">◎</span> Region <span>Myanmar</span></div>
    </div>

    <div className="account-feature-card">
      <div className="account-feature-heading"><Crown size={18}/><b>GoalStream Premium</b></div>
      <p>Keep watching without advertisements. Free viewing remains available without signing in.</p>
      {isPremium
        ? <div className="account-confirm"><ShieldCheck size={16}/> Premium access is active for this account.</div>
        : session
          ? <div className="account-pending">Your account is signed in, but Premium has not been activated. Subscription checkout will be connected in a later step.</div>
          : <button className="account-primary" onClick={signIn} disabled={busy || !authReady}><LogIn size={15}/>{busy ? 'Connecting…' : 'Continue with Google'}</button>}
    </div>

    <div className="account-feature-card admin-access-card">
      <div className="account-feature-heading"><ShieldAlert size={18}/><b>Administrator access</b></div>
      <p>Restricted to the authorised GoalStream administrator.</p>
      {isAdmin
        ? <button className="account-primary" onClick={() => setAdminOpen(true)}>Open Admin Dashboard</button>
        : isAdminEmail && roleReady
          ? <div className="account-pending">Google account verified. Admin role is not assigned yet. Run the admin setup SQL in the Supabase project.</div>
          : session
            ? <div className="account-pending">This Google account does not have administrator permission.</div>
            : <button className="account-secondary" onClick={signIn} disabled={busy || !authReady}><LogIn size={15}/>{busy ? 'Connecting…' : 'Admin sign in with Google'}</button>}
    </div>

    {error && <p className="account-error" role="alert">{error}</p>}
    {!supabaseConfigured && <div className="account-setup-note"><b>Authentication setup required</b><span>Google sign-in will become active after a Supabase project is connected using VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.</span></div>}
    {session && <button className="account-signout" onClick={signOut} disabled={busy}><LogOut size={15}/> Sign out</button>}
    {!authReady && <p className="account-muted">Checking your sign-in status…</p>}
    {authReady && session && !roleReady && <p className="account-muted">Checking account permissions…</p>}
  </section>
}
