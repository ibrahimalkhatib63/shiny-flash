// Web Push sender for Shiny Flash. verify_jwt is off on purpose:
//  - action "key" only returns the PUBLIC VAPID key (generated on first call and
//    stored in private.push_config via service_role-only RPCs);
//  - action "send" is idempotent per notification id (push_sent_at claim), so a
//    replay by someone who knows an id sends nothing.
// The private VAPID key never leaves the database / this function.
import webpush from 'npm:web-push@3.6.7'
import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const copy: Record<string, Record<string, string>> = {
  ar: {
    chat_message: 'أرسل لك رسالة أو ومضة',
    snap_opened: 'فتح ومضتك',
    snap_screenshot: 'التقط لقطة شاشة لومضتك',
    story_screenshot: 'التقط لقطة شاشة من يومك',
    story_view: 'شاهد يومك',
    friend_request: 'أرسل طلب صداقة',
    friend_accepted: 'قبل طلب الصداقة',
    streak_hourglass: 'شرارتك توشك أن تنطفئ',
    streak_expired: 'انتهت الشرارة',
  },
  en: {
    chat_message: 'sent you a message or flash',
    snap_opened: 'opened your flash',
    snap_screenshot: 'took a screenshot of your flash',
    story_screenshot: 'took a screenshot of your Day',
    story_view: 'viewed your Day',
    friend_request: 'sent a friend request',
    friend_accepted: 'accepted your friend request',
    streak_hourglass: 'your Spark is about to fade',
    streak_expired: 'your Spark ended',
  },
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  })

  async function vapid() {
    const pub = (await admin.rpc('push_config_get', { k: 'vapid_public' })).data as string | null
    const priv = (await admin.rpc('push_config_get', { k: 'vapid_private' })).data as string | null
    if (pub && priv) return { pub, priv }
    const fresh = webpush.generateVAPIDKeys()
    await admin.rpc('push_config_set', { k: 'vapid_public', v: fresh.publicKey })
    await admin.rpc('push_config_set', { k: 'vapid_private', v: fresh.privateKey })
    return { pub: fresh.publicKey, priv: fresh.privateKey }
  }

  const body = await req.json().catch(() => ({}))
  if (body.action === 'key') {
    return json({ publicKey: (await vapid()).pub })
  }
  if (body.action !== 'send' || typeof body.notification_id !== 'string') {
    return json({ error: 'bad request' }, 400)
  }

  // Claim the notification so it is pushed at most once.
  const claim = await admin.from('notifications')
    .update({ push_sent_at: new Date().toISOString() })
    .eq('id', body.notification_id).is('push_sent_at', null)
    .select('id,user_id,kind,actor_id').maybeSingle()
  const n = claim.data
  if (!n) return json({ sent: 0 })

  const [subs, actor, target] = await Promise.all([
    admin.from('push_subscriptions').select('id,endpoint,p256dh,auth').eq('user_id', n.user_id),
    n.actor_id ? admin.from('profiles').select('display_name').eq('id', n.actor_id).maybeSingle() : Promise.resolve({ data: null }),
    admin.from('profiles').select('locale').eq('id', n.user_id).maybeSingle(),
  ])
  const list = subs.data ?? []
  if (!list.length) return json({ sent: 0 })

  const keys = await vapid()
  webpush.setVapidDetails('https://github.com/ibrahimalkhatib63/shiny-flash', keys.pub, keys.priv)
  const locale = target.data?.locale === 'en' ? 'en' : 'ar'
  const who = actor.data?.display_name ? `${actor.data.display_name} · ` : ''
  const payload = JSON.stringify({
    title: locale === 'ar' ? 'ومضة لامعة' : 'Shiny Flash',
    body: `${who}${copy[locale][n.kind] ?? n.kind}`,
    url: '/',
    tag: n.kind,
  })

  let sent = 0
  for (const sub of list) {
    try {
      await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload, { TTL: 3600 })
      sent += 1
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode
      if (status === 404 || status === 410) await admin.from('push_subscriptions').delete().eq('id', sub.id)
    }
  }
  return json({ sent })
})
