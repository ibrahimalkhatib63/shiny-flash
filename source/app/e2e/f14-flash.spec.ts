import { test, expect } from '@playwright/test'
import { login } from './helpers'

test.use({
  launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
  permissions: ['camera', 'microphone'],
})

test('F13-H11 flash on a front camera lights the screen at capture', async ({ page }) => {
    await login(page, 'a')
    await page.goto('/')
    await page.getByRole('button', { name: 'الفلاش' }).click()
    await expect(page.getByRole('button', { name: 'الفلاش' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('button', { name: 'التقط صورة' })).toBeVisible({ timeout: 15_000 })
    await page.waitForTimeout(1200)
    const flash = page.getByTestId('screen-flash')
    await Promise.all([
      expect(flash).toBeVisible({ timeout: 3000 }),
      page.getByRole('button', { name: 'التقط صورة' }).click(),
    ])
    await expect(page).toHaveURL(/\/preview/, { timeout: 10_000 })
  })
