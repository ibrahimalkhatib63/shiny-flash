// Username + password login without exposing anyone's email.
// The browser sends { username, password }; this function resolves the email with
// the service role, signs in server-side, and returns only the session tokens.
// Unknown user and wrong password return the same generic 401.
import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const body = await req.json().catch(() => ({}))
  const username = typeof body.username === 'string' ? body.username.trim().replace(/^@/, '').toLowerCase() : ''
  const password = typeof body.password === 'string' ? body.password : ''
  if (!username || !password || username.length > 40 || password.length > 200) return json({ error: 'invalid_login' }, 401)

  const url = Deno.env.get('SUPABASE_URL')!
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const { data: profile } = await admin.from('profiles').select('id').ilike('username', username).is('deleted_at', null).maybeSingle()
  if (!profile) return json({ error: 'invalid_login' }, 401)
  const { data: user } = await admin.auth.admin.getUserById(profile.id)
  const email = user?.user?.email
  if (!email) return json({ error: 'invalid_login' }, 401)

  const anon = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { auth: { persistSession: false } })
  const { data, error } = await anon.auth.signInWithPassword({ email, password })
  if (error || !data.session) return json({ error: 'invalid_login' }, 401)
  return json({ access_token: data.session.access_token, refresh_token: data.session.refresh_token })
})
