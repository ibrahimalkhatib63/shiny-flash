import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { attachErrorGuards, login, acc, expectNoGuardErrors } from './helpers'

test.describe('F00 auth and onboarding', () => {
  test('F00-H1 live login lands on the camera', async ({ page }) => {
    const bag = { consoleErrors: [] as string[], serverErrors: [] as string[] }
    attachErrorGuards(page, bag)
    await login(page, 'a')
    await expect(page.getByRole('navigation', { name: 'ومضة لامعة' })).toBeVisible()
    await expect(page.getByText('متصل بقاعدة البيانات')).toHaveCount(0) // that's on login/settings, not camera
    await expectNoGuardErrors(bag)
  })

  test('F00-N1 wrong password stays on login', async ({ page }) => {
    const bag = { consoleErrors: [] as string[], serverErrors: [] as string[] }
    attachErrorGuards(page, bag)
    await page.goto('/login')
    await page.getByLabel('البريد الإلكتروني').fill(acc.a.email)
    await page.getByLabel('كلمة المرور').fill('definitely-wrong-password')
    await page.getByRole('button', { name: 'دخول' }).click()
    await expect(page.getByText('بيانات الدخول غير صحيحة.')).toBeVisible()
    await expect(page).toHaveURL(/\/login/)
    await expectNoGuardErrors(bag)
  })

  test('F00-N2 signup age gate under 13', async ({ page }) => {
    const bag = { consoleErrors: [] as string[], serverErrors: [] as string[] }
    attachErrorGuards(page, bag)
    await page.goto('/signup')
    await page.getByLabel('البريد الإلكتروني').fill('child@mailinator.com')
    await page.getByLabel('اسم المستخدم').fill('childuser')
    await page.getByLabel('الاسم الظاهر').fill('طفل')
    await page.getByLabel('كلمة المرور').fill('Sf!notused1234')
    await page.getByLabel('تاريخ الميلاد').fill('2020-01-01')
    await page.getByRole('button', { name: 'إنشاء حساب' }).click()
    await expect(page.locator('#birthday-err')).toHaveText('لازم يكون عمرك 13 سنة أو أكثر.')
    await expect(page).toHaveURL(/\/signup/)
    await expectNoGuardErrors(bag)
  })

  test('F00-N3 empty signup shows required', async ({ page }) => {
    await page.goto('/signup')
    await page.getByRole('button', { name: 'إنشاء حساب' }).click()
    await expect(page.getByText('هذا الحقل مطلوب.')).toBeVisible()
  })

  test('F00-E1 signup without email confirmation does not enter the app', async ({ page }) => {
    // Email confirmation is on for this project. A fresh signup must not create a session.
    await page.goto('/signup')
    await page.getByLabel('البريد الإلكتروني').fill(`sf.ui.${Date.now()}@mailinator.com`)
    await page.getByLabel('اسم المستخدم').fill('sfui' + String(Date.now()).slice(-6))
    await page.getByLabel('الاسم الظاهر').fill('تجربة واجهة')
    await page.getByLabel('كلمة المرور').fill('Sf!UiSignup1234')
    await page.getByLabel('تاريخ الميلاد').fill('1998-02-02')
    await page.getByRole('button', { name: 'إنشاء حساب' }).click()
    const confirm = page.getByText('أرسلنا رابط التأكيد إلى بريدك. بعد التأكيد سجّل الدخول.')
    const rateOrError = page.getByText(/هذا الحقل مطلوب|اسم المستخدم مستخدم|صار خطأ|محاولات كثيرة/)
    await expect(confirm.or(rateOrError)).toBeVisible({ timeout: 20_000 })
    await expect(page).toHaveURL(/\/signup/)
  })

  test('F00-E2 login axe scan', async ({ page }) => {
    await page.goto('/login')
    const a11y = await new AxeBuilder({ page }).analyze()
    const serious = a11y.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')
    test.info().attach('axe-login.json', { body: JSON.stringify(a11y.violations, null, 2), contentType: 'application/json' })
    expect(serious, JSON.stringify(serious, null, 2)).toEqual([])
  })
})
