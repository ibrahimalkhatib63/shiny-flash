import { test, expect, request as pwRequest, type Page } from '@playwright/test'
import { readFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { attachErrorGuards, login, acc, expectNoGuardErrors, useDemoStill } from './helpers'

const here = dirname(fileURLToPath(import.meta.url))

function env(): { url: string; key: string } {
  const map: Record<string, string> = {}
  for (const line of readFileSync(join(here, '../.env'), 'utf8').split('\n')) {
    if (!line.trim() || line.startsWith('#') || !line.includes('=')) continue
    const [k, ...rest] = line.split('=')
    map[k] = rest.join('=').trim()
  }
  return { url: map.VITE_SUPABASE_URL, key: map.VITE_SUPABASE_PUBLISHABLE_KEY || map.VITE_SUPABASE_ANON_KEY }
}

type Throwaway = { tag: string; id: string; username: string; email: string; password: string }
function throwaway(tag: 'del' | 'rec'): Throwaway | undefined {
  const file = join(here, '.auth/throwaway.json')
  if (!existsSync(file)) return undefined
  return (JSON.parse(readFileSync(file, 'utf8')).accounts as Throwaway[]).find((u) => u.tag === tag)
}

async function grant(email: string, password: string) {
  const { url, key } = env()
  const api = await pwRequest.newContext({ baseURL: url })
  const res = await api.post('/auth/v1/token?grant_type=password', {
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    data: { email, password },
  })
  return { res, api, key }
}

const shell = (page: Page) => page.getByRole('navigation', { name: 'ومضة لامعة' })
const newBag = () => ({ consoleErrors: [] as string[], serverErrors: [] as string[] })

test.describe('F13 ship features', () => {
  test('F13-H1 login with a username (no email exposed)', async ({ page }) => {
    const bag = newBag(); attachErrorGuards(page, bag)
    await page.goto('/login')
    await page.getByLabel(/البريد الإلكتروني أو اسم المستخدم/).fill(acc.a.username)
    await page.getByLabel(/كلمة المرور/).fill(acc.a.password)
    const calls: string[] = []
    page.on('request', (r) => { if (r.url().includes('/rest/v1/profiles') && r.url().includes('email')) calls.push(r.url()) })
    await page.getByRole('button', { name: /دخول/ }).click()
    await expect(shell(page)).toBeVisible({ timeout: 20_000 })
    expect(calls).toEqual([])
    await expectNoGuardErrors(bag)
  })

  test('F13-N1 username login with a wrong password stays on login', async ({ page }) => {
    await page.goto('/login')
    await page.getByLabel(/البريد الإلكتروني أو اسم المستخدم/).fill(acc.a.username)
    await page.getByLabel(/كلمة المرور/).fill('definitely-wrong-123')
    await page.getByRole('button', { name: /دخول/ }).click()
    await expect(page.getByText('بيانات الدخول غير صحيحة.')).toBeVisible()
    await expect(page).toHaveURL(/\/login/)
  })

  test('F13-H2 legal pages are marked placeholders and work signed out', async ({ page }) => {
    for (const [path, name] of [['privacy', 'سياسة الخصوصية'], ['guidelines', 'إرشادات المجتمع'], ['terms', 'شروط الاستخدام']] as const) {
      await page.goto(`/legal/${path}`)
      await expect(page.getByTestId('legal-badge')).toContainText('نص مؤقت')
      await expect(page.getByRole('heading', { name })).toBeVisible()
    }
  })

  test('F13-H3 theme toggle persists, and export downloads my data', async ({ page }) => {
    const bag = newBag(); attachErrorGuards(page, bag)
    await login(page, 'a')
    await page.goto('/settings')
    await page.getByRole('button', { name: 'فاتح' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    await page.getByRole('button', { name: 'داكن' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /نزّل بياناتي/ }).click(),
    ])
    const path = await download.path()
    const data = JSON.parse(readFileSync(path!, 'utf8'))
    expect(JSON.stringify(Object.keys(data))).toContain('profile')
    expect(JSON.stringify(data)).toContain(acc.a.username)
    expect(JSON.stringify(data)).not.toContain(acc.a.password)
    await expectNoGuardErrors(bag)
  })

  test('F13-H4 filter and caption are baked into the sent image', async ({ page }) => {
    test.setTimeout(120_000)
    await login(page, 'a')
    await useDemoStill(page)
    await page.getByRole('button', { name: 'أحادي' }).click()
    await expect(page.getByRole('button', { name: 'أحادي' })).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('button', { name: 'تعليق', exact: true }).click()
    await page.getByPlaceholder('اكتب تعليقًا').fill('تعليق اختبار')
    await page.getByRole('button', { name: 'شارك مع' }).click()
    await expect(page.getByRole('heading', { name: 'شارك مع' })).toBeVisible()
    await page.getByRole('button', { name: acc.b.display_name }).last().click()
    const posted = page.waitForRequest((r) => r.method() === 'POST' && /\/rest\/v1\/snaps/.test(r.url()), { timeout: 20_000 })
    await page.getByLabel('إرسال').click()
    const body = JSON.parse((await posted).postData() ?? '{}')
    const row = Array.isArray(body) ? body[0] : body
    expect(String(row.media_path)).toMatch(/^data:image\/jpeg/)
  })

  test('F13-H4b doodle strokes are baked into the sent image', async ({ page }) => {
    test.setTimeout(120_000)
    await login(page, 'a')
    await useDemoStill(page)
    await page.getByRole('button', { name: 'رسم', exact: true }).click()
    const box = (await page.locator('.stage').boundingBox())!
    await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.4)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.5, { steps: 8 })
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.7, { steps: 8 })
    await page.mouse.up()
    await page.getByRole('button', { name: 'شارك مع' }).click()
    await expect(page.getByRole('heading', { name: 'شارك مع' })).toBeVisible()
    await page.getByRole('button', { name: acc.b.display_name }).last().click()
    const posted = page.waitForRequest((r) => r.method() === 'POST' && /\/rest\/v1\/snaps/.test(r.url()), { timeout: 20_000 })
    await page.getByLabel('إرسال').click()
    const body = JSON.parse((await posted).postData() ?? '{}')
    const row = Array.isArray(body) ? body[0] : body
    expect(String(row.media_path)).toMatch(/^data:image\/jpeg/)
  })

  test('F13-H5 lists appear on Share and can be created', async ({ page }) => {
    const bag = newBag(); attachErrorGuards(page, bag)
    await login(page, 'a')
    await page.goto('/lists')
    const name = `قائمة ${Date.now() % 100000}`
    await page.getByRole('button', { name: 'قائمة جديدة' }).click()
    await page.getByLabel('اسم القائمة').fill(name)
    await page.getByLabel(acc.b.display_name).check()
    await page.getByRole('button', { name: 'احفظ القائمة' }).click()
    await expect(page.getByText(name)).toBeVisible()
    await page.goto('/share?demo=1')
    await expect(page.getByText(name)).toBeVisible()
    await page.locator(`[data-list="${name}"]`).click()
    await expect(page.getByRole('button', { name: acc.b.display_name }).last()).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByLabel('إرسال')).toBeEnabled()
    await page.goto('/lists')
    await page.getByText(name).click()
    await page.getByRole('button', { name: /احذف/ }).click()
    await expect(page.getByText(name)).toHaveCount(0)
    await expectNoGuardErrors(bag)
  })

  test('F13-H6 typing indicator, chat search and chat retention', async ({ browser }) => {
    test.setTimeout(150_000)
    const ctxA = await browser.newContext(); const ctxB = await browser.newContext()
    const a = await ctxA.newPage(); const b = await ctxB.newPage()
    const bagA = newBag(); const bagB = newBag()
    attachErrorGuards(a, bagA); attachErrorGuards(b, bagB)
    await Promise.all([login(a, 'a'), login(b, 'b')])
    for (const [p, other] of [[a, acc.b], [b, acc.a]] as const) {
      await p.goto('/threads')
      await expect(shell(p)).toBeVisible({ timeout: 20_000 })
      await p.locator('a.thread').filter({ hasText: other.display_name }).first().click()
      await expect(p.getByLabel('رسالة')).toBeVisible()
    }
    await expect(a.getByTestId('in-chat').or(a.getByTestId('typing'))).toBeVisible({ timeout: 20_000 })
    await b.getByLabel('رسالة').pressSequentially('اختبار الكتابة', { delay: 60 })
    await expect(a.getByTestId('typing')).toBeVisible({ timeout: 15_000 })

    const note = `بحث${Date.now()}`
    await b.getByLabel('رسالة').fill(note)
    await b.getByRole('button', { name: 'إرسال' }).click()
    await expect(a.getByText(note)).toBeVisible({ timeout: 15_000 })

    // Chat search finds the message text.
    await a.goto('/search')
    await a.getByLabel(/محفوظات|بحث/).first().fill(note)
    await expect(a.locator('p.label', { hasText: 'محادثات' })).toBeVisible({ timeout: 15_000 })

    // Retention setting persists across reload.
    await a.goto('/threads')
    await a.locator('a.thread').filter({ hasText: acc.b.display_name }).first().click()
    await a.getByRole('button', { name: 'إعدادات المحادثة' }).click()
    await a.locator('#retention').selectOption('7d_after_view')
    await expect(a.locator('#retention')).toHaveValue('7d_after_view')
    await a.waitForTimeout(800)
    await a.reload()
    await a.getByRole('button', { name: 'إعدادات المحادثة' }).click()
    await expect(a.locator('#retention')).toHaveValue('7d_after_view')
    await a.getByLabel('احتفظ بالومضات المفتوحة 24 ساعة').check()
    await a.waitForTimeout(500)
    // restore defaults so other tests keep their assumptions
    await a.getByLabel('احتفظ بالومضات المفتوحة 24 ساعة').uncheck()
    await a.locator('#retention').selectOption('after_viewing')
    await a.waitForTimeout(800)
    await expectNoGuardErrors(bagA); await expectNoGuardErrors(bagB)
    await ctxA.close(); await ctxB.close()
  })

  test('F13-H7 add a person by username code and change avatar', async ({ page }) => {
    const bag = newBag(); attachErrorGuards(page, bag)
    await login(page, 'c')
    await page.goto('/people')
    await page.getByLabel('أو اكتب اسم المستخدم').fill(`sf:add:${acc.a.username}`)
    await page.getByRole('button', { name: 'أضف بالاسم' }).click()
    await expect(page.getByText(/أُرسل الطلب|أنتم أصدقاء|طلب/).first()).toBeVisible({ timeout: 15_000 })
    // clean the pending request through C's own session (repeatable suite)
    const { res, api, key } = await grant(acc.c.email, acc.c.password)
    const tok = (await res.json()).access_token as string
    await api.delete(`/rest/v1/friendships?requester_id=eq.${acc.c.id}&status=eq.pending`, { headers: { apikey: key, Authorization: `Bearer ${tok}` } })

    // avatar upload on C's own profile, then removal
    await page.goto('/me')
    await expect(page.locator('img.qr')).toBeVisible()
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
    await page.getByLabel('غيّر الصورة').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: png })
    await expect(page.locator('img.avatar-img').first()).toBeVisible({ timeout: 15_000 })
    await page.getByRole('button', { name: /أزل الصورة|احذف الصورة/ }).click()
    await expect(page.locator('img.avatar-img')).toHaveCount(0)
    await expectNoGuardErrors(bag)
  })

  test('F13-H8 save a My Day item to Keeps', async ({ page }) => {
    test.setTimeout(120_000)
    await login(page, 'a')
    await useDemoStill(page)
    await page.getByRole('button', { name: 'شارك مع' }).click()
    await page.getByRole('button', { name: /يومي/ }).click()
    await page.getByLabel('إرسال').click()
    await expect(page).toHaveURL(/\/threads/, { timeout: 20_000 })
    await page.goto('/me')
    await expect(shell(page)).toBeVisible({ timeout: 20_000 })
    await page.getByRole('link', { name: /يومي/ }).click()
    await page.getByRole('button', { name: 'حفظ في محفوظاتي' }).first().click()
    await expect(page.getByText('حُفظت')).toBeVisible({ timeout: 10_000 })
  })

  test('F13-H9 password recovery link lets a user set a new password', async ({ page }) => {
    const u = throwaway('rec')
    test.skip(!u, 'no throwaway recovery user')
    const first = await grant(u!.email, u!.password)
    test.skip(!first.res.ok(), 'throwaway recovery user already consumed')
    const tokens = await first.res.json()
    // The same shape Supabase appends to the redirect after an emailed recovery link is verified.
    await page.goto(`/#access_token=${tokens.access_token}&refresh_token=${tokens.refresh_token}&expires_in=3600&token_type=bearer&type=recovery`)
    await expect(page.getByRole('heading', { name: 'كلمة المرور الجديدة' })).toBeVisible({ timeout: 20_000 })
    const next = `Nw!${Date.now()}x`
    await page.getByLabel(/كلمة المرور الجديدة/).first().fill(next)
    await page.getByRole('button', { name: 'حفظ كلمة المرور' }).click()
    await expect(page.getByText('تم تحديث كلمة المرور')).toBeVisible({ timeout: 15_000 })
    await page.getByRole('button', { name: 'تابع' }).click()
    await expect(shell(page)).toBeVisible({ timeout: 15_000 })
    const again = await grant(u!.email, next)
    expect(again.res.ok()).toBeTruthy()
    const old = await grant(u!.email, u!.password)
    expect(old.res.ok()).toBeFalsy()
  })

  test('F13-H10 delete my account removes the account and its data', async ({ page }) => {
    const u = throwaway('del')
    test.skip(!u, 'no throwaway delete user')
    const first = await grant(u!.email, u!.password)
    test.skip(!first.res.ok(), 'throwaway delete user already consumed')
    await page.goto('/login')
    await page.getByLabel(/البريد الإلكتروني أو اسم المستخدم/).fill(u!.username)
    await page.getByLabel(/كلمة المرور/).fill(u!.password)
    await page.getByRole('button', { name: /دخول/ }).click()
    await expect(shell(page)).toBeVisible({ timeout: 20_000 })
    await page.goto('/settings')
    await page.getByRole('button', { name: 'احذف حسابي' }).click()
    const confirm = page.getByRole('button', { name: 'احذف نهائيًا' })
    await expect(confirm).toBeDisabled()
    await page.getByLabel('اكتب اسم المستخدم للتأكيد').fill(u!.username)
    await confirm.click()
    await expect(page).toHaveURL(/\/login/, { timeout: 20_000 })
    const after = await grant(u!.email, u!.password)
    expect(after.res.ok()).toBeFalsy()
  })
})

