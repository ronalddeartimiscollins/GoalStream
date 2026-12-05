import { useEffect, useMemo, useState } from 'react'
import { CalendarDays, Check, Crown, CreditCard, Search, ShieldCheck, Users, Wallet, RefreshCw, Save, UserRound, Clock3 } from 'lucide-react'
import { supabase } from './supabase'

type PremiumUser = { id: string; email: string; created_at?: string; last_sign_in_at?: string; role: 'admin' | 'premium' | 'free' }
type PremiumPlan = { id: 'monthly' | 'yearly'; name: string; billing_interval: 'month' | 'year'; amount: number | null; currency: string | null; is_active: boolean }
type Payment = { id: string; user_id: string; email: string; plan_id: string | null; amount: number; currency: string; status: string; provider: string | null; created_at: string }
type DashboardData = {
  metrics: { totalUsers: number; premiumUsers: number; freeUsers: number; revenue: { currency: string; amount: number }[]; paymentProviderConnected: boolean }
  users: PremiumUser[]
  plans: PremiumPlan[]
  payments: Payment[]
}
type PlanDraft = { amount: string; currency: string; is_active: boolean }

const dateLabel = (value?: string) => value ? new Date(value).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '—'
const money = (amount: number, currency: string) => {
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(amount) }
  catch { return amount.toFixed(2) + ' ' + currency }
}

export function PremiumDashboard() {
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<'all' | 'premium' | 'free'>('all')
  const [drafts, setDrafts] = useState<Record<string, PlanDraft>>({})

  const load = async () => {
    if (!supabase) { setError('Supabase is not configured.'); setLoading(false); return }
    setLoading(true)
    setError('')
    const { data: result, error: requestError } = await supabase.functions.invoke('premium-admin', { body: { action: 'dashboard' } })
    if (requestError) setError(requestError.message)
    else if (result?.error) setError(result.error)
    else {
      const next = result as DashboardData
      setData(next)
      setDrafts(Object.fromEntries(next.plans.map(plan => [plan.id, {
        amount: plan.amount == null ? '' : String(plan.amount),
        currency: plan.currency ?? '',
        is_active: plan.is_active,
      }])))
    }
    setLoading(false)
  }

  useEffect(() => { void load() }, [])

  const visibleUsers = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return (data?.users ?? []).filter(user => {
      const matchesSearch = !needle || user.email.toLowerCase().includes(needle)
      const matchesFilter = filter === 'all' || user.role === filter
      return matchesSearch && matchesFilter
    })
  }, [data?.users, search, filter])

  const changeRole = async (user: PremiumUser, role: 'premium' | 'free') => {
    if (!supabase) return
    setBusy(user.id); setError(''); setNotice('')
    const { data: result, error: requestError } = await supabase.functions.invoke('premium-admin', { body: { action: 'set_role', user_id: user.id, role } })
    if (requestError) setError(requestError.message)
    else if (result?.error) setError(result.error)
    else { setNotice(user.email + ' is now ' + (role === 'premium' ? 'a Premium user.' : 'a Free user.')); await load() }
    setBusy('')
  }

  const savePlan = async (planId: 'monthly' | 'yearly') => {
    if (!supabase) return
    const draft = drafts[planId]
    if (!draft) return
    setBusy('plan-' + planId); setError(''); setNotice('')
    const { data: result, error: requestError } = await supabase.functions.invoke('premium-admin', {
      body: { action: 'save_plan', id: planId, amount: Number(draft.amount), currency: draft.currency, is_active: draft.is_active },
    })
    if (requestError) setError(requestError.message)
    else if (result?.error) setError(result.error)
    else { setNotice((planId === 'monthly' ? 'Monthly' : 'Yearly') + ' plan saved.'); await load() }
    setBusy('')
  }

  const metrics = data?.metrics
  const revenueText = metrics?.paymentProviderConnected
    ? (metrics.revenue.length ? metrics.revenue.map(item => money(item.amount, item.currency)).join(' · ') : '0')
    : 'Not connected'

  return <section className="premium-dashboard">
    <div className="premium-heading">
      <div><span className="eyebrow">MEMBERSHIP & REVENUE</span><h2>Premium Management</h2><p>Manage memberships, subscription pricing and payment activity.</p></div>
      <button className="premium-refresh" onClick={() => void load()} disabled={loading || !!busy}><RefreshCw size={15} className={loading ? 'spin' : ''}/> Refresh</button>
    </div>

    <div className="premium-metrics">
      <article><span className="premium-metric-icon"><Users size={19}/></span><div><b>{loading || !metrics ? '—' : metrics.totalUsers}</b><span>Total Users</span><small>Registered accounts</small></div></article>
      <article><span className="premium-metric-icon gold"><Crown size={19}/></span><div><b>{loading || !metrics ? '—' : metrics.premiumUsers}</b><span>Premium Access</span><small>Role-based access, not paid billing</small></div></article>
      <article><span className="premium-metric-icon"><UserRound size={19}/></span><div><b>{loading || !metrics ? '—' : metrics.freeUsers}</b><span>Free Users</span><small>Free registered accounts</small></div></article>
      <article><span className="premium-metric-icon"><Wallet size={19}/></span><div><b className="premium-revenue-value">{loading || !metrics ? '—' : revenueText}</b><span>Total Revenue</span><small>{metrics?.paymentProviderConnected ? 'Recorded paid transactions' : 'Checkout not connected yet'}</small></div></article>
    </div>

    {error && <div className="premium-alert error" role="alert">{error}</div>}
    {notice && <div className="premium-alert success" role="status"><Check size={15}/>{notice}</div>}

    <div className="premium-section-heading"><div><span className="eyebrow">PRICING</span><h3>Subscription Plans</h3><p>Set the monthly and yearly prices before enabling checkout.</p></div></div>
    <div className="premium-plans">
      {(data?.plans ?? []).map(plan => {
        const draft = drafts[plan.id] ?? { amount: '', currency: '', is_active: false }
        return <article className={'premium-plan-card ' + (plan.id === 'yearly' ? 'featured' : '')} key={plan.id}>
          <div className="premium-plan-top"><span className="premium-plan-icon">{plan.id === 'yearly' ? <Crown size={19}/> : <CalendarDays size={19}/>}</span><span className={'premium-plan-status ' + (draft.is_active ? 'active' : '')}>{draft.is_active ? 'ACTIVE' : 'NOT ACTIVE'}</span></div>
          <h4>{plan.name} Plan</h4><p>{plan.id === 'monthly' ? 'Billed every month' : 'Billed once per year'}</p>
          <div className="premium-price-fields">
            <label>Price<input type="number" min="0.01" step="0.01" placeholder="Enter price" value={draft.amount} onChange={event => setDrafts(current => ({ ...current, [plan.id]: { ...draft, amount: event.target.value } }))}/></label>
            <label>Currency<input maxLength={3} placeholder="e.g. USD" value={draft.currency} onChange={event => setDrafts(current => ({ ...current, [plan.id]: { ...draft, currency: event.target.value.toUpperCase() } }))}/></label>
          </div>
          <label className="premium-plan-toggle"><input type="checkbox" checked={draft.is_active} onChange={event => setDrafts(current => ({ ...current, [plan.id]: { ...draft, is_active: event.target.checked } }))}/> Enable this plan</label>
          <button className="premium-save-plan" onClick={() => void savePlan(plan.id)} disabled={!!busy || loading}><Save size={14}/>{busy === 'plan-' + plan.id ? 'Saving…' : 'Save plan'}</button>
        </article>
      })}
      {!loading && !data?.plans.length && <div className="premium-empty">Subscription plans could not be loaded.</div>}
    </div>

    <div className="premium-section-heading premium-users-heading"><div><span className="eyebrow">ACCOUNTS</span><h3>User Management</h3><p>Search accounts and manually grant or revoke Premium access. Manual access does not represent a verified payment.</p></div><span className="premium-user-count">{data ? data.users.length : '—'} accounts</span></div>
    <div className="premium-user-tools">
      <label className="premium-search"><Search size={16}/><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search by email address"/></label>
      <select value={filter} onChange={event => setFilter(event.target.value as typeof filter)} aria-label="Filter users"><option value="all">All users</option><option value="premium">Premium</option><option value="free">Free</option></select>
    </div>
    <div className="premium-user-list">
      {loading ? <div className="premium-empty">Loading registered accounts…</div> : visibleUsers.length ? visibleUsers.map(user => <div className="premium-user-row" key={user.id}>
        <span className="premium-user-avatar"><UserRound size={17}/></span>
        <div className="premium-user-info"><b>{user.email || 'Email unavailable'}</b><span>Joined {dateLabel(user.created_at)}{user.last_sign_in_at ? ' · Last active ' + dateLabel(user.last_sign_in_at) : ''}</span></div>
        <span className={'premium-user-badge ' + user.role}>{user.role === 'admin' ? 'ADMIN' : user.role === 'premium' ? 'PREMIUM' : 'FREE'}</span>
        {user.role !== 'admin' && <button className={user.role === 'premium' ? 'premium-role-button downgrade' : 'premium-role-button'} onClick={() => void changeRole(user, user.role === 'premium' ? 'free' : 'premium')} disabled={!!busy}>{busy === user.id ? 'Saving…' : user.role === 'premium' ? 'Set Free' : 'Make Premium'}</button>}
      </div>) : <div className="premium-empty">No accounts match this search.</div>}
    </div>

    <div className="premium-section-heading premium-payments-heading"><div><span className="eyebrow">BILLING</span><h3>Payment & Revenue</h3><p>Verified transactions and collected revenue.</p></div><span className="premium-connection"><span/> Checkout not connected</span></div>
    <div className="premium-payment-panel">
      {!data
        ? <div className="premium-empty"><CreditCard size={24}/><b>Payment history unavailable</b><span>Refresh the dashboard after the account data connection is restored.</span></div>
        : !data.payments.length
          ? <div className="premium-empty"><CreditCard size={24}/><b>No payment records yet</b><span>Connect a payment provider before accepting subscriptions. Revenue will appear here after verified payments arrive.</span></div>
          : <div className="premium-payment-table"><div className="premium-payment-head"><span>USER</span><span>PLAN</span><span>AMOUNT</span><span>STATUS</span><span>DATE</span></div>{data.payments.map(payment => <div className="premium-payment-row" key={payment.id}><b>{payment.email}</b><span>{payment.plan_id ?? '—'}</span><span>{money(Number(payment.amount), payment.currency)}</span><span className={'payment-status ' + payment.status}>{payment.status}</span><span>{dateLabel(payment.created_at)}</span></div>)}</div>}
    </div>
    <p className="premium-footnote"><ShieldCheck size={14}/> Free accounts stay free by default. Admin access is protected and cannot be changed from this screen.</p>
  </section>
}
