import type { SupabaseClient } from '@supabase/supabase-js'
import { makeStill } from './media'
import { supabase } from './client'
import type {
  ChatRetention, Conversation, FriendList, DayItem, Delivery, Draft, Flash, Friendship, InboxRow,
  Locale, Message, Notice, Profile, StoreState, Streak,
} from './types'

const DAY_MS = 24 * 60 * 60 * 1000
const UNOPENED_MS = 31 * DAY_MS
const LOCALE_KEY = 'shiny-flash-locale'

function emptyState(): StoreState {
  return {
    profiles: [],
    sessionUserId: null,
    friendships: [],
    flashes: [],
    conversations: [],
    deliveries: [],
    messages: [],
    dayItems: [],
    dayAudience: [],
    lists: [],
    streaks: [],
    keeps: [],
    notices: [],
    draft: null,
    toast: null,
    passwordRecovery: false,
    localeOverride: (localStorage.getItem(LOCALE_KEY) as Locale | null) === 'en' ? 'en'
      : (localStorage.getItem(LOCALE_KEY) === 'ar' ? 'ar' : null),
  }
}

let state: StoreState = emptyState()
const listeners = new Set<() => void>()

function emit(next: StoreState = state) {
  state = next
  listeners.forEach((fn) => fn())
}

function patch(partial: Partial<StoreState>) {
  emit({ ...state, ...partial })
}

export function subscribe(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function getState(): StoreState {
  return state
}

function db(): SupabaseClient {
  if (!supabase) throw new Error('Supabase is not configured')
  return supabase
}

/** supabase-js sends the request on then/await; a bare `void builder` never runs. */
function run(q: PromiseLike<unknown>) {
  void Promise.resolve(q).then(() => undefined, () => undefined)
}

function initialsOf(name: string): string {
  const trimmed = name.trim()
  return trimmed ? trimmed.slice(0, 1) : '?'
}

function ageYears(iso: string): number {
  const b = new Date(iso)
  const n = new Date()
  let age = n.getFullYear() - b.getFullYear()
  const m = n.getMonth() - b.getMonth()
  if (m < 0 || (m === 0 && n.getDate() < b.getDate())) age -= 1
  return age
}

function mapProfile(row: Record<string, unknown>): Profile {
  const displayName = String(row.display_name ?? '')
  const locale = row.locale === 'en' ? 'en' : 'ar'
  const storyPrivacy = row.story_privacy === 'custom' || row.story_privacy === 'public' ? row.story_privacy : 'friends'
  return {
    id: String(row.id),
    username: String(row.username ?? ''),
    displayName,
    initials: initialsOf(displayName),
    birthday: String(row.birthday ?? ''),
    locale,
    storyPrivacy,
    autoSaveStory: Boolean(row.auto_save_story),
    avatar: typeof row.avatar_path === 'string' && row.avatar_path.startsWith('data:') ? row.avatar_path : undefined,
  }
}

function mapFlash(row: Record<string, unknown>): Flash {
  const source = row.source === 'camera_roll' || row.source === 'memory' ? row.source : 'camera'
  return {
    id: String(row.id),
    authorId: String(row.author_id),
    kind: row.kind === 'video' ? 'video' : 'photo',
    mediaDataUrl: String(row.media_path ?? ''),
    hasAudio: Boolean(row.has_audio),
    viewSeconds: row.view_seconds == null ? null : Number(row.view_seconds),
    source,
    status: row.status === 'purged' ? 'purged' : 'ready',
    createdAt: new Date(String(row.created_at)).getTime(),
  }
}

function ts(value: unknown): number {
  return value ? new Date(String(value)).getTime() : 0
}

function me(): Profile {
  const user = state.profiles.find((p) => p.id === state.sessionUserId)
  if (!user) throw new Error('Not signed in')
  return user
}

function relation(a: string, b: string) {
  return state.friendships.find((f) =>
    (f.userA === a && f.userB === b) || (f.userB === a && f.userA === b),
  )
}

function areFriends(a: string, b: string) {
  return relation(a, b)?.status === 'accepted'
}

function isBlocked(a: string, b: string) {
  return relation(a, b)?.status === 'blocked'
}

function canExchange(a: string, b: string) {
  const rel = relation(a, b)
  return !!rel && (rel.status === 'pending' || rel.status === 'accepted')
}

function canSeeDayItem(item: DayItem, viewerId: string) {
  if (item.authorId === viewerId) return true
  const privacy = item.privacy ?? 'friends'
  if (privacy === 'public') return true
  if (privacy === 'custom') {
    return !!item.storyId && state.dayAudience.some((a) => a.storyId === item.storyId && a.userId === viewerId)
  }
  return areFriends(viewerId, item.authorId)
}

function streakFor(a: string, b: string) {
  return state.streaks.find((s) =>
    s.count > 0 &&
    ((s.userA === a && s.userB === b) || (s.userB === a && s.userA === b)),
  )
}

function otherOf(conv: Conversation, userId: string) {
  return conv.memberIds.find((id) => id !== userId)
}

function rowFor(conv: Conversation, userId: string): InboxRow {
  const otherId = otherOf(conv, userId)
  const other = otherId ? state.profiles.find((p) => p.id === otherId) : undefined
  const messages = state.messages.filter((m) => m.conversationId === conv.id).sort((a, b) => a.createdAt - b.createdAt)
  const last = messages[messages.length - 1]
  const incoming = state.deliveries.filter((d) => d.conversationId === conv.id && d.recipientId === userId)
  const unreadDelivery = incoming.find((d) => d.status === 'delivered' || d.status === 'pending')
  const unreadMsg = messages.some((m) => m.senderId !== userId && !m.viewedBy.includes(userId) && !m.deletedAt)
  const rel = otherId ? relation(userId, otherId) : undefined
  let kind: InboxRow['kind'] = 'empty'
  let preview = ''
  if (unreadDelivery) {
    const flash = state.flashes.find((f) => f.id === unreadDelivery.flashId)
    kind = flash?.kind === 'video' || flash?.hasAudio ? 'video' : 'photo'
    preview = kind === 'video' ? 'video' : 'photo'
  } else if (rel?.status === 'pending') {
    kind = 'pending'
    preview = 'pending'
  } else if (last?.kind === 'flash') {
    kind = 'opened'
    preview = 'opened'
  } else if (last?.kind === 'text' && last.body) {
    kind = 'chat'
    preview = last.deletedAt ? '' : last.body
  }
  const spark = otherId ? streakFor(userId, otherId) : undefined
  const hasNewDay = !!otherId && state.dayItems.some((i) =>
    i.authorId === otherId && !i.deletedAt && i.expiresAt > Date.now() && !i.viewers.some((v) => v.userId === userId),
  )
  return {
    conversationId: conv.id,
    otherId,
    title: other?.displayName ?? '',
    preview,
    kind,
    unread: !!unreadDelivery || unreadMsg,
    spark: spark ? { count: spark.count, hourglass: spark.hourglass || spark.expiresAt - Date.now() < 4 * 60 * 60 * 1000 } : undefined,
    hasNewDay,
    lastAt: conv.lastMessageAt,
  }
}

let hydrateSeq = 0

async function hydrate(userId: string | null) {
  const seq = ++hydrateSeq
  if (!userId) {
    if (seq !== hydrateSeq) return
    emit({ ...emptyState(), draft: state.draft, toast: state.toast, localeOverride: state.localeOverride, passwordRecovery: state.passwordRecovery, sessionUserId: null })
    return
  }
  const client = db()
  const [
    profilesRes,
    friendsRes,
    membersRes,
    convsRes,
    snapsRes,
    deliveriesRes,
    messagesRes,
    receiptsRes,
    itemsRes,
    viewsRes,
    streaksRes,
    memoriesRes,
    noticesRes,
    audienceRes,
    listsRes,
  ] = await Promise.all([
    client.from('profiles').select('id,username,display_name,birthday,locale,story_privacy,auto_save_story,avatar_path'),
    client.from('friendships').select('id,user_a,user_b,requester_id,status'),
    client.from('conversation_members').select('conversation_id,user_id,left_at'),
    client.from('conversations').select('id,kind,direct_key,last_message_at,chat_delete_after,keep_snaps_in_chat'),
    client.from('snaps').select('id,author_id,kind,media_path,has_audio,view_seconds,source,status,created_at'),
    client.from('snap_deliveries').select('id,snap_id,conversation_id,recipient_id,status,opened_at,expires_at,replay_used,screenshot_at,saved_in_chat,created_at'),
    client.from('messages').select('id,conversation_id,sender_id,client_id,kind,body,snap_id,saved,deleted_at,created_at'),
    client.from('message_receipts').select('message_id,user_id,viewed_at'),
    client.from('story_items').select('id,story_id,snap_id,author_id,posted_at,expires_at,deleted_at,privacy_snapshot'),
    client.from('story_views').select('story_item_id,viewer_id,viewed_at,screenshot_at'),
    client.from('streaks').select('user_a,user_b,count,expires_at,hourglass_at,status'),
    client.from('memories').select('id,owner_id,snap_id,taken_at'),
    client.from('notifications').select('id,user_id,kind,actor_id,read_at,created_at'),
    client.from('story_audience').select('story_id,user_id,effect'),
    client.from('friend_lists').select('id,name,emoji,friend_list_members(user_id)').order('created_at'),
  ])

  const profiles = (profilesRes.data ?? []).map((row) => mapProfile(row as Record<string, unknown>))
  const friendships: Friendship[] = (friendsRes.data ?? []).map((row) => ({
    id: String(row.id),
    userA: String(row.user_a),
    userB: String(row.user_b),
    requesterId: String(row.requester_id),
    status: row.status as Friendship['status'],
  }))
  const memberIdsByConv = new Map<string, string[]>()
  for (const row of membersRes.data ?? []) {
    if (row.left_at) continue
    const list = memberIdsByConv.get(String(row.conversation_id)) ?? []
    list.push(String(row.user_id))
    memberIdsByConv.set(String(row.conversation_id), list)
  }
  const conversations: Conversation[] = (convsRes.data ?? []).map((row) => ({
    id: String(row.id),
    kind: row.kind === 'group' ? 'group' : 'direct',
    memberIds: memberIdsByConv.get(String(row.id)) ?? [],
    directKey: row.direct_key ? String(row.direct_key) : undefined,
    lastMessageAt: ts(row.last_message_at),
    chatDeleteAfter: (['after_viewing', '24h_after_view', '7d_after_view', 'never'] as const).includes(row.chat_delete_after as ChatRetention)
      ? row.chat_delete_after as ChatRetention : '24h_after_view',
    keepSnaps: Boolean(row.keep_snaps_in_chat),
  }))
  const flashes = (snapsRes.data ?? []).map((row) => mapFlash(row as Record<string, unknown>))
  const deliveries: Delivery[] = (deliveriesRes.data ?? []).map((row) => ({
    id: String(row.id),
    flashId: String(row.snap_id),
    conversationId: String(row.conversation_id),
    recipientId: String(row.recipient_id),
    status: (['pending', 'delivered', 'opened', 'expired'] as const).includes(row.status as Delivery['status'])
      ? row.status as Delivery['status']
      : 'pending',
    openedAt: row.opened_at ? ts(row.opened_at) : undefined,
    expiresAt: ts(row.expires_at),
    replayUsed: Boolean(row.replay_used),
    screenshotAt: row.screenshot_at ? ts(row.screenshot_at) : undefined,
    savedInChat: Boolean(row.saved_in_chat),
    createdAt: ts(row.created_at),
  }))
  const receiptsByMessage = new Map<string, string[]>()
  for (const row of receiptsRes.data ?? []) {
    const list = receiptsByMessage.get(String(row.message_id)) ?? []
    list.push(String(row.user_id))
    receiptsByMessage.set(String(row.message_id), list)
  }
  const deliveryBySnapConv = new Map<string, string>()
  for (const d of deliveries) deliveryBySnapConv.set(`${d.flashId}:${d.conversationId}`, d.id)
  const messages: Message[] = (messagesRes.data ?? []).map((row) => {
    const flashId = row.snap_id ? String(row.snap_id) : undefined
    const conversationId = String(row.conversation_id)
    return {
      id: String(row.id),
      conversationId,
      senderId: String(row.sender_id),
      clientId: String(row.client_id),
      kind: row.kind === 'snap' ? 'flash' : row.kind === 'system' ? 'system' : 'text',
      body: row.body ? String(row.body) : undefined,
      flashId,
      deliveryId: flashId ? deliveryBySnapConv.get(`${flashId}:${conversationId}`) : undefined,
      saved: Boolean(row.saved),
      deletedAt: row.deleted_at ? ts(row.deleted_at) : undefined,
      createdAt: ts(row.created_at),
      viewedBy: receiptsByMessage.get(String(row.id)) ?? [],
    }
  })
  const viewersByItem = new Map<string, DayItem['viewers']>()
  for (const row of viewsRes.data ?? []) {
    const list = viewersByItem.get(String(row.story_item_id)) ?? []
    list.push({
      userId: String(row.viewer_id),
      at: ts(row.viewed_at),
      screenshot: Boolean(row.screenshot_at),
    })
    viewersByItem.set(String(row.story_item_id), list)
  }
  const dayItems: DayItem[] = (itemsRes.data ?? []).map((row) => ({
    id: String(row.id),
    authorId: String(row.author_id),
    flashId: String(row.snap_id),
    storyId: row.story_id ? String(row.story_id) : undefined,
    privacy: row.privacy_snapshot === 'custom' || row.privacy_snapshot === 'public' ? row.privacy_snapshot : 'friends',
    postedAt: ts(row.posted_at),
    expiresAt: ts(row.expires_at),
    deletedAt: row.deleted_at ? ts(row.deleted_at) : undefined,
    viewers: viewersByItem.get(String(row.id)) ?? [],
  }))
  const dayAudience = (audienceRes.data ?? [])
    .filter((row) => row.effect === 'allow')
    .map((row) => ({ storyId: String(row.story_id), userId: String(row.user_id) }))
  const lists: FriendList[] = (listsRes.data ?? []).map((row) => ({
    id: String(row.id),
    name: String(row.name ?? ''),
    emoji: String(row.emoji ?? ''),
    memberIds: ((row as { friend_list_members?: { user_id: string }[] }).friend_list_members ?? []).map((m) => String(m.user_id)),
  }))
  const streaks: Streak[] = (streaksRes.data ?? []).map((row) => ({
    userA: String(row.user_a),
    userB: String(row.user_b),
    count: Number(row.count ?? 0),
    expiresAt: row.expires_at ? ts(row.expires_at) : 0,
    hourglass: row.expires_at
      ? ((row.hourglass_at ? ts(row.hourglass_at) : ts(row.expires_at) - 4 * 60 * 60 * 1000) <= Date.now()
        && ts(row.expires_at) > Date.now())
      : false,
  }))
  const keeps = (memoriesRes.data ?? []).map((row) => ({
    id: String(row.id),
    ownerId: String(row.owner_id),
    flashId: String(row.snap_id),
    takenAt: ts(row.taken_at),
  }))
  const notices: Notice[] = (noticesRes.data ?? []).map((row) => {
    const actor = profiles.find((p) => p.id === String(row.actor_id ?? ''))
    return {
      id: String(row.id),
      userId: String(row.user_id),
      kind: String(row.kind),
      actorId: row.actor_id ? String(row.actor_id) : undefined,
      body: actor?.displayName ?? String(row.kind),
      read: Boolean(row.read_at),
      createdAt: ts(row.created_at),
    }
  })

  if (seq !== hydrateSeq) return
  emit({
    profiles,
    sessionUserId: userId,
    friendships,
    flashes,
    conversations,
    deliveries,
    messages,
    dayItems,
    streaks,
    keeps,
    notices,
    dayAudience,
    lists,
    draft: state.draft,
    toast: state.toast,
    localeOverride: state.localeOverride,
    passwordRecovery: state.passwordRecovery,
  })
}

const LIVE_TABLES = [
  'messages', 'snap_deliveries', 'friendships', 'streaks',
  'notifications', 'conversations', 'story_items', 'story_views',
  'message_receipts', 'story_audience',
] as const

let liveChannel: ReturnType<SupabaseClient['channel']> | null = null
let liveUserId: string | null = null
let liveTimer: ReturnType<typeof setTimeout> | null = null

function stopLive() {
  if (liveTimer) { clearTimeout(liveTimer); liveTimer = null }
  if (liveChannel) {
    void db().removeChannel(liveChannel)
    liveChannel = null
  }
  liveUserId = null
}

function startLive(userId: string) {
  if (liveUserId === userId && liveChannel) return
  stopLive()
  liveUserId = userId
  run(db().rpc('run_expiry_jobs'))
  const client = db()
  let channel = client.channel(`core:${userId}`)
  const bump = () => {
    if (liveTimer) clearTimeout(liveTimer)
    liveTimer = setTimeout(() => { void hydrate(userId) }, 400)
  }
  for (const table of LIVE_TABLES) {
    channel = channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table },
      bump,
    )
  }
  // Catch up on anything missed before the socket was ready (or while it reconnected).
  liveChannel = channel.subscribe((status) => { if (status === 'SUBSCRIBED') bump() })
}

export async function boot(): Promise<() => void> {
  const client = db()
  // supabase-js fires PASSWORD_RECOVERY while initialising, before our listener exists.
  const recoveryLink = typeof window !== 'undefined' && /(^|[#&?])type=recovery(&|$)/.test(window.location.hash)
  const { data: { session } } = await client.auth.getSession()
  await hydrate(session?.user.id ?? null)
  if (recoveryLink && session) patch({ passwordRecovery: true })
  if (session?.user.id) startLive(session.user.id)
  const { data: { subscription } } = client.auth.onAuthStateChange((event, next) => {
    if (event === 'PASSWORD_RECOVERY') patch({ passwordRecovery: true })
    const uid = next?.user.id ?? null
    void hydrate(uid)
    if (uid) startLive(uid)
    else stopLive()
  })
  return () => {
    stopLive()
    subscription.unsubscribe()
  }
}

async function ensureDirect(otherId: string): Promise<string | null> {
  const { data, error } = await db().rpc('ensure_direct_conversation', { other: otherId })
  if (error || !data) return null
  return String(data)
}

async function myStoryId(userId: string): Promise<string | null> {
  const client = db()
  const existing = await client.from('stories').select('id').eq('owner_id', userId).eq('kind', 'my_story').maybeSingle()
  if (existing.data?.id) return String(existing.data.id)
  const created = await client.from('stories').insert({ owner_id: userId, kind: 'my_story', privacy: 'friends' }).select('id').single()
  return created.data?.id ? String(created.data.id) : null
}

export const api = {
  mode: 'live' as const,
  DEMO_PASS: '',
  getState,
  resetDemo() {
    // Demo seed lives in the mock layer only.
  },
  subscribe,

  locale(): Locale {
    return state.localeOverride ?? (state.profiles.find((p) => p.id === state.sessionUserId)?.locale ?? 'ar')
  },
  async setLocale(locale: Locale) {
    localStorage.setItem(LOCALE_KEY, locale)
    patch({ localeOverride: locale, profiles: state.profiles.map((p) => p.id === state.sessionUserId ? { ...p, locale } : p) })
    const user = state.sessionUserId
    if (user) await db().from('profiles').update({ locale }).eq('id', user)
  },

  session() {
    return state.profiles.find((p) => p.id === state.sessionUserId) ?? null
  },

  async login(identifier: string, password: string): Promise<{ ok: true } | { ok: false; error: 'badLogin' }> {
    const id = identifier.trim()
    let userId: string | undefined
    if (id.includes('@')) {
      const { data, error } = await db().auth.signInWithPassword({ email: id, password })
      if (error || !data.user) return { ok: false, error: 'badLogin' }
      userId = data.user.id
    } else {
      // Username login runs server-side so no email is ever sent to the browser.
      const { data, error } = await db().functions.invoke('login-username', { body: { username: id, password } })
      const tokens = data as { access_token?: string; refresh_token?: string } | null
      if (error || !tokens?.access_token || !tokens.refresh_token) return { ok: false, error: 'badLogin' }
      const set = await db().auth.setSession({ access_token: tokens.access_token, refresh_token: tokens.refresh_token })
      if (set.error || !set.data.user) return { ok: false, error: 'badLogin' }
      userId = set.data.user.id
    }
    const data = { user: { id: userId } }
    await hydrate(data.user.id)
    patch({ toast: null })
    return { ok: true }
  },

  enterAs(_userId: string) {
    // View-as is mock-only.
  },

  async signup(input: { username: string; displayName: string; password: string; birthday: string; email?: string }): Promise<{ ok: true } | { ok: false; error: 'required' | 'ageGate' | 'usernameTaken' | 'confirmEmail' | 'rateLimited' }> {
    const username = input.username.trim().toLowerCase()
    const displayName = input.displayName.trim()
    const email = input.email?.trim() ?? ''
    if (!username || !displayName || !input.password || !input.birthday || !email) {
      return { ok: false, error: 'required' }
    }
    if (!/^[a-z0-9._]{3,16}$/.test(username)) return { ok: false, error: 'required' }
    if (ageYears(input.birthday) < 13) return { ok: false, error: 'ageGate' }
    const { data, error } = await db().auth.signUp({
      email,
      password: input.password,
      options: {
        data: {
          username,
          display_name: displayName,
          birthday: input.birthday,
          locale: 'ar',
        },
      },
    })
    if (error) {
      const msg = error.message.toLowerCase()
      const status = (error as { status?: number }).status
      if (status === 429 || msg.includes('rate') || msg.includes('too many')) {
        return { ok: false, error: 'rateLimited' }
      }
      if (msg.includes('already') || msg.includes('registered') || msg.includes('exists')) {
        return { ok: false, error: 'usernameTaken' }
      }
      return { ok: false, error: 'required' }
    }
    if (!data.session || !data.user) return { ok: false, error: 'confirmEmail' }
    // Wait briefly for the profile trigger.
    for (let i = 0; i < 8; i += 1) {
      const { data: profile } = await db().from('profiles').select('id').eq('id', data.user.id).maybeSingle()
      if (profile) break
      await new Promise((resolve) => setTimeout(resolve, 250))
    }
    await hydrate(data.user.id)
    return { ok: true }
  },

  async logout() {
    await db().auth.signOut()
    emit({ ...emptyState(), localeOverride: state.localeOverride })
  },

  async forgotPassword(email?: string): Promise<'resetSent' | 'required'> {
    const target = email?.trim()
    if (!target) return 'required'
    const { error } = await db().auth.resetPasswordForEmail(target, {
      redirectTo: `${window.location.origin}/`,
    })
    if (error) return 'required'
    return 'resetSent'
  },

  toast(message: string | null) {
    patch({ toast: message })
  },

  updateMe(partial: Partial<Pick<Profile, 'displayName' | 'storyPrivacy' | 'autoSaveStory' | 'locale'>>) {
    const user = me()
    patch({
      profiles: state.profiles.map((p) => p.id === user.id ? { ...p, ...partial } : p),
    })
    const row: Record<string, unknown> = {}
    if (partial.displayName !== undefined) row.display_name = partial.displayName
    if (partial.storyPrivacy !== undefined) row.story_privacy = partial.storyPrivacy
    if (partial.autoSaveStory !== undefined) row.auto_save_story = partial.autoSaveStory
    if (partial.locale !== undefined) row.locale = partial.locale
    if (Object.keys(row).length) run(db().from('profiles').update(row).eq('id', user.id))
    if (partial.storyPrivacy !== undefined) {
      run(db().from('stories').update({ privacy: partial.storyPrivacy }).eq('owner_id', user.id).eq('kind', 'my_story'))
    }
  },

  async setDayAudience(userIds: string[]) {
    const user = me()
    const storyId = await myStoryId(user.id)
    if (!storyId) return
    const unique = [...new Set(userIds.filter((id) => id !== user.id))]
    patch({ dayAudience: unique.map((userId) => ({ storyId, userId })) })
    await db().from('story_audience').delete().eq('story_id', storyId)
    if (unique.length) {
      await db().from('story_audience').insert(
        unique.map((userId) => ({ story_id: storyId, user_id: userId, effect: 'allow', role: 'viewer' })),
      )
    }
  },

  dayAudienceIds() {
    return [...new Set(state.dayAudience.map((row) => row.userId))]
  },

  async completePassword(password: string): Promise<'ok' | 'required'> {
    if (!password || password.length < 8) return 'required'
    const { error } = await db().auth.updateUser({ password })
    if (error) return 'required'
    return 'ok'
  },

  endRecovery() {
    patch({ passwordRecovery: false })
  },

  profile(id: string) {
    return state.profiles.find((p) => p.id === id)
  },

  async setAvatar(dataUrl: string | null) {
    const user = me()
    if (dataUrl && dataUrl.length > 60_000) return false
    patch({ profiles: state.profiles.map((p) => p.id === user.id ? { ...p, avatar: dataUrl ?? undefined } : p) })
    const { error } = await db().from('profiles').update({ avatar_path: dataUrl }).eq('id', user.id)
    return !error
  },

  async setChatSettings(conversationId: string, partial: { chatDeleteAfter?: ChatRetention; keepSnaps?: boolean }) {
    const conv = state.conversations.find((c) => c.id === conversationId)
    if (!conv) return false
    const next = { chatDeleteAfter: partial.chatDeleteAfter ?? conv.chatDeleteAfter, keepSnaps: partial.keepSnaps ?? conv.keepSnaps }
    // Official rule: Keep Snaps in Chat needs a longer retention than "after viewing".
    if (next.chatDeleteAfter === 'after_viewing') next.keepSnaps = false
    patch({ conversations: state.conversations.map((c) => c.id === conversationId ? { ...c, ...next } : c) })
    const { error } = await db().from('conversations').update({
      chat_delete_after: next.chatDeleteAfter,
      keep_snaps_in_chat: next.keepSnaps,
    }).eq('id', conversationId)
    return !error
  },

  lists(): FriendList[] {
    return state.lists
  },

  async saveList(input: { id?: string; name: string; emoji: string; memberIds: string[] }) {
    const user = me()
    const name = input.name.trim()
    if (!name) return false
    let id = input.id
    if (id) {
      await db().from('friend_lists').update({ name, emoji: input.emoji, updated_at: new Date().toISOString() }).eq('id', id)
      await db().from('friend_list_members').delete().eq('list_id', id)
    } else {
      const { data, error } = await db().from('friend_lists').insert({ owner_id: user.id, name, emoji: input.emoji }).select('id').single()
      if (error || !data) return false
      id = String(data.id)
    }
    const members = [...new Set(input.memberIds)]
    if (members.length) {
      await db().from('friend_list_members').insert(members.map((userId) => ({ list_id: id, user_id: userId })))
    }
    await hydrate(user.id)
    return true
  },

  async deleteList(id: string) {
    const user = me()
    await db().from('friend_lists').delete().eq('id', id)
    await hydrate(user.id)
  },

  searchMessages(q: string) {
    const user = me()
    const query = q.trim().toLowerCase()
    if (!query) return []
    return state.messages
      .filter((m) => !m.deletedAt && m.kind === 'text' && (m.body ?? '').toLowerCase().includes(query))
      .map((m) => {
        const conv = state.conversations.find((c) => c.id === m.conversationId)
        const otherId = conv ? otherOf(conv, user.id) : undefined
        return { message: m, other: otherId ? state.profiles.find((p) => p.id === otherId) : undefined }
      })
      .filter((x) => x.other && !isBlocked(user.id, x.other.id))
      .sort((a, b) => b.message.createdAt - a.message.createdAt)
      .slice(0, 30)
  },

  addByUsername(username: string): 'sent' | 'notFound' | 'self' | 'already' {
    const user = me()
    const handle = username.trim().replace(/^@/, '').toLowerCase()
    const target = state.profiles.find((p) => p.username.toLowerCase() === handle)
    if (!target) return 'notFound'
    if (target.id === user.id) return 'self'
    const rel = relation(user.id, target.id)
    if (rel?.status === 'accepted') return 'already'
    this.addFriend(target.id)
    return 'sent'
  },

  async saveDayItemToKeeps(itemId: string) {
    const user = me()
    const item = state.dayItems.find((i) => i.id === itemId && i.authorId === user.id)
    if (!item) return false
    if (state.keeps.some((k) => k.flashId === item.flashId)) return true
    const { error } = await db().from('memories').insert({
      owner_id: user.id,
      snap_id: item.flashId,
      taken_at: new Date().toISOString(),
      source: 'story_manual',
    })
    await hydrate(user.id)
    return !error
  },

  async exportMyData(): Promise<unknown | null> {
    const { data, error } = await db().rpc('export_my_data')
    return error ? null : data
  },

  async deleteMyAccount(): Promise<boolean> {
    const { error } = await db().rpc('delete_my_account')
    if (error) return false
    await db().auth.signOut({ scope: 'local' })
    emit({ ...emptyState(), localeOverride: state.localeOverride })
    return true
  },

  /** Typing + "in the chat" presence over Realtime broadcast/presence (no DB writes). */
  watchPresence(conversationId: string, onChange: (s: { typing: boolean; here: boolean }) => void) {
    const user = me()
    const channel = db().channel(`chat:${conversationId}`, { config: { presence: { key: user.id }, broadcast: { self: false } } })
    let typingTimer: ReturnType<typeof setTimeout> | null = null
    const snapshot = { typing: false, here: false }
    const push = () => onChange({ ...snapshot })
    channel
      .on('presence', { event: 'sync' }, () => {
        const others = Object.keys(channel.presenceState()).filter((k) => k !== user.id)
        snapshot.here = others.length > 0
        push()
      })
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        if (payload?.user === user.id) return
        snapshot.typing = Boolean(payload?.on)
        push()
        if (typingTimer) clearTimeout(typingTimer)
        if (snapshot.typing) typingTimer = setTimeout(() => { snapshot.typing = false; push() }, 4000)
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') void channel.track({ at: Date.now() })
      })
    let lastSent = 0
    return {
      typing(on: boolean) {
        const now = Date.now()
        if (on && now - lastSent < 2000) return
        lastSent = now
        void channel.send({ type: 'broadcast', event: 'typing', payload: { user: user.id, on } })
      },
      leave() {
        if (typingTimer) clearTimeout(typingTimer)
        void db().removeChannel(channel)
      },
    }
  },

  friends(status?: Friendship['status']) {
    const user = me()
    return state.friendships
      .filter((f) => (f.userA === user.id || f.userB === user.id) && (!status || f.status === status))
      .map((f) => {
        const otherId = f.userA === user.id ? f.userB : f.userA
        return { friendship: f, profile: state.profiles.find((p) => p.id === otherId)!, incoming: f.requesterId !== user.id }
      })
      .filter((x) => x.profile)
  },

  innerCircle() {
    const user = me()
    const monthAgo = Date.now() - 30 * 24 * 60 * 60 * 1000
    const traffic = (otherId: string) => state.messages.filter((m) => {
      if (m.createdAt < monthAgo) return false
      const conv = state.conversations.find((c) => c.id === m.conversationId)
      return conv ? otherOf(conv, user.id) === otherId : false
    }).length
    const score = (otherId: string) => (streakFor(user.id, otherId)?.count ?? 0) * 10 + traffic(otherId)
    return [...this.friends('accepted')]
      .map((f) => ({ f, s: score(f.profile.id) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s)
      .slice(0, 8)
      .map((x) => x.f)
  },

  searchPeople(q: string) {
    const user = me()
    const query = q.trim().toLowerCase()
    if (!query) return []
    return state.profiles
      .filter((p) => p.id !== user.id && !isBlocked(user.id, p.id))
      .filter((p) => p.username.includes(query) || p.displayName.toLowerCase().includes(query))
      .map((p) => ({ profile: p, relation: relation(user.id, p.id) }))
  },

  addFriend(userId: string) {
    const user = me()
    if (user.id === userId) return
    const existing = relation(user.id, userId)
    if (existing?.status === 'accepted') return
    if (existing?.status === 'pending' && existing.requesterId !== user.id) {
      this.acceptFriend(userId)
      return
    }
    if (existing) return
    const [userA, userB] = user.id < userId ? [user.id, userId] : [userId, user.id]
    void (async () => {
      await db().from('friendships').insert({ user_a: userA, user_b: userB, requester_id: user.id, status: 'pending' })
      await hydrate(user.id)
    })()
  },

  acceptFriend(userId: string) {
    const user = me()
    const existing = relation(user.id, userId)
    if (!existing || existing.status !== 'pending') return
    void (async () => {
      await db().from('friendships').update({ status: 'accepted' }).eq('id', existing.id)
      await hydrate(user.id)
    })()
  },

  ignoreFriend(userId: string) {
    const user = me()
    const existing = relation(user.id, userId)
    if (!existing || existing.status !== 'pending') return
    void (async () => {
      await db().from('friendships').delete().eq('id', existing.id)
      await hydrate(user.id)
    })()
  },

  setRelation(userId: string, status: 'accepted' | 'blocked' | 'remove') {
    const user = me()
    const existing = relation(user.id, userId)
    void (async () => {
      if (status === 'remove') {
        if (existing) await db().from('friendships').delete().eq('id', existing.id)
      } else if (!existing) {
        const [userA, userB] = user.id < userId ? [user.id, userId] : [userId, user.id]
        await db().from('friendships').insert({ user_a: userA, user_b: userB, requester_id: user.id, status })
      } else {
        await db().from('friendships').update({ status }).eq('id', existing.id)
      }
      await hydrate(user.id)
    })()
  },

  inbox(): InboxRow[] {
    const user = me()
    return state.conversations
      .filter((c) => c.memberIds.includes(user.id))
      .map((c) => rowFor(c, user.id))
      .filter((row) => !(row.otherId && isBlocked(user.id, row.otherId)))
      .sort((a, b) => b.lastAt - a.lastAt)
  },

  conversation(id: string) {
    const user = me()
    const conv = state.conversations.find((c) => c.id === id)
    if (!conv || !conv.memberIds.includes(user.id)) return null
    const otherId = otherOf(conv, user.id)
    const messages = state.messages
      .filter((m) => m.conversationId === id)
      .sort((a, b) => a.createdAt - b.createdAt)
    return { conv, other: otherId ? state.profiles.find((p) => p.id === otherId) : undefined, messages, spark: otherId ? streakFor(user.id, otherId) : undefined }
  },

  sendText(conversationId: string, body: string, clientId: string) {
    const user = me()
    if (!body.trim()) return
    if (state.messages.find((m) => m.senderId === user.id && m.clientId === clientId)) return
    void (async () => {
      const { data: conv } = await db().from('conversations').select('chat_delete_after').eq('id', conversationId).maybeSingle()
      const retention = conv?.chat_delete_after ?? '24h_after_view'
      const { error } = await db().from('messages').insert({
        conversation_id: conversationId,
        sender_id: user.id,
        client_id: clientId,
        kind: 'text',
        body: body.trim(),
        retention,
      })
      if (!error) {
        await db().from('conversations').update({ last_message_at: new Date().toISOString() }).eq('id', conversationId)
      }
      await hydrate(user.id)
    })()
  },

  markThreadViewed(conversationId: string) {
    const user = me()
    const pending = state.messages.filter((m) =>
      m.conversationId === conversationId &&
      m.senderId !== user.id &&
      !(m.viewedBy ?? []).includes(user.id),
    )
    if (!pending.length) return
    const now = new Date().toISOString()
    void (async () => {
      await db().from('message_receipts').upsert(
        pending.map((m) => ({ message_id: m.id, user_id: user.id, viewed_at: now })),
        { onConflict: 'message_id,user_id' },
      )
    })()
  },

  toggleSave(messageId: string) {
    const user = me()
    const message = state.messages.find((m) => m.id === messageId)
    if (!message) return
    const next = !message.saved
    patch({ messages: state.messages.map((m) => m.id === messageId ? { ...m, saved: next } : m) })
    run(db().from('messages').update({
      saved: next,
      saved_at: next ? new Date().toISOString() : null,
      saved_by: next ? user.id : null,
    }).eq('id', messageId))
  },

  deleteOwn(messageId: string) {
    const user = me()
    const message = state.messages.find((m) => m.id === messageId && m.senderId === user.id)
    if (!message) return
    patch({
      messages: state.messages.map((m) => m.id === messageId ? { ...m, deletedAt: Date.now(), body: undefined } : m),
    })
    run(db().from('messages').update({ deleted_at: new Date().toISOString() }).eq('id', messageId).eq('sender_id', user.id))
  },

  startDraft(draft: Omit<Draft, 'viewSeconds' | 'saveKeep'> & { viewSeconds?: number | null; saveKeep?: boolean }) {
    patch({
      draft: {
        viewSeconds: draft.viewSeconds ?? 7,
        saveKeep: draft.saveKeep ?? false,
        kind: draft.kind,
        mediaDataUrl: draft.mediaDataUrl,
        hasAudio: draft.hasAudio,
        source: draft.source,
      },
    })
  },

  updateDraft(partial: Partial<Draft>) {
    if (!state.draft) return
    patch({ draft: { ...state.draft, ...partial } })
  },

  clearDraft() {
    patch({ draft: null })
  },

  async sendDraft(opts: { recipientIds: string[]; postDay: boolean; clientId: string }): Promise<{ ok: true } | { ok: false; error: 'noneSelected' | 'sendFailed' }> {
    const user = me()
    const draft = state.draft
    if (!draft) return { ok: false, error: 'sendFailed' }
    if (!opts.postDay && opts.recipientIds.length === 0) return { ok: false, error: 'noneSelected' }
    const now = new Date()
    const client = db()
    const { data: snap, error: snapError } = await client.from('snaps').insert({
      author_id: user.id,
      kind: draft.kind,
      media_path: draft.mediaDataUrl,
      has_audio: draft.hasAudio,
      view_seconds: draft.viewSeconds,
      source: draft.source,
      status: 'ready',
    }).select('id').single()
    if (snapError || !snap) return { ok: false, error: 'sendFailed' }
    const snapId = String(snap.id)
    if (draft.saveKeep || (opts.postDay && user.autoSaveStory)) {
      await client.from('memories').insert({
        owner_id: user.id,
        snap_id: snapId,
        taken_at: now.toISOString(),
        source: opts.postDay && user.autoSaveStory && !draft.saveKeep ? 'story_auto' : (draft.source === 'memory' ? 'imported' : 'capture_save'),
      })
    }
    for (const recipientId of opts.recipientIds) {
      if (!canExchange(user.id, recipientId) || isBlocked(user.id, recipientId)) continue
      const convId = await ensureDirect(recipientId)
      if (!convId) continue
      const { data: delivery } = await client.from('snap_deliveries').insert({
        snap_id: snapId,
        conversation_id: convId,
        recipient_id: recipientId,
        status: 'delivered',
        delivered_at: now.toISOString(),
        expires_at: new Date(now.getTime() + UNOPENED_MS).toISOString(),
      }).select('id').single()
      await client.from('messages').insert({
        conversation_id: convId,
        sender_id: user.id,
        client_id: `${opts.clientId}_${recipientId}`,
        kind: 'snap',
        snap_id: snapId,
        retention: '24h_after_view',
      })
      await client.from('conversations').update({ last_message_at: now.toISOString() }).eq('id', convId)
      void delivery
    }
    if (opts.postDay) {
      const storyId = await myStoryId(user.id)
      if (storyId) {
        await client.from('story_items').insert({
          story_id: storyId,
          snap_id: snapId,
          author_id: user.id,
          posted_at: now.toISOString(),
          expires_at: new Date(now.getTime() + DAY_MS).toISOString(),
          privacy_snapshot: user.storyPrivacy,
        })
      }
    }
    patch({ draft: null, toast: null })
    await hydrate(user.id)
    return { ok: true }
  },

  delivery(id: string) {
    const user = me()
    const d = state.deliveries.find((x) => x.id === id)
    if (!d) return null
    const flash = state.flashes.find((f) => f.id === d.flashId)
    if (!flash) return null
    if (flash.authorId !== user.id && d.recipientId !== user.id) return null
    return { delivery: d, flash, author: state.profiles.find((p) => p.id === flash.authorId) }
  },

  openDelivery(id: string) {
    const user = me()
    const d = state.deliveries.find((x) => x.id === id && x.recipientId === user.id)
    if (!d || d.status === 'expired' || d.status === 'opened') return
    const now = Date.now()
    patch({
      deliveries: state.deliveries.map((x) => x.id === id ? { ...x, status: 'opened' as const, openedAt: now } : x),
    })
    run(db().from('snap_deliveries').update({
      status: 'opened',
      opened_at: new Date(now).toISOString(),
    }).eq('id', id).eq('recipient_id', user.id))
  },

  replayDelivery(id: string): boolean {
    const user = me()
    const d = state.deliveries.find((x) => x.id === id && x.recipientId === user.id)
    if (!d || d.replayUsed || d.status !== 'opened' || !d.openedAt) return false
    if (Date.now() - d.openedAt > 10 * 60 * 1000) return false
    const flash = state.flashes.find((f) => f.id === d.flashId)
    if (!flash || flash.status !== 'ready') return false
    patch({ deliveries: state.deliveries.map((x) => x.id === id ? { ...x, replayUsed: true } : x) })
    run(db().from('snap_deliveries').update({ replay_used: true }).eq('id', id).eq('recipient_id', user.id))
    return true
  },

  screenshotDelivery(id: string) {
    const user = me()
    const d = state.deliveries.find((x) => x.id === id && x.recipientId === user.id)
    if (!d) return
    const now = Date.now()
    patch({
      deliveries: state.deliveries.map((x) => x.id === id ? { ...x, screenshotAt: now } : x),
    })
    run(db().from('snap_deliveries').update({ screenshot_at: new Date(now).toISOString() }).eq('id', id).eq('recipient_id', user.id))
  },

  daysFeed() {
    const user = me()
    const now = Date.now()
    const authors = new Map<string, DayItem[]>()
    for (const item of state.dayItems) {
      if (item.deletedAt || item.expiresAt <= now) continue
      if (isBlocked(user.id, item.authorId)) continue
      if (item.authorId !== user.id && !canSeeDayItem(item, user.id)) continue
      const list = authors.get(item.authorId) ?? []
      list.push(item)
      authors.set(item.authorId, list)
    }
    return [...authors.entries()].map(([authorId, items]) => ({
      author: state.profiles.find((p) => p.id === authorId)!,
      items: items.sort((a, b) => a.postedAt - b.postedAt),
      unwatched: items.some((i) => i.authorId !== user.id && !i.viewers.some((v) => v.userId === user.id)),
    })).filter((x) => x.author)
  },

  myDay() {
    const user = me()
    const now = Date.now()
    return state.dayItems
      .filter((i) => i.authorId === user.id && !i.deletedAt && i.expiresAt > now)
      .sort((a, b) => a.postedAt - b.postedAt)
  },

  viewDayItem(itemId: string, screenshot = false) {
    const user = me()
    const now = new Date()
    const item = state.dayItems.find((i) => i.id === itemId)
    if (!item) return
    const existing = item.viewers.find((v) => v.userId === user.id)
    patch({
      dayItems: state.dayItems.map((i) => {
        if (i.id !== itemId) return i
        const viewers = existing
          ? i.viewers.map((v) => v.userId === user.id ? { ...v, screenshot: v.screenshot || screenshot, at: now.getTime() } : v)
          : [...i.viewers, { userId: user.id, at: now.getTime(), screenshot }]
        return { ...i, viewers }
      }),
    })
    void (async () => {
      if (!existing) {
        await db().from('story_views').insert({
          story_item_id: itemId,
          viewer_id: user.id,
          viewed_at: now.toISOString(),
          screenshot_at: screenshot ? now.toISOString() : null,
        })
      } else if (screenshot && !existing.screenshot) {
        await db().from('story_views').update({
          screenshot_at: now.toISOString(),
          viewed_at: now.toISOString(),
        }).eq('story_item_id', itemId).eq('viewer_id', user.id)
      }
    })()
  },

  deleteDayItem(itemId: string) {
    const user = me()
    patch({
      dayItems: state.dayItems.map((i) => i.id === itemId && i.authorId === user.id ? { ...i, deletedAt: Date.now() } : i),
    })
    run(db().from('story_items').update({ deleted_at: new Date().toISOString() }).eq('id', itemId).eq('author_id', user.id))
  },

  keeps() {
    const user = me()
    return state.keeps
      .filter((k) => k.ownerId === user.id)
      .map((k) => ({ keep: k, flash: state.flashes.find((f) => f.id === k.flashId) }))
      .filter((x) => x.flash)
      .sort((a, b) => b.keep.takenAt - a.keep.takenAt)
  },

  deleteKeep(keepId: string) {
    const user = me()
    patch({ keeps: state.keeps.filter((k) => !(k.id === keepId && k.ownerId === user.id)) })
    run(db().from('memories').delete().eq('id', keepId).eq('owner_id', user.id))
  },

  resendKeep(keepId: string) {
    const user = me()
    const keep = state.keeps.find((k) => k.id === keepId && k.ownerId === user.id)
    const flash = keep && state.flashes.find((f) => f.id === keep.flashId)
    if (!flash) return false
    this.startDraft({
      kind: flash.kind,
      mediaDataUrl: flash.mediaDataUrl || makeStill(flash.id, 'Keep'),
      hasAudio: flash.hasAudio,
      source: 'memory',
      viewSeconds: flash.viewSeconds,
      saveKeep: false,
    })
    return true
  },

  notices() {
    const user = me()
    return state.notices.filter((n) => n.userId === user.id).sort((a, b) => b.createdAt - a.createdAt)
  },

  markNoticesRead() {
    const user = me()
    const now = new Date().toISOString()
    patch({ notices: state.notices.map((n) => n.userId === user.id ? { ...n, read: true } : n) })
    run(db().from('notifications').update({ read_at: now }).eq('user_id', user.id).is('read_at', null))
  },

  report(subject: string) {
    const user = me()
    const payload: Record<string, unknown> = { reporter_id: user.id, reason: 'user report' }
    if (state.messages.some((m) => m.id === subject)) payload.message_id = subject
    else if (state.dayItems.some((i) => i.id === subject)) payload.story_item_id = subject
    else if (state.flashes.some((f) => f.id === subject)) payload.snap_id = subject
    else payload.subject_user_id = subject
    patch({ toast: 'reported' })
    run(db().from('reports').insert(payload))
  },
}
