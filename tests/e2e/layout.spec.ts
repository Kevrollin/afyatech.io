import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { addMother, ask, expect, fixture, newPhone, openSimulator, panel, test } from './support.ts'

// Every page and the larger dialogs, on a computer, a tablet and a phone.

/** Nothing may stick out to the side, and there must be no serious barrier for people with disabilities. */
async function check(page: Page) {
  await expect(page.getByText('Loading…')).toHaveCount(0)
  await expect(page.getByText('Loading', { exact: true })).toHaveCount(0)
  const { width, content } = await page.evaluate(() => ({ width: document.documentElement.clientWidth, content: document.documentElement.scrollWidth }))
  expect(content, 'width of the content').toBeLessThanOrEqual(width)
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes.slice(0, 3).map(({ target }) => target.join(' ')).join(' | ')}`)).toEqual([])
}

async function checkDialog(page: Page, name: string) {
  const dialog = page.getByRole('dialog', { name })
  await expect(dialog).toBeVisible()
  await check(page)
  const box = (await dialog.boundingBox())!
  const screen = page.viewportSize()!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.y).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(screen.width)
  expect(box.y + box.height).toBeLessThanOrEqual(screen.height)
  // The keyboard stays inside, and Escape closes it.
  expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
}

test.describe('for an administrator', () => {
  test.use({ person: 'admin' })
  const pages: [path: string, heading: string][] = [
    ['/', 'Overview'], ['/mothers', 'Mothers'], ['/mothers/new', 'Register mother'], ['/pregnancies', 'Pregnancies'], ['/appointments', 'Appointments'],
    ['/messages', 'SMS Centre'], ['/reminders', 'Reminders'], ['/simulator', 'SMS simulator'], ['/content', 'Health content'], ['/content/new', 'New message'],
    ['/facilities', 'Facilities'], ['/reports', 'Reports'], ['/settings', 'Settings'], ['/settings/sms', 'Settings'], ['/settings/users', 'Settings'],
    ['/settings/activity', 'Settings'], ['/account', 'Your account'],
  ]
  for (const [path, heading] of pages) {
    test(`${path} fits the screen and is accessible`, async ({ page }) => {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading)
      await expect(page).toHaveTitle(`${heading} | AfyaTech`)
      await check(page)
    })
  }

  test('dialogs fit the screen and work with the keyboard', async ({ page }) => {
    test.slow()
    await page.goto(`/mothers/${fixture.motherA.id}`)
    await expect(page.getByRole('heading', { name: 'Test Mother A' })).toBeVisible()
    await check(page)
    // Without a mouse, the focus has to come back to where it was.
    const book = page.getByRole('button', { name: 'Book appointment' })
    await book.focus()
    await page.keyboard.press('Enter')
    await checkDialog(page, 'Book appointment')
    await expect(book).toBeFocused()
    await page.getByRole('button', { name: 'Edit details' }).click()
    await checkDialog(page, 'Edit details')
    await page.getByRole('button', { name: 'Send message' }).click()
    await checkDialog(page, 'Send message')
    await panel(page, 'SMS consent').getByRole('button', { name: 'Stop messages' }).click()
    await checkDialog(page, 'Stop messages?')
    await page.goto('/facilities')
    await page.getByRole('button', { name: 'Edit' }).first().click()
    await checkDialog(page, 'Edit facility')
    await page.goto('/settings/users')
    await page.getByRole('button', { name: 'Add account' }).click()
    await checkDialog(page, 'Add account')
    await openSimulator(page, { mother: await addMother({ name: 'Test Mother Layout', phone: newPhone() }) }, false)
    await ask(page, 'MENU')
    await page.goto('/messages')
    await page.getByRole('main').getByRole('button', { name: /MENU|Welcome|AfyaTech/ }).first().click()
    await checkDialog(page, 'Message')
  })
})

test.describe('for a visitor', () => {
  test.use({ person: null })
  for (const [path, heading] of [['/sign-in', 'Sign in'], ['/forgot-password', 'Reset your password'], ['/reset-password', 'This link no longer works']] as const) {
    test(`${path} fits the screen and is accessible`, async ({ page }) => {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading)
      await check(page)
    })
  }
})

test('the menu works on a small screen', async ({ page, viewport }) => {
  test.skip(viewport!.width >= 1024, 'The menu is always visible on this screen.')
  await page.goto('/')
  await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Open menu' }).click()
  const menu = page.getByRole('dialog', { name: 'Menu' })
  await expect(menu.getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page')
  await menu.getByRole('link', { name: 'Appointments' }).click()
  await expect(page.getByRole('heading', { name: 'Appointments', level: 1 })).toBeVisible()
  await expect(menu).toBeHidden()
  await page.getByRole('button', { name: 'Open menu' }).click()
  await page.keyboard.press('Escape')
  await expect(menu).toBeHidden()
})

test.describe('in another time zone', () => {
  test.use({ timezoneId: 'America/New_York' })
  test('times are still Kenyan', async ({ page }) => {
    await page.goto('/reports')
    // The last day of the period is today in Kenya, wherever the browser is.
    const today = new Date().toLocaleDateString('en-GB', { timeZone: 'Africa/Nairobi', day: 'numeric', month: 'short', year: 'numeric' })
    await expect(page.getByText(new RegExp(`to ${today}$`))).toBeVisible()
  })
})
