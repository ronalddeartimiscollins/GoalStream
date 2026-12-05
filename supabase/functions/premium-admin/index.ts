import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const ADMIN_EMAIL = 'ronalddeartimiscollins@gmail.com'
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405)

  try {
    const url = Deno.env.get('SUPABASE_URL') ?? ''
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    const authHeader = req.headers.get('Authorization') ?? ''
    const token = authHeader.replace(/^Bearer\s+/i, '')
    const apiKey = req.headers.get('apikey') ?? ''

    if (!url || !serviceKey || !token || !apiKey) return json({ error: 'Missing server configuration or sign-in.' }, 401)

    const callerClient = createClient(url, apiKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: authHeader } },
    })
    const { data: authData, error: authError } = await callerClient.auth.getUser(token)
    if (authError || !authData.user) return json({ error: 'A valid signed-in session is required.' }, 401)

    const adminClient = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const caller = authData.user
    if ((caller.email ?? '').toLowerCase() !== ADMIN_EMAIL) return json({ error: 'Administrator access only.' }, 403)

    const { data: callerRole, error: callerRoleError } = await adminClient
      .from('user_roles').select('role').eq('user_id', caller.id).maybeSingle()
    if (callerRoleError) throw callerRoleError
    if (callerRole?.role !== 'admin') return json({ error: 'Administrator permission is required.' }, 403)

    const body = await req.json().catch(() => ({}))
    const action = body?.action

    if (action === 'dashboard') {
      const allUsers: Array<{ id: string; email?: string; created_at?: string; last_sign_in_at?: string }> = []
      for (let page = 1; page <= 100; page++) {
        const { data, error } = await adminClient.auth.admin.listUsers({ page, perPage: 1000 })
        if (error) throw error
        const batch = data.users ?? []
        allUsers.push(...batch.map(user => ({
          id: user.id,
          email: user.email ?? '',
          created_at: user.created_at,
          last_sign_in_at: user.last_sign_in_at ?? undefined,
        })))
        if (batch.length < 1000) break
      }

      const [rolesResult, plansResult, paymentsResult] = await Promise.all([
        adminClient.from('user_roles').select('user_id,role'),
        adminClient.from('premium_plans').select('id,name,billing_interval,amount,currency,is_active,updated_at').order('id'),
        adminClient.from('premium_payments').select('id,user_id,plan_id,amount,currency,status,provider,created_at').order('created_at', { ascending: false }),
      ])
      if (rolesResult.error) throw rolesResult.error
      if (plansResult.error) throw plansResult.error
      if (paymentsResult.error) throw paymentsResult.error

      const roles = new Map((rolesResult.data ?? []).map(row => [row.user_id, row.role]))
      const userMap = new Map(allUsers.map(user => [user.id, user]))
      const users = allUsers.map(user => ({ ...user, role: roles.get(user.id) ?? 'free' }))
      const premiumUsers = users.filter(user => user.role === 'premium').length
      const freeUsers = users.filter(user => user.role === 'free').length
      const revenue = new Map<string, number>()
      for (const payment of paymentsResult.data ?? []) {
        if (payment.status === 'paid') revenue.set(payment.currency, (revenue.get(payment.currency) ?? 0) + Number(payment.amount))
      }
      const payments = (paymentsResult.data ?? []).map(payment => ({
        ...payment,
        email: userMap.get(payment.user_id)?.email ?? 'Account unavailable',
      }))
      return json({
        metrics: {
          totalUsers: users.length,
          premiumUsers,
          freeUsers,
          revenue: Array.from(revenue.entries()).map(([currency, amount]) => ({ currency, amount })),
          paymentProviderConnected: false,
        },
        users,
        plans: plansResult.data ?? [],
        payments,
      })
    }

    if (action === 'set_role') {
      const userId = String(body?.user_id ?? '')
      const role = body?.role
      if (!userId || !['premium', 'free'].includes(role)) return json({ error: 'Choose a valid user and access level.' }, 400)
      const { data: targetRole, error: targetError } = await adminClient
        .from('user_roles').select('role').eq('user_id', userId).maybeSingle()
      if (targetError) throw targetError
      if (targetRole?.role === 'admin') return json({ error: 'Administrator access cannot be changed here.' }, 403)

      if (role === 'premium') {
        const { error } = await adminClient.from('user_roles').upsert({ user_id: userId, role: 'premium' }, { onConflict: 'user_id' })
        if (error) throw error
      } else {
        const { error } = await adminClient.from('user_roles').delete().eq('user_id', userId)
        if (error) throw error
      }
      return json({ success: true })
    }

    if (action === 'save_plan') {
      const id = String(body?.id ?? '')
      const amount = Number(body?.amount)
      const currency = String(body?.currency ?? '').trim().toUpperCase()
      const isActive = body?.is_active === true
      if (!['monthly', 'yearly'].includes(id) || !Number.isFinite(amount) || amount <= 0 || !/^[A-Z]{3}$/.test(currency)) {
        return json({ error: 'Enter a price greater than zero and a valid 3-letter currency code.' }, 400)
      }
      const { data, error } = await adminClient.from('premium_plans')
        .update({ amount, currency, is_active: isActive, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select('id,name,billing_interval,amount,currency,is_active,updated_at')
        .single()
      if (error) throw error
      return json({ plan: data })
    }

    return json({ error: 'Unknown action.' }, 400)
  } catch (error) {
    console.error('premium-admin error:', error)
    return json({ error: error instanceof Error ? error.message : 'Unexpected server error.' }, 500)
  }
})
