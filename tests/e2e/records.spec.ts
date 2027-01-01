import { addAppointment, addMother, ask, day, expect, fixture, must, newPhone, panel, service, test, toast } from './support.ts'

const pendingReminders = async (appointmentId: string) =>
  must(await service.from('scheduled_messages').select('scheduled_for').eq('appointment_id', appointmentId).eq('status', 'pending')).map(({ scheduled_for }) => new Date(scheduled_for).toISOString())

test('an appointment is moved, cancelled and reopened, and its reminder follows', async ({ page }) => {
  const mother = await addMother({ name: 'Rehema Mfano', phone: newPhone() })
  const appointment = await addAppointment(mother, 5)
  await page.goto(`/mothers/${mother}`)
  const list = panel(page, 'Appointments')
  await expect(list).toContainText(/Reminder: Planned for .+, 9:00 AM/)

  await list.getByRole('button', { name: 'Change' }).click()
  const form = page.getByRole('dialog', { name: 'Change appointment' })
  await expect(form.getByLabel('Date')).toHaveValue(day(5))
  await form.getByLabel('Date').fill(day(8))
  await form.getByLabel('Time').fill('14:00')
  await form.getByLabel('Notes for staff').fill('Moved at her request')
  await form.getByRole('button', { name: 'Save changes' }).click()
  await expect(toast(page, 'Saved: Rehema Mfano')).toBeVisible()
  await expect(list).toContainText('2:00 PM')
  await expect(list).toContainText('Moved at her request')
  expect(await pendingReminders(appointment)).toEqual([new Date(`${day(7)}T14:00:00+03:00`).toISOString()])

  await list.getByRole('button', { name: 'Cancel' }).click()
  const confirm = page.getByRole('dialog', { name: 'Cancel this appointment?' })
  await confirm.getByLabel('Reason').fill('She is travelling')
  await confirm.getByRole('button', { name: 'Cancel appointment' }).click()
  await expect(list).toContainText('Reason: She is travelling')
  expect(await pendingReminders(appointment)).toEqual([])

  await list.getByRole('button', { name: 'Reopen' }).click()
  await expect(toast(page, 'The appointment is open again.')).toBeVisible()
  await expect(list).toContainText('Scheduled')
  expect(await pendingReminders(appointment)).toHaveLength(1)
})

test('a past appointment waits for its outcome', async ({ page }) => {
  const mother = await addMother({ name: 'Subira Mfano', phone: newPhone() })
  await addAppointment(mother, -2)
  await page.goto('/appointments')
  await page.getByRole('button', { name: 'Needs an outcome' }).click()
  const row = page.getByRole('row', { name: /Subira Mfano/ })
  await row.getByRole('button', { name: 'Missed' }).click()
  await expect(toast(page, 'Marked as missed.')).toBeVisible()
  await expect(row).toHaveCount(0)
  await page.getByRole('button', { name: 'Past' }).click()
  await expect(row).toContainText('Missed')
})

test.describe('a number that is already taken', () => {
  // The database answers with "conflict".
  test.use({ expectedProblems: [/status of 409/] })
  test('is refused with a clear message, and the other details can be corrected', async ({ page }) => {
    const phone = newPhone()
    const mother = await addMother({ name: 'Tatu Mfano', phone })
    await page.goto(`/mothers/${mother}`)
    await page.getByRole('button', { name: 'Edit details' }).click()
    const form = page.getByRole('dialog', { name: 'Edit details' })
    await form.getByLabel('Full name').fill('Tatu Mfano Otieno')
    await form.getByRole('radio', { name: 'Kiswahili' }).check()
    await form.getByLabel('Mobile phone').fill(fixture.motherA.phone)
    await expect(form.getByText('Reminders will go to the new number.')).toBeVisible()
    await form.getByRole('button', { name: 'Save' }).click()
    await expect(form.getByRole('alert')).toContainText(/already/)
    await form.getByLabel('Mobile phone').fill(phone)
    await form.getByRole('button', { name: 'Save' }).click()
    await expect(page.getByRole('heading', { name: 'Tatu Mfano Otieno', level: 1 })).toBeVisible()
    await expect(panel(page, 'Record')).toContainText('Kiswahili')
  })
})

test('a record is made inactive and active again, without losing its history', async ({ page }) => {
  const mother = await addMother({ name: 'Wema Mfano', phone: newPhone() })
  await addAppointment(mother, 4)
  await page.goto(`/mothers/${mother}`)
  await page.getByRole('button', { name: 'Mark as inactive' }).click()
  await page.getByRole('dialog', { name: 'Mark this record as inactive?' }).getByRole('button', { name: 'Mark as inactive' }).click()
  await expect(page.getByText('This record is inactive')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Book appointment' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Send message' })).toHaveCount(0)
  await expect(panel(page, 'Appointments').getByRole('listitem')).toHaveCount(1)

  await page.goto('/mothers')
  await expect(page.getByRole('link', { name: 'Test Mother A' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Wema Mfano' })).toHaveCount(0)
  await page.getByLabel('Record').selectOption('Inactive')
  await page.getByRole('link', { name: 'Wema Mfano' }).click()
  await page.getByRole('button', { name: 'Mark as active' }).click()
  await expect(page.getByRole('button', { name: 'Book appointment' })).toBeVisible()
})

test('a pregnancy is added, corrected, closed and reopened', async ({ page }) => {
  const mother = await addMother({ name: 'Pendo Mfano', phone: newPhone() })
  await page.goto(`/mothers/${mother}`)
  const pregnancy = panel(page, 'Pregnancy')
  await pregnancy.getByRole('button', { name: 'Add pregnancy' }).click()
  const add = page.getByRole('dialog', { name: 'Add pregnancy' })
  await add.getByLabel('First day of the last period').fill(day(3))
  await add.getByRole('button', { name: 'Save' }).click()
  await expect(add.getByText('This date is in the future.')).toBeVisible()
  await add.getByLabel('First day of the last period').fill(day(-70))
  await add.getByRole('button', { name: 'Save' }).click()
  await expect(pregnancy).toContainText('10 weeks')

  await pregnancy.getByRole('button', { name: 'Correct dates' }).click()
  const correct = page.getByRole('dialog', { name: 'Correct the dates' })
  await correct.getByLabel('Due date is based on').selectOption('Ultrasound')
  await correct.getByLabel('Estimated due date').fill(day(140))
  await correct.getByRole('button', { name: 'Save' }).click()
  await expect(correct).toBeHidden()
  await expect(pregnancy).toContainText('Today20 weeks')
  await expect(pregnancy).toContainText('Based onUltrasound')

  await pregnancy.getByRole('button', { name: 'Close pregnancy' }).click()
  const close = page.getByRole('dialog', { name: 'Close this pregnancy' })
  await close.getByRole('button', { name: 'Close pregnancy' }).click()
  await expect(close.getByText('Choose one.')).toBeVisible()
  await close.getByRole('radio', { name: 'The baby was born' }).check()
  await close.getByRole('button', { name: 'Close pregnancy' }).click()
  await expect(pregnancy).toContainText('No active pregnancy on record.')
  await pregnancy.getByRole('button', { name: 'Reopen' }).click()
  await expect(pregnancy).toContainText('Today20 weeks')
  // Closing and reopening leave the dates alone.
  expect(must(await service.from('pregnancies').select('status, due_date, due_date_basis, ended_on').eq('mother_id', mother))).toEqual([
    { status: 'active', due_date: day(140), due_date_basis: 'ultrasound', ended_on: null },
  ])
})

test('filters stay in the address, so going back brings them back', async ({ page }) => {
  await addMother({ name: 'Asha Mfano', phone: newPhone(), language: 'sw' })
  await page.goto('/mothers')
  await expect(page.getByRole('link', { name: 'Test Mother A' })).toBeVisible()
  await page.getByLabel('Language').selectOption('Kiswahili')
  await expect(page.getByRole('link', { name: 'Test Mother A' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Asha Mfano' }).click()
  await expect(page.getByRole('heading', { name: 'Asha Mfano', level: 1 })).toBeVisible()
  await page.goBack()
  await expect(page.getByLabel('Language')).toHaveValue('sw')
  await expect(page.getByRole('link', { name: 'Asha Mfano' })).toBeVisible()
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(page).toHaveURL('/mothers')
  await expect(page.getByRole('link', { name: 'Test Mother A' })).toBeVisible()
  await page.getByRole('button', { name: 'Name', exact: true }).click()
  await expect(page).toHaveURL(/sort=name/)
  await expect(async () => {
    const names = await page.getByRole('table').getByRole('link').allInnerTexts()
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)))
  }).toPass({ timeout: 20_000 })
})

// The guide recommends this for a presentation: a phone plays the mother, and the big screen shows her record.
test('a new SMS and the decision of the mother appear without reloading the page', async ({ page, windowOf }) => {
  const mother = await addMother({ name: 'Imani Mfano', phone: newPhone() })
  await page.goto(`/mothers/${mother}`)
  await expect(page.getByText('Live', { exact: true }).filter({ visible: true })).toHaveCount(1)
  await expect(panel(page, 'Messages')).toContainText('No messages yet')

  const simulator = await windowOf('workerA')
  await simulator.goto(`/simulator?mother=${mother}`)
  await simulator.getByRole('button', { name: 'HELP', exact: true }).click()
  await expect(panel(page, 'Messages')).toContainText('This service does not give a diagnosis or emergency help.')

  const consent = panel(page, 'SMS consent')
  await expect(consent).toContainText('Receives messages')
  await ask(simulator, 'STOP')
  await expect(consent).toContainText('Opted out')
  await ask(simulator, 'START')
  await ask(simulator, 'YES')
  await expect(consent).toContainText('Receives messages')
})

test.describe('with an unsteady connection', () => {
  // The browsers report the interruptions that these tests cause.
  test.use({ expectedProblems: [/Failed to load resource|dynamically imported module|module script|access control checks|CORS request did not succeed|internet connection|WebSocket|connection to the server at wss/i] })
  const MOTHERS_PAGE = /\/assets\/mothers-page-.*\.js$/

  test('saving without a network keeps what was typed, and works once it is back', async ({ page, context }) => {
    await page.goto('/mothers/new')
    await page.getByLabel('Full name').fill('Halima Mfano')
    await page.getByLabel('Mobile phone').fill(newPhone())
    await page.getByRole('radio', { name: 'Kiswahili' }).check()
    await page.getByLabel('Due date is based on').selectOption('Not known yet')
    await page.getByRole('radio', { name: 'She agrees to receive messages' }).check()
    await context.setOffline(true)
    await page.getByRole('button', { name: 'Register mother' }).click()
    await expect(page.getByText('No connection to the server.')).toBeVisible()
    await expect(page.getByLabel('Full name')).toHaveValue('Halima Mfano')

    await context.setOffline(false)
    await page.getByRole('button', { name: 'Register mother' }).click()
    await expect(page.getByRole('heading', { name: 'Halima Mfano', level: 1 })).toBeVisible()
    expect(must(await service.from('mothers').select('id').eq('full_name', 'Halima Mfano').eq('facility_id', fixture.facilityA))).toHaveLength(1)
  })

  test('pages open without a network, say what is missing, and fill up once it is back', async ({ page, context }) => {
    // The other pages are fetched in the background, a moment after the first one.
    const fetched = page.waitForResponse(MOTHERS_PAGE)
    await page.goto('/')
    await (await fetched).finished()
    await context.setOffline(true)
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Mothers' }).click()
    await expect(page.getByRole('heading', { name: 'Mothers', level: 1 })).toBeVisible()
    await expect(page.getByText('No connection to the server.')).toBeVisible()
    await context.setOffline(false)
    await expect(page.getByRole('main').getByRole('link', { name: 'Test Mother A' })).toBeVisible()
    await expect(page.getByText('No connection to the server.')).toBeHidden()
  })

  test('a page that is opened during a short interruption appears by itself', async ({ page }) => {
    await page.route(MOTHERS_PAGE, (route) => route.abort())
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Upcoming appointments' })).toBeVisible()
    const failed = page.waitForEvent('requestfailed', (request) => MOTHERS_PAGE.test(request.url()))
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Mothers' }).click()
    await failed
    await page.unroute(MOTHERS_PAGE)
    await expect(page.getByRole('heading', { name: 'Mothers', level: 1 })).toBeVisible()
    await expect(page.getByRole('main').getByRole('link', { name: 'Test Mother A' })).toBeVisible()
  })

  test('a page that cannot be loaded says why, and the rest of the dashboard still works', async ({ page }) => {
    await page.route(MOTHERS_PAGE, (route) => route.abort())
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Upcoming appointments' })).toBeVisible()
    const menu = page.getByRole('navigation', { name: 'Main' })
    await menu.getByRole('link', { name: 'Mothers' }).click()
    const problem = page.getByRole('alert').filter({ hasText: 'This page could not be loaded' })
    await expect(problem).toContainText('Check your internet connection')

    await menu.getByRole('link', { name: 'Appointments' }).click()
    await expect(page.getByRole('heading', { name: 'Appointments', level: 1 })).toBeVisible()
    await expect(problem).toBeHidden()

    await page.unroute(MOTHERS_PAGE)
    await menu.getByRole('link', { name: 'Mothers' }).click()
    await problem.getByRole('button', { name: 'Reload the page' }).click()
    await expect(page.getByRole('heading', { name: 'Mothers', level: 1 })).toBeVisible()
    await expect(page.getByRole('main').getByRole('link', { name: 'Test Mother A' })).toBeVisible()
  })
})
