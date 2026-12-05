import { makeStill } from './media'
import type {
  FriendList,
  Conversation, DayItem, Delivery, Draft, Flash, Friendship, InboxRow,
  Locale, Message, Notice, Profile, StoreState, Streak,
} from './types'

const KEY = 'shiny-flash-v1'
const DEMO_PASS = 'flash24'
const DAY_MS = 24 * 60 * 60 * 1000
const UNOPENED_MS = 31 * DAY_MS

export const ids = {
  ibrahim: 'u_ibrahim',
  lina: 'u_lina',
  omar: 'u_omar',
  nour: 'u_nour',
  sam: 'u_sam',
  rami: 'u_rami',
  zahra: 'u_zahra',
}

function uid(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`
}

function pair(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a]
}

function directKey(a: string, b: string): string {
  const [x, y] = pair(a, b)
  return `${x}:${y}`
}

function ageYears(iso: string): number {
  const b = new Date(iso)
  const n = new Date()
  let age = n.getFullYear() - b.getFullYear()
  const m = n.getMonth() - b.getMonth()
  if (m < 0 || (m === 0 && n.getDate() < b.getDate())) age -= 1
  return age
}

function buildSeed(): StoreState {
  const now = Date.now()
  const profiles: Profile[] = [
    { id: ids.ibrahim, username: 'ibrahim', displayName: 'إبراهيم الخطيب', initials: 'ا', birthday: '1999-08-18', locale: 'ar', storyPrivacy: 'friends', autoSaveStory: false },
    { id: ids.lina, username: 'lina', displayName: 'لينا حسن', initials: 'ل', birthday: '1998-03-12', locale: 'ar', storyPrivacy: 'friends', autoSaveStory: true },
    { id: ids.omar, username: 'omar', displayName: 'عمر فاضل', initials: 'ع', birthday: '1997-11-02', locale: 'ar', storyPrivacy: 'friends', autoSaveStory: false },
    { id: ids.nour, username: 'nour', displayName: 'نور عبدالرحمن بن خالد الطويل', initials: 'ن', birthday: '2000-01-22', locale: 'ar', storyPrivacy: 'friends', autoSaveStory: false },
    { id: ids.sam, username: 'sam', displayName: 'سام نور', initials: 'س', birthday: '2001-06-09', locale: 'en', storyPrivacy: 'friends', autoSaveStory: false },
    { id: ids.rami, username: 'rami', displayName: 'رامي يوسف', initials: 'ر', birthday: '1996-04-30', locale: 'ar', storyPrivacy: 'friends', autoSaveStory: false },
    { id: ids.zahra, username: 'zahra', displayName: 'زهرة أحمد', initials: 'ز', birthday: '2002-09-14', locale: 'ar', storyPrivacy: 'friends', autoSaveStory: false },
  ]

  const friend = (a: string, b: string, requester: string, status: Friendship['status']): Friendship => {
    const [userA, userB] = pair(a, b)
    return { id: `fr_${userA}_${userB}`, userA, userB, requesterId: requester, status }
  }
  const friendships: Friendship[] = [
    friend(ids.ibrahim, ids.lina, ids.ibrahim, 'accepted'),
    friend(ids.ibrahim, ids.omar, ids.omar, 'accepted'),
    friend(ids.ibrahim, ids.nour, ids.ibrahim, 'accepted'),
    friend(ids.ibrahim, ids.sam, ids.sam, 'pending'),
    friend(ids.lina, ids.omar, ids.lina, 'accepted'),
  ]

  const still = (id: string, authorId: string, kind: Flash['kind'], label: string, hasAudio: boolean): Flash => ({
    id, authorId, kind, mediaDataUrl: makeStill(id, label), hasAudio,
    viewSeconds: kind === 'video' ? null : 7, source: 'camera', status: 'ready', createdAt: now - 20 * 60 * 1000,
  })
  const flashes: Flash[] = [
    still('f_lina_photo', ids.lina, 'photo', 'Lina', false),
    still('f_omar_video', ids.omar, 'video', 'Omar', true),
    still('f_lina_day', ids.lina, 'photo', 'Day', false),
    still('f_nour_chat', ids.nour, 'photo', 'Nour', false),
  ]

  const conv = (a: string, b: string, last: number): Conversation => ({
    id: `c_${directKey(a, b).replace(':', '_')}`,
    kind: 'direct',
    memberIds: [a, b], chatDeleteAfter: '24h_after_view', keepSnaps: false,
    directKey: directKey(a, b),
    lastMessageAt: last,
  })
  const conversations: Conversation[] = [
    conv(ids.ibrahim, ids.lina, now - 5 * 60 * 1000),
    conv(ids.ibrahim, ids.omar, now - 40 * 60 * 1000),
    conv(ids.ibrahim, ids.nour, now - 2 * 60 * 60 * 1000),
    conv(ids.ibrahim, ids.sam, now - 8 * 60 * 60 * 1000),
  ]

  const findConv = (a: string, b: string) =>
    conversations.find((c) => c.directKey === directKey(a, b))!

  const deliveries: Delivery[] = [
    {
      id: 'd_lina_photo', flashId: 'f_lina_photo', conversationId: findConv(ids.ibrahim, ids.lina).id,
      recipientId: ids.ibrahim, status: 'delivered', expiresAt: now + UNOPENED_MS, replayUsed: false,
      savedInChat: false, createdAt: now - 6 * 60 * 1000,
    },
    {
      id: 'd_omar_video', flashId: 'f_omar_video', conversationId: findConv(ids.ibrahim, ids.omar).id,
      recipientId: ids.ibrahim, status: 'delivered', expiresAt: now + UNOPENED_MS, replayUsed: false,
      savedInChat: false, createdAt: now - 40 * 60 * 1000,
    },
  ]

  const messages: Message[] = [
    {
      id: 'm_lina_flash', conversationId: findConv(ids.ibrahim, ids.lina).id, senderId: ids.lina,
      clientId: 'seed_lina_flash', kind: 'flash', flashId: 'f_lina_photo', deliveryId: 'd_lina_photo',
      saved: false, createdAt: now - 6 * 60 * 1000, viewedBy: [],
    },
    {
      id: 'm_omar_flash', conversationId: findConv(ids.ibrahim, ids.omar).id, senderId: ids.omar,
      clientId: 'seed_omar_flash', kind: 'flash', flashId: 'f_omar_video', deliveryId: 'd_omar_video',
      saved: false, createdAt: now - 40 * 60 * 1000, viewedBy: [],
    },
    {
      id: 'm_nour_1', conversationId: findConv(ids.ibrahim, ids.nour).id, senderId: ids.nour,
      clientId: 'seed_nour_1', kind: 'text', body: 'واجهك على المارينا؟', saved: false,
      createdAt: now - 2 * 60 * 60 * 1000, viewedBy: [ids.nour],
    },
    {
      id: 'm_nour_2', conversationId: findConv(ids.ibrahim, ids.nour).id, senderId: ids.ibrahim,
      clientId: 'seed_nour_2', kind: 'text', body: 'في الطريق.', saved: true,
      createdAt: now - 2 * 60 * 60 * 1000 + 30000, viewedBy: [ids.ibrahim, ids.nour],
    },
    {
      id: 'm_sam_1', conversationId: findConv(ids.ibrahim, ids.sam).id, senderId: ids.sam,
      clientId: 'seed_sam_1', kind: 'text', body: 'Hi — add me back?', saved: false,
      createdAt: now - 8 * 60 * 60 * 1000, viewedBy: [ids.sam],
    },
  ]

  const dayItems: DayItem[] = [
    {
      id: 'day_lina', authorId: ids.lina, flashId: 'f_lina_day',
      postedAt: now - 3 * 60 * 60 * 1000, expiresAt: now + 21 * 60 * 60 * 1000,
      viewers: [],
    },
  ]

  const streaks: Streak[] = [
    { userA: pair(ids.ibrahim, ids.lina)[0], userB: pair(ids.ibrahim, ids.lina)[1], count: 14, expiresAt: now + 3.5 * 60 * 60 * 1000, hourglass: true },
  ]

  const notices: Notice[] = [
    { id: 'n1', userId: ids.ibrahim, kind: 'friend_request', actorId: ids.sam, body: 'سام نور أضافك', read: false, createdAt: now - 8 * 60 * 60 * 1000 },
    { id: 'n2', userId: ids.ibrahim, kind: 'streak_hourglass', actorId: ids.lina, body: 'شرارة لينا أوشكت تنتهي', read: false, createdAt: now - 10 * 60 * 1000 },
  ]

  return {
    profiles, sessionUserId: null, friendships, flashes, conversations, deliveries,
    messages, dayItems, dayAudience: [], lists: [], streaks, keeps: [], notices, draft: null, toast: null, localeOverride: null, passwordRecovery: false,
  }
}

function load(): StoreState {
  const fresh = buildSeed()
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return fresh
    const saved = JSON.parse(raw) as StoreState
    // Rehydrate media if a previous session dropped canvases.
    for (const f of saved.flashes) {
      if (!f.mediaDataUrl) {
        const match = fresh.flashes.find((x) => x.id === f.id)
        f.mediaDataUrl = match?.mediaDataUrl ?? makeStill(f.id, f.authorId)
      }
    }
    return { ...fresh, ...saved, toast: null, dayAudience: saved.dayAudience ?? [], passwordRecovery: false }
  } catch {
    return fresh
  }
}


function hydrateFromQuery(current: StoreState): StoreState {
  if (typeof window === 'undefined') return current
  const as = new URLSearchParams(window.location.search).get('as')
  const map: Record<string, string> = { ibrahim: ids.ibrahim, lina: ids.lina, zahra: ids.zahra }
  if (as && map[as]) return { ...current, sessionUserId: map[as] }
  return current
}

let state: StoreState = typeof window === 'undefined' ? {
  profiles: [], sessionUserId: null, friendships: [], flashes: [], conversations: [],
  deliveries: [], messages: [], dayItems: [], dayAudience: [], lists: [], streaks: [], keeps: [], notices: [],
  draft: null, toast: null, localeOverride: null, passwordRecovery: false,
} : hydrateFromQuery(load())

const listeners = new Set<() => void>()

function emit(next: StoreState) {
  state = next
  try { localStorage.setItem(KEY, JSON.stringify({ ...next, toast: null })) } catch { /* ignore quota */ }
  listeners.forEach((l) => l())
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

export function resetDemo(): void {
  localStorage.removeItem(KEY)
  emit(buildSeed())
}

function me(): Profile {
  const p = state.profiles.find((x) => x.id === state.sessionUserId)
  if (!p) throw new Error('not signed in')
  return p
}

function otherOf(conv: Conversation, userId: string): string | undefined {
  return conv.memberIds.find((id) => id !== userId)
}

function relation(a: string, b: string): Friendship | undefined {
  const [userA, userB] = pair(a, b)
  return state.friendships.find((f) => f.userA === userA && f.userB === userB)
}

function isBlocked(a: string, b: string): boolean {
  return relation(a, b)?.status === 'blocked'
}

function areFriends(a: string, b: string): boolean {
  return relation(a, b)?.status === 'accepted'
}

function canExchange(a: string, b: string): boolean {
  const r = relation(a, b)
  return !!r && (r.status === 'accepted' || r.status === 'pending')
}


function bumpSpark(a: string, b: string) {
  const [userA, userB] = pair(a, b)
  const now = Date.now()
  const existing = state.streaks.find((s) => s.userA === userA && s.userB === userB)
  if (!existing) {
    const recentFromOther = state.deliveries.some((d) => {
      const flash = state.flashes.find((f) => f.id === d.flashId)
      return flash && flash.authorId === b && d.recipientId === a && now - d.createdAt < DAY_MS
    })
    state = {
      ...state,
      streaks: [...state.streaks, {
        userA, userB,
        count: recentFromOther ? 1 : 0,
        expiresAt: now + DAY_MS,
        hourglass: false,
      }],
    }
    return
  }
  // Increment only when both sides have sent a photo/video flash in this window.
  // The send path records last-send in notices tag — keep it simple: increment when the
  // other person already sent a flash in the last 24h, otherwise start/refresh the window.
  const recentFromOther = state.deliveries.some((d) => {
    const flash = state.flashes.find((f) => f.id === d.flashId)
    return flash && flash.authorId === b && d.recipientId === a && now - d.createdAt < DAY_MS
  })
  const next = existing.count + (recentFromOther ? 1 : 0)
  state = {
    ...state,
    streaks: state.streaks.map((s) => s === existing
      ? { ...s, count: Math.max(1, next || existing.count), expiresAt: now + DAY_MS, hourglass: false }
      : s),
  }
}

export const api = {
  mode: 'mock' as const,
  DEMO_PASS,
  getState,
  resetDemo,
  subscribe,

  locale(): Locale {
    return state.localeOverride ?? (state.profiles.find((p) => p.id === state.sessionUserId)?.locale ?? 'ar')
  },
  setLocale(locale: Locale) {
    patch({ localeOverride: locale })
  },

  session() {
    return state.profiles.find((p) => p.id === state.sessionUserId) ?? null
  },

  async login(username: string, password: string): Promise<{ ok: true } | { ok: false; error: 'badLogin' }> {
    const profile = state.profiles.find((p) => p.username.toLowerCase() === username.trim().toLowerCase())
    if (!profile || password !== DEMO_PASS) return { ok: false, error: 'badLogin' }
    patch({ sessionUserId: profile.id, toast: null })
    return { ok: true }
  },

  enterAs(userId: string) {
    if (state.profiles.some((p) => p.id === userId)) patch({ sessionUserId: userId, toast: null })
  },

  async signup(input: { username: string; displayName: string; password: string; birthday: string; email?: string }): Promise<{ ok: true } | { ok: false; error: 'required' | 'ageGate' | 'usernameTaken' | 'confirmEmail' }> {
    if (!input.username.trim() || !input.displayName.trim() || !input.password || !input.birthday) {
      return { ok: false, error: 'required' }
    }
    if (ageYears(input.birthday) < 13) return { ok: false, error: 'ageGate' }
    if (state.profiles.some((p) => p.username.toLowerCase() === input.username.trim().toLowerCase())) {
      return { ok: false, error: 'usernameTaken' }
    }
    const profile: Profile = {
      id: uid('u'),
      username: input.username.trim().toLowerCase(),
      displayName: input.displayName.trim(),
      initials: input.displayName.trim().slice(0, 1),
      birthday: input.birthday,
      locale: 'ar',
      storyPrivacy: 'friends',
      autoSaveStory: false,
    }
    patch({ profiles: [...state.profiles, profile], sessionUserId: profile.id })
    return { ok: true }
  },

  async logout() {
    patch({ sessionUserId: null, draft: null })
  },

  async forgotPassword(_email?: string): Promise<'resetSent' | 'required'> {
    return 'resetSent'
  },

  toast(message: string | null) {
    patch({ toast: message })
  },

  async setAvatar(dataUrl: string | null) {
    const user = me()
    patch({ profiles: state.profiles.map((p) => p.id === user.id ? { ...p, avatar: dataUrl ?? undefined } : p) })
    return true
  },

  async setChatSettings(conversationId: string, partial: { chatDeleteAfter?: Conversation['chatDeleteAfter']; keepSnaps?: boolean }) {
    patch({
      conversations: state.conversations.map((c) => {
        if (c.id !== conversationId) return c
        const next = { ...c, ...partial }
        if (next.chatDeleteAfter === 'after_viewing') next.keepSnaps = false
        return next
      }),
    })
    return true
  },

  lists(): FriendList[] {
    return state.lists
  },

  async saveList(input: { id?: string; name: string; emoji: string; memberIds: string[] }) {
    const name = input.name.trim()
    if (!name) return false
    const row: FriendList = { id: input.id ?? uid('l'), name, emoji: input.emoji, memberIds: [...new Set(input.memberIds)] }
    patch({ lists: input.id ? state.lists.map((l) => l.id === input.id ? row : l) : [...state.lists, row] })
    return true
  },

  async deleteList(id: string) {
    patch({ lists: state.lists.filter((l) => l.id !== id) })
  },

  searchMessages(q: string) {
    const user = me()
    const query = q.trim().toLowerCase()
    if (!query) return []
    return state.messages
      .filter((m) => !m.deletedAt && m.kind === 'text' && (m.body ?? '').toLowerCase().includes(query))
      .map((m) => {
        const conv = state.conversations.find((c) => c.id === m.conversationId)
        const otherId = conv?.memberIds.find((x) => x !== user.id)
        return { message: m, other: otherId ? state.profiles.find((p) => p.id === otherId) : undefined }
      })
      .filter((x) => x.other)
      .slice(0, 30)
  },

  addByUsername(username: string): 'sent' | 'notFound' | 'self' | 'already' {
    const user = me()
    const handle = username.trim().replace(/^@/, '').toLowerCase()
    const target = state.profiles.find((p) => p.username.toLowerCase() === handle)
    if (!target) return 'notFound'
    if (target.id === user.id) return 'self'
    if (areFriends(user.id, target.id)) return 'already'
    this.addFriend(target.id)
    return 'sent'
  },

  async saveDayItemToKeeps(itemId: string) {
    const user = me()
    const item = state.dayItems.find((i) => i.id === itemId && i.authorId === user.id)
    if (!item) return false
    if (state.keeps.some((k) => k.ownerId === user.id && k.flashId === item.flashId)) return true
    patch({ keeps: [...state.keeps, { id: uid('k'), ownerId: user.id, flashId: item.flashId, takenAt: Date.now() }] })
    return true
  },

  async exportMyData(): Promise<unknown | null> {
    return { demo: true }
  },

  async deleteMyAccount(): Promise<boolean> {
    patch({ sessionUserId: null, draft: null })
    return true
  },

  watchPresence(_conversationId: string, onChange: (s: { typing: boolean; here: boolean }) => void) {
    onChange({ typing: false, here: false })
    return { typing(_on: boolean) { /* mock: no peers */ }, leave() { /* nothing to close */ } }
  },

  updateMe(partial: Partial<Pick<Profile, 'displayName' | 'storyPrivacy' | 'autoSaveStory' | 'locale'>>) {
    const user = me()
    patch({
      profiles: state.profiles.map((p) => p.id === user.id ? { ...p, ...partial } : p),
    })
  },

  async setDayAudience(userIds: string[]) {
    const user = me()
    const unique = [...new Set(userIds.filter((id) => id !== user.id))]
    const storyId = 'my_story_' + user.id
    patch({ dayAudience: unique.map((userId) => ({ storyId, userId })) })
  },

  dayAudienceIds() {
    return [...new Set(state.dayAudience.map((row) => row.userId))]
  },

  async completePassword(_password: string): Promise<'ok' | 'required'> {
    return 'ok'
  },

  endRecovery() {
    patch({ passwordRecovery: false })
  },

  profile(id: string) {
    return state.profiles.find((p) => p.id === id)
  },

  friends(status?: Friendship['status']) {
    const user = me()
    return state.friendships
      .filter((f) => (f.userA === user.id || f.userB === user.id) && (!status || f.status === status))
      .map((f) => {
        const otherId = f.userA === user.id ? f.userB : f.userA
        return { friendship: f, profile: state.profiles.find((p) => p.id === otherId)! , incoming: f.requesterId !== user.id }
      })
      .filter((x) => x.profile)
  },

  innerCircle() {
    const user = me()
    return [...this.friends('accepted')]
      .sort((a, b) => {
        const sa = streakFor(user.id, a.profile.id)?.count ?? 0
        const sb = streakFor(user.id, b.profile.id)?.count ?? 0
        return sb - sa
      })
      .slice(0, 8)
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
    const [userA, userB] = pair(user.id, userId)
    const row: Friendship = { id: uid('fr'), userA, userB, requesterId: user.id, status: 'pending' }
    const notice: Notice = {
      id: uid('n'), userId, kind: 'friend_request', actorId: user.id,
      body: `${user.displayName}`, read: false, createdAt: Date.now(),
    }
    patch({ friendships: [...state.friendships, row], notices: [notice, ...state.notices] })
  },

  acceptFriend(userId: string) {
    const user = me()
    patch({
      friendships: state.friendships.map((f) => {
        const matches = (f.userA === user.id && f.userB === userId) || (f.userB === user.id && f.userA === userId)
        return matches && f.status === 'pending' ? { ...f, status: 'accepted' } : f
      }),
    })
  },

  ignoreFriend(userId: string) {
    const user = me()
    patch({
      friendships: state.friendships.filter((f) => {
        const matches = (f.userA === user.id && f.userB === userId) || (f.userB === user.id && f.userA === userId)
        return !(matches && f.status === 'pending')
      }),
    })
  },

  setRelation(userId: string, status: 'accepted' | 'blocked' | 'remove') {
    const user = me()
    if (status === 'remove') {
      patch({
        friendships: state.friendships.filter((f) => {
          const matches = (f.userA === user.id && f.userB === userId) || (f.userB === user.id && f.userA === userId)
          return !matches
        }),
      })
      return
    }
    const existing = relation(user.id, userId)
    if (!existing) {
      const [userA, userB] = pair(user.id, userId)
      patch({ friendships: [...state.friendships, { id: uid('fr'), userA, userB, requesterId: user.id, status }] })
      return
    }
    patch({
      friendships: state.friendships.map((f) => f.id === existing.id ? { ...f, status } : f),
    })
  },

  inbox(): InboxRow[] {
    const user = me()
    return state.conversations
      .filter((c) => c.memberIds.includes(user.id))
      .map((c) => rowFor(c, user.id))
      .filter((row) => {
        const other = row.otherId
        if (other && isBlocked(user.id, other)) return false
        return true
      })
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
    const existing = state.messages.find((m) => m.senderId === user.id && m.clientId === clientId)
    if (existing) return
    const message: Message = {
      id: uid('m'), conversationId, senderId: user.id, clientId, kind: 'text',
      body: body.trim(), saved: false, createdAt: Date.now(), viewedBy: [user.id],
    }
    patch({
      messages: [...state.messages, message],
      conversations: state.conversations.map((c) => c.id === conversationId ? { ...c, lastMessageAt: message.createdAt } : c),
    })
  },

  markThreadViewed(conversationId: string) {
    const user = me()
    const now = Date.now()
    patch({
      messages: state.messages.map((m) => {
        if (m.conversationId !== conversationId || m.senderId === user.id) return m
        if ((m.viewedBy ?? []).includes(user.id)) return m
        return { ...m, viewedBy: [...(m.viewedBy ?? []), user.id] }
      }),
    })
    void now
  },

  toggleSave(messageId: string) {
    const user = me()
    patch({
      messages: state.messages.map((m) => {
        if (m.id !== messageId) return m
        const conv = state.conversations.find((c) => c.id === m.conversationId)
        if (!conv?.memberIds.includes(user.id)) return m
        return { ...m, saved: !m.saved }
      }),
    })
  },

  deleteOwn(messageId: string) {
    const user = me()
    patch({
      messages: state.messages.map((m) => m.id === messageId && m.senderId === user.id
        ? { ...m, deletedAt: Date.now(), body: undefined }
        : m),
    })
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
    const now = Date.now()
    const flash: Flash = {
      id: uid('f'), authorId: user.id, kind: draft.kind, mediaDataUrl: draft.mediaDataUrl,
      hasAudio: draft.hasAudio, viewSeconds: draft.viewSeconds, source: draft.source,
      status: 'ready', createdAt: now,
    }
    let flashes = [...state.flashes, flash]
    let keeps = state.keeps
    if (draft.saveKeep || (opts.postDay && user.autoSaveStory)) {
      keeps = [...keeps, { id: uid('k'), ownerId: user.id, flashId: flash.id, takenAt: now }]
    }
    let conversations = state.conversations
    let deliveries = state.deliveries
    let messages = state.messages
    for (const recipientId of opts.recipientIds) {
      if (!canExchange(user.id, recipientId) || isBlocked(user.id, recipientId)) continue
      let conv = conversations.find((c) => c.directKey === directKey(user.id, recipientId))
      if (!conv) {
        conv = { id: uid('c'), kind: 'direct', memberIds: [user.id, recipientId], directKey: directKey(user.id, recipientId), lastMessageAt: now, chatDeleteAfter: '24h_after_view', keepSnaps: false }
        conversations = [...conversations, conv]
      } else {
        conversations = conversations.map((c) => c.id === conv!.id ? { ...c, lastMessageAt: now } : c)
      }
      const delivery: Delivery = {
        id: uid('d'), flashId: flash.id, conversationId: conv.id, recipientId,
        status: 'delivered', expiresAt: now + UNOPENED_MS, replayUsed: false, savedInChat: false, createdAt: now,
      }
      deliveries = [...deliveries, delivery]
      messages = [...messages, {
        id: uid('m'), conversationId: conv.id, senderId: user.id, clientId: `${opts.clientId}_${recipientId}`,
        kind: 'flash', flashId: flash.id, deliveryId: delivery.id, saved: false, createdAt: now, viewedBy: [user.id],
      }]
      state = { ...state, deliveries, flashes }
      bumpSpark(user.id, recipientId)
      deliveries = state.deliveries
    }
    let dayItems = state.dayItems
    if (opts.postDay) {
      dayItems = [...dayItems, {
        id: uid('day'), authorId: user.id, flashId: flash.id, storyId: 'my_story_' + user.id,
        privacy: user.storyPrivacy, postedAt: now,
        expiresAt: now + DAY_MS, viewers: [],
      }]
    }
    emit({ ...state, flashes, keeps, conversations, deliveries, messages, dayItems, draft: null, toast: null })
    return { ok: true }
  },

  delivery(id: string) {
    const user = me()
    const d = state.deliveries.find((x) => x.id === id)
    if (!d) return null
    const flash = state.flashes.find((f) => f.id === d.flashId)
    if (!flash) return null
    const author = flash.authorId === user.id || d.recipientId === user.id
    if (!author) return null
    return { delivery: d, flash, author: state.profiles.find((p) => p.id === flash.authorId) }
  },

  openDelivery(id: string) {
    const user = me()
    const d = state.deliveries.find((x) => x.id === id && x.recipientId === user.id)
    if (!d || d.status === 'expired') return
    const now = Date.now()
    if (d.status === 'opened') return
    const deliveries = state.deliveries.map((x) => x.id === id ? { ...x, status: 'opened' as const, openedAt: now } : x)
    const flash = state.flashes.find((f) => f.id === d.flashId)
    const notices = [...state.notices]
    if (flash) {
      notices.unshift({
        id: uid('n'), userId: flash.authorId, kind: 'snap_opened', actorId: user.id,
        body: user.displayName, read: false, createdAt: now,
      })
    }
    // Media stays until a later purge job (after the replay window). Wiping here
    // would break the in-progress player and a single replay.
    patch({ deliveries, notices })
  },

  replayDelivery(id: string): boolean {
    const user = me()
    const d = state.deliveries.find((x) => x.id === id && x.recipientId === user.id)
    if (!d || d.replayUsed || d.status !== 'opened' || !d.openedAt) return false
    if (Date.now() - d.openedAt > 10 * 60 * 1000) return false
    const flash = state.flashes.find((f) => f.id === d.flashId)
    if (!flash || flash.status !== 'ready') return false
    patch({ deliveries: state.deliveries.map((x) => x.id === id ? { ...x, replayUsed: true } : x) })
    return true
  },

  screenshotDelivery(id: string) {
    const user = me()
    const d = state.deliveries.find((x) => x.id === id && x.recipientId === user.id)
    if (!d) return
    const flash = state.flashes.find((f) => f.id === d.flashId)
    const notices = [...state.notices]
    if (flash) {
      notices.unshift({
        id: uid('n'), userId: flash.authorId, kind: 'snap_screenshot', actorId: user.id,
        body: user.displayName, read: false, createdAt: Date.now(),
      })
    }
    patch({
      deliveries: state.deliveries.map((x) => x.id === id ? { ...x, screenshotAt: Date.now() } : x),
      notices,
    })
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
    const now = Date.now()
    const item = state.dayItems.find((i) => i.id === itemId)
    const already = item?.viewers.some((v) => v.userId === user.id && v.screenshot)
    patch({
      dayItems: state.dayItems.map((i) => {
        if (i.id !== itemId) return i
        const existing = i.viewers.find((v) => v.userId === user.id)
        const viewers = existing
          ? i.viewers.map((v) => v.userId === user.id ? { ...v, screenshot: v.screenshot || screenshot, at: now } : v)
          : [...i.viewers, { userId: user.id, at: now, screenshot }]
        return { ...i, viewers }
      }),
      notices: screenshot && item && item.authorId !== user.id && !already
        ? [...state.notices, {
            id: uid('n'), userId: item.authorId, kind: 'story_screenshot', actorId: user.id,
            body: user.displayName, read: false, createdAt: now,
          }]
        : state.notices,
    })
  },

  deleteDayItem(itemId: string) {
    const user = me()
    patch({
      dayItems: state.dayItems.map((i) => i.id === itemId && i.authorId === user.id ? { ...i, deletedAt: Date.now() } : i),
    })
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
  },

  resendKeep(keepId: string) {
    const user = me()
    const keep = state.keeps.find((k) => k.id === keepId && k.ownerId === user.id)
    const flash = keep && state.flashes.find((f) => f.id === keep.flashId)
    if (!flash) return false
    this.startDraft({
      kind: flash.kind, mediaDataUrl: flash.mediaDataUrl || makeStill(flash.id, 'Keep'),
      hasAudio: flash.hasAudio, source: 'memory', viewSeconds: flash.viewSeconds, saveKeep: false,
    })
    return true
  },

  notices() {
    const user = me()
    return state.notices.filter((n) => n.userId === user.id).sort((a, b) => b.createdAt - a.createdAt)
  },

  markNoticesRead() {
    const user = me()
    patch({ notices: state.notices.map((n) => n.userId === user.id ? { ...n, read: true } : n) })
  },

  report(subject: string) {
    const user = me()
    patch({
      notices: [{
        id: uid('n'), userId: user.id, kind: 'report', body: subject, read: true, createdAt: Date.now(),
      }, ...state.notices],
      toast: 'reported',
    })
  },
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

function streakFor(a: string, b: string): Streak | undefined {
  const [userA, userB] = pair(a, b)
  return getState().streaks.find((s) => s.userA === userA && s.userB === userB && s.count > 0)
}

function rowFor(conv: Conversation, userId: string): InboxRow {
  const otherId = otherOf(conv, userId)
  const other = otherId ? getState().profiles.find((p) => p.id === otherId) : undefined
  const messages = getState().messages.filter((m) => m.conversationId === conv.id)
  const last = messages[messages.length - 1]
  const incoming = getState().deliveries.filter((d) => d.conversationId === conv.id && d.recipientId === userId)
  const unreadDelivery = incoming.find((d) => d.status === 'delivered' || d.status === 'pending')
  const unreadMsg = messages.some((m) => m.senderId !== userId && !m.viewedBy.includes(userId) && !m.deletedAt)
  const rel = otherId ? relation(userId, otherId) : undefined
  let kind: InboxRow['kind'] = 'empty'
  let preview = ''
  if (unreadDelivery) {
    const flash = getState().flashes.find((f) => f.id === unreadDelivery.flashId)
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
  const hasNewDay = !!otherId && getState().dayItems.some((i) =>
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

// silence unused in case of tree shaking edge
