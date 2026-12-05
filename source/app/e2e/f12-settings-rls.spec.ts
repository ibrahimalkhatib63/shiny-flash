import { test, expect, request as pwRequest } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { attachErrorGuards, login, acc, expectNoGuardErrors, useDemoStill } from './helpers'

function env(): { url: string; key: string } {
  const raw = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../.env'), 'utf8')
  const map: Record<string, string> = {}
  for (const line of raw.split('\n')) {
    if (!line.trim() || line.startsWith('#') || !line.includes('=')) continue
    const [k, ...rest] = line.split('=')
    map[k] = rest.join('=').trim()
  }
  const url = map.VITE_SUPABASE_URL
  const key = map.VITE_SUPABASE_PUBLISHABLE_KEY || map.VITE_SUPABASE_ANON_KEY
  if (!url || !key) throw new Error('missing supabase env')
  return { url, key }
}

async function passwordToken(tag: 'a' | 'b' | 'c') {
  const { url, key } = env()
  const api = await pwRequest.newContext({ baseURL: url })
  const res = await api.post('/auth/v1/token?grant_type=password', {
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    data: { email: acc[tag].email, password: acc[tag].password },
  })
  expect(res.ok(), `login ${tag} ${res.status()}`).toBeTruthy()
  const body = await res.json()
  return { token: body.access_token as string, api, key, url }
}

test.describe('F12 settings and RLS API', () => {
  test('F12-H1 settings language and logout', async ({ page }) => {
    const bag = { consoleErrors: [] as string[], serverErrors: [] as string[] }
    attachErrorGuards(page, bag)
    await login(page, 'a')
    await page.getByRole('link', { name: 'حسابي' }).click()
    await page.getByRole('link', { name: 'الإعدادات' }).click()
    await expect(page.getByText('متصل بقاعدة البيانات')).toBeVisible()
    await page.getByRole('button', { name: 'English' }).click()
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
    await page.getByRole('button', { name: 'العربية' }).click()
    await expect(page.getByRole('heading', { name: 'الإعدادات' })).toBeVisible()
    await page.waitForTimeout(500)
    await page.getByRole('button', { name: 'خروج' }).click()
    await expect(page.getByRole('heading', { name: 'دخول' })).toBeVisible()
    await expectNoGuardErrors(bag)
  })

  test('F11-N1 RLS: C cannot read A/B conversations, messages, deliveries, or story items', async () => {
    const c = await passwordToken('c')
    const headers = { apikey: c.key, Authorization: `Bearer ${c.token}`, Accept: 'application/json', Prefer: 'count=exact' }

    async function rows(path: string) {
      const res = await c.api.get(`/rest/v1/${path}`, { headers })
      const text = await res.text()
      expect(res.ok(), `${path} ${res.status()} ${text.slice(0, 200)}`).toBeTruthy()
      return JSON.parse(text) as unknown[]
    }

    const conversations = await rows('conversations?select=id,direct_key')
    const messages = await rows('messages?select=id,body,sender_id')
    const deliveries = await rows('snap_deliveries?select=id,recipient_id,snap_id')
    const snaps = await rows('snaps?select=id,author_id')
    const items = await rows('story_items?select=id,author_id')
    const memories = await rows('memories?select=id,owner_id')

    expect(conversations, 'C must not see A/B threads').toEqual([])
    expect(messages, 'C must not see A/B messages').toEqual([])
    expect(deliveries, 'C must not see A/B deliveries').toEqual([])
    expect(snaps, 'C must not see A/B snaps').toEqual([])
    expect(items, 'C must not see A/B story items').toEqual([])
    expect(memories.filter((m) => (m as { owner_id: string }).owner_id !== acc.c.id)).toEqual([])

    await c.api.dispose()
  })

  test('F11-N2 RLS: A sees own/shared rows, not C private keeps', async () => {
    const a = await passwordToken('a')
    const headers = { apikey: a.key, Authorization: `Bearer ${a.token}`, Accept: 'application/json' }

    const resP = await a.api.get('/rest/v1/profiles?select=id,username', { headers })
    expect(resP.ok()).toBeTruthy()
    const profiles = await resP.json() as { id: string; username: string }[]
    expect(profiles.some((p) => p.id === acc.b.id)).toBeTruthy()

    const resM = await a.api.get('/rest/v1/memories?select=id,owner_id', { headers })
    expect(resM.ok()).toBeTruthy()
    const keeps = await resM.json() as { owner_id: string }[]
    expect(keeps.every((k) => k.owner_id === acc.a.id)).toBeTruthy()

    await a.api.dispose()
  })
})

async function clearMyDay(page: import('@playwright/test').Page) {
  await page.goto('/me/day')
  for (let i = 0; i < 30; i++) {
    const btn = page.getByRole('button', { name: 'حذف' }).first()
    if (await btn.count() === 0) break
    await btn.click()
    await page.waitForTimeout(200)
  }
}

async function postToMyDay(page: import('@playwright/test').Page) {
  await useDemoStill(page)
  await page.getByRole('radio', { name: 'مفتوح' }).click()
  await page.getByRole('button', { name: 'شارك مع' }).click()
  await page.getByRole('button', { name: /يومي/ }).click()
  await page.getByLabel('إرسال').click()
  await expect(page).toHaveURL(/\/threads|\/days|\//, { timeout: 20_000 })
}

test('F12-H2 custom Day audience hides from friends not on the list', async ({ page, browser }) => {
  test.setTimeout(180_000)
  const bag = { consoleErrors: [] as string[], serverErrors: [] as string[] }
  attachErrorGuards(page, bag)
  await login(page, 'a')
  await clearMyDay(page)

  await page.goto('/settings')
  await page.getByRole('button', { name: 'الأصدقاء فقط' }).click()
  await postToMyDay(page)

  const ctx = await browser.newContext()
  const pageB = await ctx.newPage()
  const bagB = { consoleErrors: [] as string[], serverErrors: [] as string[] }
  attachErrorGuards(pageB, bagB)
  await login(pageB, 'b')
  await pageB.goto('/days')
  await expect(pageB.locator('a.thread').filter({ hasText: acc.a.display_name })).toBeVisible({ timeout: 20_000 })

  await clearMyDay(page)
  await page.goto('/settings')
  await page.getByRole('button', { name: 'مخصص' }).click()
  const box = page.getByRole('checkbox', { name: acc.b.display_name })
  await expect(box).toBeVisible()
  if (await box.isChecked()) await box.uncheck()
  await postToMyDay(page)

  await pageB.goto('/days')
  await expect(pageB.locator('a.thread').filter({ hasText: acc.a.display_name })).toHaveCount(0, { timeout: 15_000 })

  await clearMyDay(page)
  await page.goto('/settings')
  await page.getByRole('button', { name: 'الأصدقاء فقط' }).click()
  await postToMyDay(page)
  await pageB.goto('/days')
  await expect(pageB.locator('a.thread').filter({ hasText: acc.a.display_name })).toBeVisible({ timeout: 20_000 })

  await ctx.close()
  await expectNoGuardErrors(bag)
  await expectNoGuardErrors(bagB)
})

test('F12-H3 screenshot notifies the sender in-app', async ({ page, browser }) => {
  test.setTimeout(180_000)
  const bag = { consoleErrors: [] as string[], serverErrors: [] as string[] }
  attachErrorGuards(page, bag)
  await login(page, 'a')
  await useDemoStill(page)
  await page.getByRole('radio', { name: 'مفتوح' }).click()
  await page.getByRole('button', { name: 'شارك مع' }).click()
  await page.getByRole('button', { name: acc.b.display_name }).last().click()
  await page.getByLabel('إرسال').click()
  await expect(page).toHaveURL(/\/threads/, { timeout: 20_000 })

  const ctx = await browser.newContext()
  const pageB = await ctx.newPage()
  const bagB = { consoleErrors: [] as string[], serverErrors: [] as string[] }
  attachErrorGuards(pageB, bagB)
  await login(pageB, 'b')
  await pageB.getByRole('link', { name: 'المحادثات' }).click()
  await pageB.locator('a.thread').filter({ hasText: acc.a.display_name }).click()
  await pageB.getByRole('button', { name: 'ومضة صورة جديدة' }).last().click()
  await expect(pageB).toHaveURL(/\/watch\//)
  await pageB.getByRole('button', { name: /لقطة شاشة/ }).click()
  await expect(pageB.getByText(/التُقطت لقطة شاشة|لقطة شاشة/)).toBeVisible({ timeout: 8_000 })

  await page.goto('/me')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'حسابي' })).toBeVisible()
  await expect(page.getByText(/لقطة شاشة لومضتك/).first()).toBeVisible({ timeout: 20_000 })

  await ctx.close()
  await expectNoGuardErrors(bag)
  await expectNoGuardErrors(bagB)
})
