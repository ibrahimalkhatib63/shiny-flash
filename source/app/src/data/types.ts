export type Locale = 'ar' | 'en'
export type Privacy = 'friends' | 'custom' | 'public'
export type FlashKind = 'photo' | 'video'
export type DeliveryStatus = 'pending' | 'delivered' | 'opened' | 'expired'

export type Profile = {
  id: string
  username: string
  displayName: string
  initials: string
  birthday: string
  locale: Locale
  storyPrivacy: Privacy
  autoSaveStory: boolean
  avatar?: string
}

export type Friendship = {
  id: string
  userA: string
  userB: string
  requesterId: string
  status: 'pending' | 'accepted' | 'blocked'
}

export type Flash = {
  id: string
  authorId: string
  kind: FlashKind
  mediaDataUrl: string
  hasAudio: boolean
  viewSeconds: number | null
  source: 'camera' | 'camera_roll' | 'memory'
  status: 'ready' | 'purged'
  createdAt: number
}

export type Conversation = {
  id: string
  kind: 'direct' | 'group'
  memberIds: string[]
  directKey?: string
  lastMessageAt: number
  chatDeleteAfter: ChatRetention
  keepSnaps: boolean
}

export type ChatRetention = 'after_viewing' | '24h_after_view' | '7d_after_view' | 'never'

export type FriendList = {
  id: string
  name: string
  emoji: string
  memberIds: string[]
}

export type Delivery = {
  id: string
  flashId: string
  conversationId: string
  recipientId: string
  status: DeliveryStatus
  openedAt?: number
  expiresAt: number
  replayUsed: boolean
  screenshotAt?: number
  savedInChat: boolean
  createdAt: number
}

export type Message = {
  id: string
  conversationId: string
  senderId: string
  clientId: string
  kind: 'text' | 'flash' | 'system'
  body?: string
  flashId?: string
  deliveryId?: string
  saved: boolean
  deletedAt?: number
  createdAt: number
  viewedBy: string[]
}

export type DayItem = {
  id: string
  authorId: string
  flashId: string
  storyId?: string
  privacy?: Privacy
  postedAt: number
  expiresAt: number
  deletedAt?: number
  viewers: { userId: string; at: number; screenshot?: boolean }[]
}

export type AudienceRow = {
  storyId: string
  userId: string
}

export type Streak = {
  userA: string
  userB: string
  count: number
  expiresAt: number
  hourglass: boolean
}

export type Keep = {
  id: string
  ownerId: string
  flashId: string
  takenAt: number
}

export type Notice = {
  id: string
  userId: string
  kind: string
  actorId?: string
  body: string
  read: boolean
  createdAt: number
}

export type Draft = {
  kind: FlashKind
  mediaDataUrl: string
  hasAudio: boolean
  source: Flash['source']
  viewSeconds: number | null
  saveKeep: boolean
}

export type InboxRow = {
  conversationId: string
  otherId?: string
  title: string
  preview: string
  kind: 'photo' | 'video' | 'chat' | 'opened' | 'pending' | 'empty'
  unread: boolean
  spark?: { count: number; hourglass: boolean }
  hasNewDay: boolean
  lastAt: number
}

export type StoreState = {
  profiles: Profile[]
  sessionUserId: string | null
  friendships: Friendship[]
  flashes: Flash[]
  conversations: Conversation[]
  deliveries: Delivery[]
  messages: Message[]
  dayItems: DayItem[]
  dayAudience: AudienceRow[]
  lists: FriendList[]
  streaks: Streak[]
  keeps: Keep[]
  notices: Notice[]
  draft: Draft | null
  toast: string | null
  localeOverride: Locale | null
  passwordRecovery: boolean
}
