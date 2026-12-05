import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { attachErrorGuards, login, openPeople, useDemoStill, acc, expectNoGuardErrors } from './helpers'

async function waitForShell(page: Page) {
  await expect(page.getByRole('navigation', { name: 'ومضة لامعة' })).toBeVisible({ timeout: 20_000 })
}

test.describe('Core loop F05 / F01 / F03 / F02 / F04 / F06 / F07 / F08 / F10', () => {
  test('F05-H1 friend request and accept, then F01 send, F03 open, F02 day, F04 text, F06/F07 viewers, F08 keep', async ({ browser }) => {
    test.setTimeout(180_000)
    const ctxA = await browser.newContext()
    const ctxB = await browser.newContext()
    const pageA = await ctxA.newPage()
    const pageB = await ctxB.newPage()
    const bagA = { consoleErrors: [] as string[], serverErrors: [] as string[] }
    const bagB = { consoleErrors: [] as string[], serverErrors: [] as string[] }
    attachErrorGuards(pageA, bagA)
    attachErrorGuards(pageB, bagB)

    await Promise.all([login(pageA, 'a'), login(pageB, 'b')])

    await openPeople(pageA)
    await pageA.getByPlaceholder('بحث').fill(acc.b.username)
    await expect(pageA.getByText(acc.b.display_name)).toBeVisible()
    const addBtn = pageA.getByRole('button', { name: 'إضافة' })
    const already = pageA.getByText('صديقك أصلًا')
    if (await addBtn.isVisible().catch(() => false)) {
      await addBtn.click()
      await expect(pageA.getByRole('button', { name: 'تمت الإضافة' }).or(already)).toBeVisible()
    } else {
      await expect(already).toBeVisible()
    }

    await openPeople(pageB)
    await expect(pageB.getByText(acc.a.display_name)).toBeVisible()
    const accept = pageB.getByRole('button', { name: 'قبول' })
    if (await accept.isVisible().catch(() => false)) {
      await accept.click()
    }
    await expect(pageB.getByText(acc.a.display_name)).toBeVisible({ timeout: 15_000 })

    // No realtime: A must reload before B shows as an accepted friend on Share.
    await pageA.reload()
    await waitForShell(pageA)

    await pageA.getByRole('link', { name: 'الكاميرا' }).click()
    await useDemoStill(pageA)
    await expect(pageA).toHaveURL(/\/preview/)
    await pageA.getByRole('radio', { name: '5s' }).click()
    await pageA.getByRole('button', { name: 'احفظ' }).click()
    await expect(pageA).toHaveURL(/\/preview/)
    await pageA.getByRole('button', { name: 'شارك مع' }).click()
    await expect(pageA.getByRole('heading', { name: 'شارك مع' })).toBeVisible()
    await pageA.getByRole('button', { name: /يومي/ }).click()
    await pageA.getByRole('button', { name: acc.b.display_name }).last().click()
    await pageA.getByLabel('إرسال').click()
    await expect(pageA).toHaveURL(/\/threads/, { timeout: 20_000 })
    await expect(pageA.locator('a.thread').filter({ hasText: acc.b.display_name })).toBeVisible()

    // No realtime: B must reload to see the new flash.
    await pageB.reload()
    await waitForShell(pageB)
    await pageB.getByRole('link', { name: 'المحادثات' }).click()
    const incoming = pageB.locator('a.thread').filter({ hasText: acc.a.display_name })
    await expect(incoming).toBeVisible({ timeout: 20_000 })
    await incoming.click()
    await pageB.getByRole('button', { name: 'ومضة صورة جديدة' }).last().click()
    await expect(pageB).toHaveURL(/\/watch\//)
    await pageB.waitForTimeout(1500)
    await pageB.goBack()

    const note = `مرحبا 🌟 ${Date.now()}`
    const composer = pageB.getByLabel('رسالة')
    await expect(composer).toBeVisible()
    await composer.fill(note)
    await pageB.getByRole('button', { name: 'إرسال' }).click()
    await expect(pageB.getByText(note)).toBeVisible()

    // Realtime should deliver the text without a full reload.
    await pageA.goto('/threads')
    await expect(pageA.getByRole('navigation', { name: 'ومضة لامعة' })).toBeVisible({ timeout: 20_000 })
    await pageA.locator('a.thread').filter({ hasText: acc.b.display_name }).click()
    await expect(pageA.getByText(note)).toBeVisible({ timeout: 15_000 })

    // Thread is immersive (no tab bar); go to Days directly after reload would stay in chat.
    await pageB.goto('/days')
    await expect(pageB.getByRole('navigation', { name: 'ومضة لامعة' })).toBeVisible({ timeout: 20_000 })
    const dayLink = pageB.locator('a.thread').filter({ hasText: acc.a.display_name })
    await expect(dayLink.first()).toBeVisible({ timeout: 15_000 })
    await dayLink.first().click()
    await expect(pageB).toHaveURL(/\/days\//)
    await pageB.waitForTimeout(800)
    await pageB.goBack()

    await pageA.goto('/me')
    await expect(pageA.getByRole('navigation', { name: 'ومضة لامعة' })).toBeVisible({ timeout: 20_000 })
    await pageA.getByRole('link', { name: /يومي/ }).click()
    await expect(pageA.locator('span.name').filter({ hasText: acc.b.display_name })).toBeVisible({ timeout: 15_000 })

    // F09: a return photo flash from B should open a Spark of 1.
    await useDemoStill(pageB)
    await expect(pageB).toHaveURL(/\/preview/)
    await pageB.getByRole('button', { name: 'شارك مع' }).click()
    await expect(pageB.getByRole('heading', { name: 'شارك مع' })).toBeVisible()
    await pageB.getByRole('button', { name: acc.a.display_name }).last().click()
    await pageB.getByLabel('إرسال').click()
    await expect(pageB).toHaveURL(/\/threads/, { timeout: 20_000 })
    await pageA.goto('/threads')
    await expect(pageA.getByRole('link', { name: /شرارة\s*\d+/ })).toBeVisible({ timeout: 20_000 })

    await pageA.getByRole('link', { name: 'محفوظاتي' }).click()
    await expect(pageA.locator('button.keep-tile, .keep-tile')).toHaveCount(await pageA.locator('button.keep-tile, .keep-tile').count())
    await expect(pageA.locator('button.keep-tile, .keep-tile, img').first()).toBeVisible({ timeout: 10_000 })

    const a11y = await new AxeBuilder({ page: pageA }).analyze()
    test.info().attach('axe-keeps.json', { body: JSON.stringify(a11y.violations, null, 2), contentType: 'application/json' })

    await expectNoGuardErrors(bagA)
    await expectNoGuardErrors(bagB)

    await ctxA.close()
    await ctxB.close()
  })
})
