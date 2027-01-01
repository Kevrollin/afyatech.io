import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { root } from '../../scripts/lib.ts'
import { addMother, ask, day, expect, fixture, must, newPhone, openSimulator, panel, service, test, toast } from './support.ts'

test.describe('as an administrator', () => {
  test.use({ person: 'admin' })

  test('a facility is corrected, and mothers receive the new details', async ({ page }) => {
    const mother = await addMother({ name: 'Neema Mfano', phone: newPhone(), facility: fixture.facilityB })
    const name = `Test Clinic B ${fixture.tag}`
    await page.goto('/facilities')
    await page.getByRole('row', { name }).getByRole('button', { name: 'Edit' }).click()
    const form = page.getByRole('dialog', { name: 'Edit facility' })
    await form.getByLabel('Phone').fill('123')
    await form.getByLabel('Opening hours, English').fill('Mon to Fri ✓')
    await form.getByRole('button', { name: 'Save' }).click()
    await expect(form.getByText('Enter a Kenyan phone number, for example 020 271 2345.')).toBeVisible()
    await expect(form.getByText('An SMS cannot carry these characters: ✓')).toBeVisible()
    await form.getByLabel('Phone').fill('0700 000 977')
    await form.getByLabel('Opening hours, English').fill('Mon to Sat, 7:00 AM to 6:00 PM')
    // The preview shows the reply exactly as a mother will get it.
    await expect(form.getByText('Mon to Sat, 7:00 AM to 6:00 PM').first()).toBeVisible()
    await form.getByRole('button', { name: 'Save' }).click()
    await expect(toast(page, `${name} is saved.`)).toBeVisible()

    await openSimulator(page, { mother }, false)
    const reply = await ask(page, '4')
    await expect(reply).toContainText('0700 000 977')
    await expect(reply).toContainText('Mon to Sat, 7:00 AM to 6:00 PM')

    // Who changed what is on record.
    await page.goto('/settings/activity')
    await expect(page.getByRole('main')).toContainText('Test admin')
    await expect(page.getByRole('main')).toContainText(name)
  })

  test('a text is written, reviewed by somebody else, published and taken offline', async ({ page, windowOf }) => {
    test.slow()
    const title = `Trial text ${fixture.tag}`
    await page.goto('/content/new')
    await page.getByRole('button', { name: 'Save draft' }).click()
    await expect(page.getByText('Enter a title.').first()).toBeVisible()
    const english = panel(page, 'English')
    await english.getByLabel('Title').fill(title)
    await english.getByLabel('Text').fill('Test text of {facility_name}. Not real advice.')
    await page.getByRole('button', { name: 'Save draft' }).click()
    await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Publish' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Submit for review' }).click()
    await expect(toast(page, 'Submitted for review.')).toBeVisible()

    const reviewer = await windowOf('reviewer')
    await reviewer.goto('/content')
    await reviewer.getByRole('button', { name: /Waiting for review/ }).click()
    await reviewer.getByRole('link', { name: title }).click()
    await reviewer.getByRole('button', { name: 'Request changes' }).click()
    const request = reviewer.getByRole('dialog', { name: 'Request changes' })
    await request.getByLabel('What has to change?').fill('Please mention the opening hours.')
    await request.getByRole('button', { name: 'Request changes' }).click()
    await expect(toast(reviewer, 'Changes requested.')).toBeVisible()

    await page.reload()
    await expect(page.getByText('Please mention the opening hours.')).toBeVisible()
    await panel(page, 'English').getByLabel('Text').fill('Test text of {facility_name}, open all day. Not real advice.')
    await panel(page, 'English').getByRole('button', { name: 'Save draft' }).click()
    await expect(toast(page, 'The draft is saved.')).toBeVisible()
    await page.getByRole('button', { name: 'Submit for review' }).click()
    await expect(toast(page, 'Submitted for review.')).toBeVisible()

    await reviewer.reload()
    await reviewer.getByRole('button', { name: 'Approve' }).click()
    await expect(toast(reviewer, 'Approved. It can now be published.')).toBeVisible()
    await reviewer.getByRole('button', { name: 'Publish' }).click()
    await expect(toast(reviewer, 'Published. Mothers can receive it now.')).toBeVisible()

    // A change would need a new review.
    await page.reload()
    await panel(page, 'English').getByLabel('Text').fill('Something else.')
    await expect(page.getByText('Saving withdraws the approval and takes the text offline.')).toBeVisible()
    await page.getByRole('button', { name: 'Undo changes' }).click()
    await page.getByRole('button', { name: 'Take offline' }).click()
    await page.getByRole('dialog', { name: 'Take this text offline?' }).getByRole('button', { name: 'Take offline' }).click()
    await expect(toast(page, 'The text is offline.')).toBeVisible()
    expect(must(await service.from('message_templates').select('review_status, is_published').eq('title', title))).toEqual([{ review_status: 'approved', is_published: false }])
  })

  test('the settings refuse impossible values', async ({ page }) => {
    await page.goto('/settings')
    await expect(page.getByRole('button', { name: 'Save settings' })).toBeDisabled()
    await page.getByLabel('Hours before the appointment').fill('0')
    await page.getByLabel('Send no later than').fill('06:00')
    await page.getByLabel('Send a second reminder').check()
    await page.getByRole('button', { name: 'Save settings' }).click()
    await expect(page.getByText('At least 1 hour.')).toBeVisible()
    await expect(page.getByText('Must be later than the first time.')).toBeVisible()
    await expect(page.getByText('Enter a number of hours.')).toBeVisible()
    // Nothing was saved.
    await page.reload()
    await expect(page.getByLabel('Send no later than')).not.toHaveValue('06:00')
  })

  test('the state of the SMS service is shown without any secret', async ({ page }) => {
    const answers: Promise<string>[] = []
    page.on('response', (response) => { if (response.url().includes('/functions/v1/') && response.request().method() === 'POST') answers.push(response.text()) })
    await page.goto('/settings/sms')
    await expect(page.getByText('Running every five minutes')).toBeVisible()
    await expect(page.getByText('/functions/v1/at-incoming?token=TOKEN')).toBeVisible()
    const seen = (await Promise.all(answers)).join() + await page.content()
    expect(answers.length).toBeGreaterThan(0)
    for (const [name, value] of secrets()) expect(seen.includes(value), `${name} is visible`).toBe(false)
  })
})

/** Everything in .env that must stay on the server. */
const secrets = () => ['SUPABASE_SECRET_KEY', 'SUPABASE_DB_PASSWORD', 'SUPABASE_ACCESS_TOKEN', 'AT_API_KEY', 'AT_WEBHOOK_TOKEN', 'CRON_SECRET', 'DEMO_PASSWORD']
  .flatMap((name) => process.env[name] ? [[name, process.env[name]] as const] : [])

test('the published files contain no secret', () => {
  const folder = join(root, 'dist')
  const files = readdirSync(folder, { recursive: true, withFileTypes: true }).filter((file) => file.isFile())
  expect(files.length).toBeGreaterThan(20)
  expect(secrets().length).toBeGreaterThanOrEqual(4)
  for (const file of files) {
    const text = readFileSync(join(file.parentPath, file.name), 'latin1')
    for (const [name, value] of secrets()) expect(text.includes(value), `${name} in ${file.name}`).toBe(false)
    // Any other secret key, or a signed token such as the old service-role key.
    expect(/sb_secret_[\w-]{16,}|eyJ[\w-]{10,}\.eyJ[\w-]{10,}\./.test(text), `a secret key in ${file.name}`).toBe(false)
  }
})

test('reports are counted, shown as a table and exported without personal details', async ({ page }) => {
  await openSimulator(page, { mother: await addMother({ name: 'Test Mother Report', phone: newPhone() }) }, false)
  await ask(page, 'MENU')

  await page.goto('/reports')
  const messages = panel(page, 'Messages by day')
  await messages.getByRole('button', { name: 'Show table' }).click()
  await expect(messages.getByRole('columnheader', { name: 'Received' })).toBeVisible()

  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download CSV' }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe(`afyatech-report-${day(-29)}-to-${day(0)}.csv`)
  const csv = readFileSync(await file.path(), 'utf8')
  expect(csv).toContain(`Test Clinic A ${fixture.tag}`)
  expect(csv).not.toMatch(/Mfano|Test Mother|\+?254\d{9}|07\d{8}/)

  await page.getByLabel('Period').selectOption('Own period')
  await page.getByLabel('First day').fill('2020-01-01')
  await expect(page.getByRole('button', { name: 'Download CSV' })).toBeDisabled()
})

test('a person changes their own name and password', async ({ windowOf, page }) => {
  await page.goto('/account')
  await page.getByLabel('Current password').fill('Wrong-password-1')
  await page.getByLabel('New password', { exact: true }).fill('short')
  await page.getByLabel('Repeat the new password').fill('shorter')
  await page.getByRole('button', { name: 'Change password' }).click()
  await expect(page.getByText('Use at least 10 characters.')).toBeVisible()
  await expect(page.getByText('The two passwords are different.')).toBeVisible()

  const reviewer = await windowOf('reviewer')
  await reviewer.goto('/account')
  await reviewer.getByLabel('Name').fill('Test Reviewer Mfano')
  await reviewer.getByRole('button', { name: 'Save name' }).click()
  await expect(toast(reviewer, 'Your name is saved.')).toBeVisible()
  await expect(reviewer.getByRole('link', { name: /Test Reviewer Mfano/ })).toBeVisible()
  const own = `New-${fixture.password}`
  await reviewer.getByLabel('Current password').fill(fixture.password)
  await reviewer.getByLabel('New password', { exact: true }).fill(own)
  await reviewer.getByLabel('Repeat the new password').fill(own)
  await reviewer.getByRole('button', { name: 'Change password' }).click()
  await expect(toast(reviewer, 'Your password is changed.')).toBeVisible()
})
