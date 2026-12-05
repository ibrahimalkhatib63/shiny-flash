import { supabase, isLiveConfigured } from '../data/client'

export type PushResult = 'ok' | 'denied' | 'unsupported' | 'error'

export function pushSupported() {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

export async function pushEnabled(): Promise<boolean> {
  if (!pushSupported()) return false
  const reg = await navigator.serviceWorker.getRegistration()
  return Boolean(reg && await reg.pushManager.getSubscription())
}

function keyBytes(b64: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4)
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'))
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i)
  return out
}

/** Ask permission, subscribe with the project's public VAPID key, and store the subscription under RLS. */
export async function enablePush(userId: string): Promise<PushResult> {
  if (!isLiveConfigured || !supabase || !pushSupported()) return 'unsupported'
  try {
    const perm = await Notification.requestPermission()
    if (perm !== 'granted') return 'denied'
    const reg = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`)
    await navigator.serviceWorker.ready
    const { data, error } = await supabase.functions.invoke('push-notify', { body: { action: 'key' } })
    const publicKey = (data as { publicKey?: string } | null)?.publicKey
    if (error || !publicKey) return 'error'
    const sub = (await reg.pushManager.getSubscription())
      ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) })
    const json = sub.toJSON()
    if (!json.endpoint || !json.keys?.p256dh || !json.keys.auth) return 'error'
    const { error: saveError } = await supabase.from('push_subscriptions').upsert({
      user_id: userId,
      endpoint: json.endpoint,
      p256dh: json.keys.p256dh,
      auth: json.keys.auth,
      user_agent: navigator.userAgent.slice(0, 200),
    }, { onConflict: 'endpoint' })
    return saveError ? 'error' : 'ok'
  } catch (e) {
    console.warn('push enable failed', e instanceof Error ? `${e.name}: ${e.message}` : e)
    return 'error'
  }
}

export async function disablePush(): Promise<void> {
  if (!pushSupported() || !supabase) return
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  if (!sub) return
  await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
  await sub.unsubscribe()
}
