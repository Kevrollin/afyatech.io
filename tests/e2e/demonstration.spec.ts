import { ask, conversation, day, expect, fixture, must, newPhone, openSimulator, panel, service, test, toast } from './support.ts'

// The demonstrations of docs/DEMO_GUIDE.md, clicked through by a health worker in this order.
test.describe.configure({ mode: 'serial' })

const phone = newPhone()
const shownPhone = `0${phone.slice(4, 7)} ${phone.slice(7, 10)} ${phone.slice(10)}`
const name = `Amani Mfano ${phone.slice(-4)}`
let motherId = ''

test('1. a mother is registered with her consent', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Register mother' }).click()

  // Nothing is saved while something is missing or wrong.
  await page.getByRole('button', { name: 'Register mother' }).click()
  for (const message of ['Enter her full name.', 'Enter her phone number.', 'Choose a language.', 'Choose a date.', 'Record what she decided.']) {
    await expect(page.getByText(message)).toBeVisible()
  }
  await expect(page.getByLabel('Full name')).toBeFocused()
  await page.getByLabel('Mobile phone').fill('12345')
  await expect(page.getByText('Enter a Kenyan mobile number, for example 0712 345 678.')).toBeVisible()

  await page.getByLabel('Full name').fill(name)
  await page.getByLabel('Mobile phone').fill(shownPhone)
  await page.getByRole('radio', { name: 'English' }).check()
  await page.getByLabel('First day of the last period').fill(day(-20 * 7 - 3))
  await expect(page.getByText('20 weeks and 3 days today.')).toBeVisible()
  await page.getByRole('radio', { name: 'She agrees to receive messages' }).check()
  await page.getByRole('button', { name: 'Register mother' }).click()

  await expect(toast(page, `${name} is registered.`)).toBeVisible()
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible()
  await expect(panel(page, 'SMS consent')).toContainText('Agreed to messages')
  await expect(panel(page, 'Pregnancy')).toContainText('20 weeks')

  const saved = must(await service.from('mothers').select('id, facility_id, consent_status').eq('phone', phone).single())
  expect(saved).toMatchObject({ facility_id: fixture.facilityA, consent_status: 'opted_in' })
  motherId = saved.id
})

test('2. an appointment is booked, which plans the reminder', async ({ page }) => {
  await page.goto('/mothers')
  await page.getByLabel('Search mothers').fill(name)
  await expect(page.getByText('1 record found')).toBeVisible()
  await page.getByRole('link', { name }).click()
  await page.getByRole('button', { name: 'Book appointment' }).click()

  const dialog = page.getByRole('dialog', { name: 'Book appointment' })
  await dialog.getByLabel('Date').fill(day(-1))
  await dialog.getByRole('button', { name: 'Book appointment' }).click()
  await expect(dialog.getByText('Choose a date and time in the future.')).toBeVisible()
  await dialog.getByLabel('Date').fill(day(6))
  await dialog.getByLabel('Time').fill('10:30')
  await dialog.getByRole('button', { name: 'Book appointment' }).click()

  await expect(toast(page, `Booked: ${name}`)).toBeVisible()
  await expect(dialog).toBeHidden()
  await expect(panel(page, 'Appointments')).toContainText('10:30 AM')
  await expect(panel(page, 'Appointments')).toContainText(/Reminder: Planned for .+, 10:30 AM/)
})

test('3. MENU, 1, 2, 3 and 4 are answered from the database', async ({ page }) => {
  await openSimulator(page, { mother: motherId }, false)

  await expect(await ask(page, 'MENU')).toContainText('1 - Appointment information')

  const visit = new Date(`${day(6)}T12:00:00+03:00`)
  const date = `${visit.toLocaleDateString('en-GB', { weekday: 'long' })} ${visit.getDate()} ${visit.toLocaleDateString('en-GB', { month: 'long' })} ${visit.getFullYear()}`
  await expect(await ask(page, '1')).toContainText(`Your next visit is on ${date} at 10:30 AM at Test Clinic A`)

  const approved = async (categories: ('antenatal_care' | 'pregnancy_education' | 'maternal_wellbeing' | 'warning_signs' | 'referral_information')[]) =>
    must(await service.from('message_templates').select('body').eq('is_published', true).eq('language', 'en').in('category', categories)).map(({ body }) => body)
  const education = await ask(page, '2')
  const answer = await education.innerText()
  // Line breaks and values such as the name of the clinic may differ, so the first words are compared.
  expect((await approved(['antenatal_care', 'pregnancy_education', 'maternal_wellbeing'])).some((body) => answer.includes(body.split(/[{\n]/)[0]!.trim()))).toBe(true)

  // The warning signs, followed by the advice to go to a facility.
  const warning = await (await ask(page, '3', 2)).innerText()
  expect((await approved(['warning_signs', 'referral_information'])).some((body) => warning.includes(body.split(/[{\n]/)[0]!.trim()))).toBe(true)

  await expect(conversation(page).getByRole('listitem').last()).toContainText('nearest health facility')

  const facility = await ask(page, '4')
  await expect(facility).toContainText('Test Clinic A')
  await expect(facility).toContainText('Test Town')

  // Both directions are marked, so that nobody takes them for real SMS.
  await expect(conversation(page).getByText('Simulated', { exact: true })).toHaveCount(11)
})

test.describe('consent', () => {
  // A refused message is answered with "conflict".
  test.use({ expectedProblems: [/status of 409/] })
  test('4. STOP blocks every message until START and YES', async ({ page }) => {
    await openSimulator(page, { mother: motherId }, true)
    await expect(await ask(page, 'STOP')).toContainText('You have stopped AfyaTech messages.')
    await expect(page.getByText('Opted out', { exact: true })).toBeVisible()

    const sendMessage = async () => {
      await page.goto(`/mothers/${motherId}`)
      await page.getByRole('button', { name: 'Send message' }).click()
      const dialog = page.getByRole('dialog', { name: 'Send message' })
      await dialog.getByLabel('Message').selectOption({ index: 1 })
      await dialog.getByRole('button', { name: 'Send message' }).click()
      return dialog
    }
    const refused = await sendMessage()
    await expect(refused.getByRole('alert')).toContainText('Not sent: the mother has opted out.')
    await refused.getByRole('button', { name: 'Close', exact: true }).last().click()
    await expect(panel(page, 'SMS consent')).toContainText('Opted out')

    // Asking to start again is not enough. She has to confirm it.
    await openSimulator(page, { mother: motherId }, true)
    await expect(await ask(page, '1')).toContainText('You have stopped AfyaTech messages, so we cannot send this.')
    await expect(await ask(page, 'START')).toContainText('Reply YES to confirm.')
    await expect(page.getByText('Opted out', { exact: true })).toBeVisible()
    await expect(await ask(page, 'YES')).toContainText('You will now receive AfyaTech messages.')
    await expect(page.getByText('Receives messages')).toBeVisible()

    const accepted = await sendMessage()
    await expect(accepted).toBeHidden()
    await expect(toast(page, 'Simulated. No SMS left the system.')).toBeVisible()
  })
})

test('5. the SMS Centre shows both directions, with details', async ({ page }) => {
  await page.goto('/messages')
  await page.getByLabel('Search messages').fill(name)
  await expect(page).toHaveURL(/q=/)
  // The same words also stand in the filter, where they are hidden.
  const blocked = page.getByRole('main').getByText('Blocked by consent').filter({ visible: true })
  await expect(blocked.first()).toBeVisible()

  await page.getByRole('group', { name: 'Which messages' }).getByRole('button', { name: 'Inbox' }).click()
  await expect(page).toHaveURL(/view=inbox/)
  await expect(page.getByRole('img', { name: 'Outgoing' })).toHaveCount(0)
  await page.getByRole('button', { name: 'STOP', exact: true }).click()
  const details = page.getByRole('dialog', { name: 'Message' })
  await expect(details).toContainText('Typed in the simulator. No SMS was received.')
  await expect(details).toContainText('Stop messages')
  await expect(details).toContainText(name)
  await expect(details).toContainText('Simulator')
  await page.keyboard.press('Escape')
  await expect(details).toBeHidden()

  await page.getByRole('group', { name: 'Which messages' }).getByRole('button', { name: 'Not delivered' }).click()
  await expect(page.getByRole('img', { name: 'Incoming' })).toHaveCount(0)
  await expect(blocked).toHaveCount(1)
})

test('6. the reminder goes out once', async ({ page }) => {
  await page.goto('/reminders')
  await page.getByLabel('Search by name').fill(name)
  // A row of the table, or an entry of the list on a phone.
  await page.locator('tr, li').filter({ hasText: name }).getByRole('button', { name: 'Send now' }).click()
  const dialog = page.getByRole('dialog', { name: 'Send this reminder now?' })
  await dialog.getByRole('button', { name: 'Send now' }).click()
  await expect(toast(page, 'Reminder simulated. No SMS left the system.')).toBeVisible()
  await expect(page.getByText('No reminders match')).toBeVisible()

  await page.getByLabel('Status').selectOption('Simulated')
  await page.getByRole('link', { name: 'View message' }).click()
  await expect(page.getByRole('dialog', { name: 'Message' })).toContainText(/AfyaTech reminder: you have a clinic visit on .+ at 10:30 AM/)

  const reminders = must(await service.from('scheduled_messages').select('status, attempts, message_id').eq('mother_id', motherId))
  expect(reminders).toEqual([{ status: 'simulated', attempts: 1, message_id: expect.any(String) }])
  expect(must(await service.from('message_logs').select('id').eq('mother_id', motherId).eq('kind', 'reminder'))).toHaveLength(1)
})
