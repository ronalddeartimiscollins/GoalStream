import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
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
  const [adminEmail, setAdminEmail] = useState(ADMIN_EMAIL)
  const [adminPassword, setAdminPassword] = useState('')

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
      // Token refreshes happen when a browser tab becomes active again.
      // Keep the already-verified role for the same signed-in user; the
      // role lookup effect below runs when the user ID actually changes.
      setSession(nextSession)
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
    const checkRole = async (userId: string) => {
      setRoleReady(false)
      const { data, error: roleError } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', userId)
        .limit(1)
        .maybeSingle()
      if (!active) return
      if (roleError) {
        setError(`Could not check administrator permission: ${roleError.message}`)
        setRole(null)
      } else {
        setError('')
        setRole(data?.role === 'admin' || data?.role === 'premium' ? data.role : null)
      }
      setRoleReady(true)
    }

    void checkRole(session.user.id)

    // Revalidate the role when the user returns to this browser tab.
    const refreshWhenVisible = async () => {
      if (document.visibilityState !== 'visible') return
      const { data: { session: currentSession }, error: sessionError } = await supabase.auth.getSession()
      if (!active) return
      if (sessionError) {
        setError(`Could not restore sign-in session: ${sessionError.message}`)
        return
      }
      if (!currentSession?.user) {
        setSession(null)
        setRole(null)
        setRoleReady(true)
        return
      }
      if (currentSession.user.id !== userId) {
        setSession(currentSession)
        return
      }
      await checkRole(currentSession.user.id)
    }

    document.addEventListener('visibilitychange', refreshWhenVisible)
    window.addEventListener('focus', refreshWhenVisible)
    return () => {
      active = false
      document.removeEventListener('visibilitychange', refreshWhenVisible)
      window.removeEventListener('focus', refreshWhenVisible)
    }
  }, [session?.user.id])

  const adminSignIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!supabase) {
      setError('Supabase is not connected. Check the Vercel environment variables.')
      return
    }
    if (adminEmail.trim().toLowerCase() !== ADMIN_EMAIL) {
      setError('Admin sign-in is restricted to the authorised administrator email.')
      return
    }
    setBusy(true)
    setError('')
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: adminEmail.trim(),
      password: adminPassword
    })
    if (signInError) setError(signInError.message)
    setBusy(false)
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
    <div className="page-title"><span className="eyebrow">PREFERENCES</span><h1>Settings</h1><p>Watch free without creating an account. Admin access uses a private email and password sign-in.</p></div>

    <div className="account-status-card">
      <div className="account-icon"><UserRound size={20}/></div>
      <div className="account-status-copy">
        <b>{session?.user.email || 'Guest supporter'}</b>
        <span>{session ? (isPremium ? 'Premium access active' : 'Account connected · Free access') : 'No account needed · Free access'}</span>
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
        : <div className="account-pending">Premium sign-in and subscription checkout will be connected in a later step.</div>}
    </div>

    <div className="account-feature-card admin-access-card">
      <div className="account-feature-heading"><ShieldAlert size={18}/><b>Administrator access</b></div>
      <p>Restricted to {ADMIN_EMAIL}. Sign in with the password created for this account in Supabase.</p>
      {isAdmin
        ? <button className="account-primary" onClick={() => setAdminOpen(true)}>Open Admin Dashboard</button>
        : session
          ? (roleReady ? <div className="account-pending">This signed-in account does not have administrator permission. Sign out to use the authorised admin account.</div> : <div className="account-pending">Checking administrator permission…</div>)
          : <form className="admin-login-form" onSubmit={adminSignIn}>
              <label htmlFor="goalstream-admin-email">Admin email</label>
              <input id="goalstream-admin-email" type="email" autoComplete="username" value={adminEmail} onChange={event => setAdminEmail(event.target.value)} required />
              <label htmlFor="goalstream-admin-password">Password</label>
              <input id="goalstream-admin-password" type="password" autoComplete="current-password" value={adminPassword} onChange={event => setAdminPassword(event.target.value)} required />
              <button className="account-secondary" type="submit" disabled={busy || !authReady}><LogIn size={15}/>{busy ? 'Signing in…' : 'Admin sign in'}</button>
            </form>}
    </div>

    {error && <p className="account-error" role="alert">{error}</p>}
    {!supabaseConfigured && <div className="account-setup-note"><b>Authentication setup required</b><span>Connect Supabase using VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.</span></div>}
    {session && <button className="account-signout" onClick={signOut} disabled={busy}><LogOut size={15}/> Sign out</button>}
    {!authReady && <p className="account-muted">Checking your sign-in status…</p>}
    {authReady && session && !roleReady && <p className="account-muted">Checking account permissions…</p>}
  </section>
}
