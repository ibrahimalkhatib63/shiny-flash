import { expect, type Page, type ConsoleMessage } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export type Tag = 'a' | 'b' | 'c'

type Account = {
  tag: Tag
  email: string
  password: string
  username: string
  display_name: string
  birthday: string
  id: string
}

const root = dirname(fileURLToPath(import.meta.url))
const usersFile = join(root, '.auth/users.json')
const accounts = (JSON.parse(readFileSync(usersFile, 'utf8')).accounts as Account[])
export const acc = Object.fromEntries(accounts.map((u) => [u.tag, u])) as Record<Tag, Account>

const ignoredConsole = [
  /Download the React DevTools/i,
  /unrecognized feature: 'speaker-selection'/i,
  /Failed to load resource: the server responded with a status of 400/i,
]

export function attachErrorGuards(page: Page, bag: { consoleErrors: string[]; serverErrors: string[] }) {
  page.on('console', (msg: ConsoleMessage) => {
    if (msg.type() !== 'error') return
    const text = msg.text()
    if (ignoredConsole.some((re) => re.test(text))) return
    bag.consoleErrors.push(text)
  })
  page.on('response', (res) => {
    if (res.status() >= 500) bag.serverErrors.push(`${res.status()} ${res.url()}`)
  })
}

export async function login(page: Page, tag: Tag) {
  const user = acc[tag]
  await page.goto('/login')
  await expect(page.getByRole('heading', { name: /دخول|Log in/i })).toBeVisible()
  await page.getByLabel(/البريد الإلكتروني|Email/i).fill(user.email)
  await page.getByLabel(/كلمة المرور|Password/i).fill(user.password)
  await page.getByRole('button', { name: /دخول|Log in/i }).click()
  await expect(page.getByRole('navigation', { name: /ومضة لامعة|Shiny Flash/ })).toBeVisible({ timeout: 20_000 })
  if (await page.getByRole('navigation', { name: 'Shiny Flash' }).count()) {
    await page.getByRole('link', { name: 'Me', exact: true }).click()
    await page.getByRole('link', { name: 'Settings' }).click()
    await page.getByRole('button', { name: 'العربية' }).click()
    await expect(page.getByRole('heading', { name: 'الإعدادات' })).toBeVisible()
    await page.getByRole('link', { name: 'الكاميرا' }).click()
    await expect(page.getByRole('navigation', { name: 'ومضة لامعة' })).toBeVisible()
  }
}

export async function openPeople(page: Page) {
  await page.goto('/people')
  await expect(page.getByRole('heading', { name: 'أضف أشخاصًا' })).toBeVisible()
}

export async function useDemoStill(page: Page) {
  await page.goto('/')
  const still = page.getByRole('button', { name: 'استخدم صورة تجريبية' })
  await expect(still).toBeVisible({ timeout: 10_000 })
  await still.click()
  await expect(page.getByRole('radiogroup', { name: 'مدة المشاهدة' })).toBeVisible({ timeout: 10_000 })
}

export async function expectNoGuardErrors(bag: { consoleErrors: string[]; serverErrors: string[] }) {
  expect(bag.serverErrors, bag.serverErrors.join('\n')).toEqual([])
  expect(bag.consoleErrors, bag.consoleErrors.join('\n')).toEqual([])
}
