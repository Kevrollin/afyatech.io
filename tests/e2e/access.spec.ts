import { addMother, expect, fixture, must, newPhone, panel, service, signIn, test, toast } from './support.ts'

test.describe('a visitor', () => {
  test.use({ person: null })

  test('only sees the sign-in page', async ({ page }) => {
    const requests: string[] = []
    page.on('request', (request) => { if (request.url().includes('/rest/v1/')) requests.push(request.url()) })
    for (const path of ['/', '/mothers', `/mothers/${fixture.motherA.id}`, '/messages', '/settings/users', '/reports']) {
      await page.goto(path)
      await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
      await expect(page).toHaveURL('/sign-in')
    }
    expect(requests).toEqual([])
  })

  test.describe('with a wrong password', () => {
    test.use({ expectedProblems: [/status of 400/] })
    test('learns nothing about the account, and gets to the right page with the right one', async ({ page }) => {
      await page.goto('/appointments')
      await page.getByRole('button', { name: 'Sign in' }).click()
      await expect(page.getByText('Enter your email address.')).toBeVisible()
      const refused = 'The email address or password is not correct.'
      await signIn(page, `nobody-${fixture.tag}@afyatech.example`, 'Wrong-password-1')
      await expect(page.getByRole('alert')).toHaveText(refused)
      await signIn(page, fixture.users.workerA.email, 'Wrong-password-1')
      await expect(page.getByRole('alert')).toHaveText(refused)

      await signIn(page, fixture.users.workerA.email, fixture.password)
      await expect(page).toHaveURL('/appointments')
      await expect(page.getByRole('heading', { name: 'Appointments', level: 1 })).toBeVisible()

      await page.getByRole('link', { name: 'Mothers' }).click()
      await expect(page.getByRole('link', { name: 'Test Mother A' })).toBeVisible()
      await page.getByRole('button', { name: 'Sign out' }).click()
      await expect(page).toHaveURL('/sign-in')
      await page.goBack()
      await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
      await expect(page.getByText(fixture.users.workerA.email)).toHaveCount(0)
    })
  })
})

test('a health worker has no access to administration', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Reports' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Settings' })).toHaveCount(0)
  await page.goto('/settings/users')
  await expect(page.getByText('This page is not part of your role')).toBeVisible()
  await page.goto('/facilities')
  await expect(page.getByRole('button', { name: 'Test Clinic A' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Edit' })).toHaveCount(0)
})

test.describe('a content reviewer', () => {
  test.use({ person: 'reviewer' })
  test('sees content, but no mothers', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveURL('/content')
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link')).toHaveText(['Health content', 'Facilities'])
    await expect(page.getByRole('heading', { name: 'Health content', level: 1 })).toBeVisible()
    await expect(page.getByRole('table').getByRole('link').first()).toBeVisible()
    for (const path of ['/mothers', `/mothers/${fixture.motherA.id}`, '/messages', '/simulator', '/reports']) {
      await page.goto(path)
      await expect(page.getByText('This page is not part of your role')).toBeVisible()
    }
  })
})

test.describe('a health worker of another facility', () => {
  test.use({ person: 'workerB' })
  test('cannot find or open the record', async ({ page }) => {
    await page.goto('/mothers')
    await expect(page.getByRole('link', { name: 'Test Mother B' })).toBeVisible()
    await page.getByLabel('Search mothers').fill('Test Mother A')
    await expect(page.getByText('No records match')).toBeVisible()
    await page.goto(`/mothers/${fixture.motherA.id}`)
    await expect(page.getByText('This record was not found')).toBeVisible()
    await page.goto(`/simulator?mother=${fixture.motherA.id}`)
    await expect(page.getByText('This record was not found. It may belong to another facility.')).toBeVisible()
    // The number can be typed, but the conversation stays closed and the reply is refused.
    await page.goto(`/messages?q=${encodeURIComponent(fixture.motherA.phone)}`)
    await expect(page.getByText('No messages here')).toBeVisible()
  })
})

test.describe('a new colleague', () => {
  test.use({ person: 'admin' })
  test('gets an account, chooses a password, works, and loses access when suspended', async ({ page, windowOf }) => {
    const email = `${fixture.tag}-new@afyatech.example`
    await page.goto('/settings/users')
    await page.getByRole('button', { name: 'Add account' }).click()
    const form = page.getByRole('dialog', { name: 'Add account' })
    await form.getByLabel('Full name').fill('Neema Mfano')
    await form.getByLabel('Email').fill(email)
    await form.getByRole('button', { name: 'Create account' }).click()
    await expect(form.getByText('Choose a facility for the health worker.')).toBeVisible()
    await form.getByLabel('Facility').selectOption({ label: `Test Clinic A ${fixture.tag}` })
    await form.getByRole('button', { name: 'Create account' }).click()
    const shown = page.getByRole('dialog', { name: 'Temporary password' })
    const temporary = await shown.locator('dd').last().innerText()
    expect(temporary.length).toBeGreaterThanOrEqual(12)
    await shown.getByRole('button', { name: 'Done' }).click()

    const colleague = await windowOf(null)
    await colleague.goto('/sign-in')
    await signIn(colleague, email, temporary)
    await expect(colleague.getByRole('heading', { name: 'Choose your own password' })).toBeVisible()
    // The rest stays closed until then.
    await colleague.goto('/mothers')
    await expect(colleague.getByRole('heading', { name: 'Choose your own password' })).toBeVisible()
    await colleague.getByLabel('New password', { exact: true }).fill('short')
    await colleague.getByRole('button', { name: 'Save password' }).click()
    await expect(colleague.getByLabel('New password', { exact: true })).toHaveAttribute('aria-invalid', 'true')
    const own = `Own-${fixture.password}`
    await colleague.getByLabel('New password', { exact: true }).fill(own)
    await colleague.getByLabel('Repeat the new password').fill(own)
    await colleague.getByRole('button', { name: 'Save password' }).click()
    await expect(colleague.getByRole('link', { name: 'Test Mother A' })).toBeVisible()

    await page.getByRole('row', { name: /Neema Mfano/ }).getByRole('button', { name: 'Suspend' }).click()
    await page.getByRole('dialog', { name: 'Suspend Neema Mfano?' }).getByRole('button', { name: 'Suspend account' }).click()
    await expect(toast(page, 'The account is suspended.')).toBeVisible()
    await colleague.goto(`/mothers/${fixture.motherA.id}`)
    await expect(colleague.getByRole('heading', { name: /No access|Sign in/ })).toBeVisible()
    await expect(colleague.getByText('Test Mother A')).toHaveCount(0)
  })
})

test('consent decisions are recorded, and only the mother can undo her STOP', async ({ page }) => {
  const id = await addMother({ name: 'Zuhura Mfano', phone: newPhone(), consent: false })
  await page.goto(`/mothers/${id}`)
  const consent = panel(page, 'SMS consent')
  await expect(consent).toContainText('Not asked yet')
  await consent.getByRole('button', { name: 'Record her decision' }).click()
  const dialog = page.getByRole('dialog', { name: 'Record her decision' })
  await expect(dialog.getByRole('button', { name: 'Record', exact: true })).toBeDisabled()
  await dialog.getByRole('radio', { name: 'She agrees to receive messages' }).check()
  await dialog.getByLabel('Note').fill('Asked by phone')
  await dialog.getByRole('button', { name: 'Record', exact: true }).click()
  await expect(consent).toContainText('Receives messages')
  await expect(consent).toContainText('recorded by Test workerA')

  await consent.getByRole('button', { name: 'Stop messages' }).click()
  await page.getByRole('dialog', { name: 'Stop messages?' }).getByRole('button', { name: 'Stop messages' }).click()
  await expect(consent).toContainText('Only she can start messages again')
  await expect(consent.getByRole('button')).toHaveCount(0)
  expect(must(await service.from('consent_events').select('event_type').eq('mother_id', id).order('created_at'))).toEqual([{ event_type: 'opt_in' }, { event_type: 'opt_out' }])
})
