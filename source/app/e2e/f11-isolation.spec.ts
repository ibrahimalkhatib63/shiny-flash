import { test, expect } from '@playwright/test'
import { attachErrorGuards, login, acc, expectNoGuardErrors } from './helpers'

test.describe('F11 multi-account isolation', () => {
  test('F11-H1 stranger C does not see A/B threads or days', async ({ page }) => {
    const bag = { consoleErrors: [] as string[], serverErrors: [] as string[] }
    attachErrorGuards(page, bag)
    await login(page, 'c')
    await page.getByRole('link', { name: 'المحادثات' }).click()
    await expect(page.getByText(acc.a.display_name)).toHaveCount(0)
    await expect(page.getByText(acc.b.display_name)).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'المحادثات' })).toBeVisible()
    await expect(page.getByText('لا محادثات بعد')).toBeVisible()

    await page.getByRole('link', { name: 'الأيام' }).click()
    await expect(page.getByText(acc.a.display_name)).toHaveCount(0)
    await expect(page.getByText(acc.b.display_name)).toHaveCount(0)
    await expectNoGuardErrors(bag)
  })

  test('F11-H2 C can find usernames but is not a friend', async ({ page }) => {
    await login(page, 'c')
    await page.goto('/people')
    await expect(page.getByRole('heading', { name: 'أضف أشخاصًا' })).toBeVisible()
    await page.getByPlaceholder('بحث').fill(acc.a.username)
    await expect(page.getByText(acc.a.display_name)).toBeVisible()
    await expect(page.getByRole('button', { name: 'إضافة' })).toBeVisible()
  })
})
