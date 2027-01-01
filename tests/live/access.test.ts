import { describe, expect, it } from 'vitest'
import { anonymous, as, call, live, must, newPhone, service } from './client'

const TABLES = [
  'facilities', 'profiles', 'mothers', 'pregnancies', 'appointments', 'consent_events', 'message_templates',
  'message_logs', 'sms_sessions', 'scheduled_messages', 'webhook_events', 'audit_logs', 'system_settings', 'reminder_runs',
] as const

describe('without signing in', () => {
  it('no table can be read', async () => {
    const results = await Promise.all(TABLES.map((table) => anonymous().from(table).select('*').limit(1)))
    results.forEach((result, i) => expect(result.error?.code, TABLES[i]).toBe('42501'))
  })

  it('nobody can create an account', async () => {
    const { error } = await anonymous().auth.signUp({ email: `someone-${Date.now()}@afyatech.example`, password: 'Aa1-something-long' })
    expect(error?.code).toBe('signup_disabled')
  })

  it('a failed sign-in does not tell whether the account exists', async () => {
    const attempt = async (email: string) => (await anonymous().auth.signInWithPassword({ email, password: 'Wrong-password-1' })).error
    const [known, unknown] = await Promise.all([attempt(live.users.workerA.email), attempt('nobody@afyatech.example')])
    expect(known?.message).toBe(unknown?.message)
    expect([known?.status, known?.code]).toEqual([unknown?.status, unknown?.code])
  })

  it('every function refuses the call', async () => {
    const functions = ['sms-simulator', 'send-message', 'process-reminders', 'manage-users', 'system-status', 'at-incoming', 'at-delivery']
    const results = await Promise.all(functions.map((name) => call(name, {})))
    results.forEach((result, i) => expect(result.status, functions[i]).toBe(401))
  })

  it('a made-up token does not help', async () => {
    const fake = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxIiwicm9sZSI6InNlcnZpY2Vfcm9sZSJ9.c2lnbmF0dXJl'
    const results = await Promise.all(['process-reminders', 'manage-users'].map((name) => call(name, {}, { headers: { authorization: `Bearer ${fake}` } })))
    results.forEach((result) => expect(result.status).toBe(401))
  })
})

describe('between facilities', () => {
  it('a health worker sees and changes only their own facility', async () => {
    const [mine, others, changed] = await Promise.all([
      as('workerA').from('mothers').select('id').eq('id', live.motherA.id),
      as('workerA').from('mothers').select('id').eq('id', live.motherB.id),
      as('workerA').from('mothers').update({ full_name: 'Changed' }).eq('id', live.motherB.id).select('id'),
    ])
    expect([must(mine).length, must(others).length, must(changed).length]).toEqual([1, 0, 0])
    const facilities = must(await as('workerA').from('mothers').select('facility_id'))
    expect(new Set(facilities.map((row) => row.facility_id))).toEqual(new Set([live.facilityA]))
  })

  it('records cannot be created for or moved to another facility', async () => {
    const [create, move] = await Promise.all([
      as('workerA').rpc('register_mother', { p_full_name: 'Wrong Place', p_phone: newPhone(), p_preferred_language: 'en', p_facility_id: live.facilityB, p_consent_given: true }),
      as('workerA').from('mothers').update({ facility_id: live.facilityB }).eq('id', live.motherA.id),
    ])
    expect([create.error?.code, move.error?.code]).toEqual(['42501', '42501'])
  })

  it('an administrator sees both, a content reviewer neither', async () => {
    const ids = [live.motherA.id, live.motherB.id]
    const [admin, reviewer] = await Promise.all([
      as('admin').from('mothers').select('id').in('id', ids), as('reviewer').from('mothers').select('id').in('id', ids),
    ])
    expect([must(admin).length, must(reviewer).length]).toEqual([2, 0])
  })

  it('the simulator and staff messages respect the same limits', async () => {
    const template = must(await service.from('message_templates').select('id').eq('is_published', true).eq('category', 'antenatal_care').limit(1).single())
    const [simulate, send, reviewer] = await Promise.all([
      call('sms-simulator', { phone: live.motherB.phone, text: '1' }, { user: 'workerA' }),
      call('send-message', { motherId: live.motherB.id, templateId: template.id }, { user: 'workerA' }),
      call('sms-simulator', { phone: live.motherA.phone, text: '1' }, { user: 'reviewer' }),
    ])
    expect([simulate.status, send.status, reviewer.status]).toEqual([403, 404, 403])
  })
})

describe('privileges', () => {
  it('nobody can raise their own role or skip consent', async () => {
    const [role, consent] = await Promise.all([
      as('workerA').from('profiles').update({ role: 'admin' }).eq('id', live.users.workerA.id).select('id'),
      as('workerA').from('mothers').update({ consent_status: 'opted_in' } as never).eq('id', live.motherA.id).select('id'),
    ])
    expect(role.error?.hint).toBe('PROFILE_ADMIN_ONLY')
    expect(consent.error?.code).toBe('42501')
  })

  it('internal database functions are closed to staff', async () => {
    const [claim, inbound] = await Promise.all([
      as('admin').rpc('claim_due_reminders', { p_limit: 1 }),
      as('admin').rpc('register_inbound_sms', { p_provider: 'simulator', p_dedupe_key: 'x', p_provider_message_id: 'x', p_phone: live.motherA.phone, p_body: 'x', p_command: 'x' }),
    ])
    expect([claim.error?.code, inbound.error?.code]).toEqual(['42501', '42501'])
  })

  it('administrator functions refuse everybody else', async () => {
    const [users, status, scheduler] = await Promise.all([
      call('manage-users', { action: 'create', email: 'x@afyatech.example', fullName: 'Some One', role: 'admin', facilityId: null }, { user: 'workerA' }),
      call('system-status', { action: 'status' }, { user: 'reviewer' }),
      call('process-reminders', {}, { user: 'workerA' }),
    ])
    expect([users.status, status.status, scheduler.status]).toEqual([403, 403, 403])
  })

  it('the status page never contains a secret', async () => {
    const { status, data } = await call('system-status', { action: 'status' }, { user: 'admin' })
    expect(status).toBe(200)
    const text = JSON.stringify(data)
    for (const name of ['AT_API_KEY', 'AT_WEBHOOK_TOKEN', 'CRON_SECRET', 'SUPABASE_SECRET_KEY']) {
      if (process.env[name]) expect(text.includes(process.env[name]!), name).toBe(false)
    }
    expect(data).toMatchObject({ cronSecretSet: true, africasTalking: { webhookTokenSet: true } })
  })
})

describe('staff accounts', () => {
  it('go from a temporary password to suspension', async () => {
    const email = `${live.users.admin.email.replace('-admin@', '-new@')}`
    const created = await call('manage-users', { action: 'create', email, fullName: 'New Nurse', role: 'health_worker', facilityId: live.facilityA }, { user: 'admin' })
    expect(created.status, JSON.stringify(created.data.error)).toBe(200)
    const id = created.data.userId as string
    try {
      const again = await call('manage-users', { action: 'create', email, fullName: 'New Nurse', role: 'health_worker', facilityId: live.facilityA }, { user: 'admin' })
      expect(again.error).toBe('EMAIL_EXISTS')

      const nurse = anonymous()
      const temporary = created.data.temporaryPassword as string
      expect((await nurse.auth.signInWithPassword({ email, password: temporary })).error).toBeNull()
      const flag = async () => must(await nurse.from('profiles').select('must_change_password').eq('id', id).single()).must_change_password
      expect(await flag()).toBe(true)
      expect((await nurse.auth.updateUser({ password: 'short' })).error?.code).toBe('weak_password')
      expect((await nurse.auth.updateUser({ password: `New-${temporary}` })).error).toBeNull()
      expect(await flag()).toBe(false)
      expect(must(await nurse.from('mothers').select('id').eq('id', live.motherA.id))).toHaveLength(1)

      const suspended = await call('manage-users', { action: 'set-status', userId: id, status: 'suspended' }, { user: 'admin' })
      expect(suspended.status).toBe(200)
      // The token she holds is still valid for a while. The access rules refuse it at once.
      expect(must(await nurse.from('mothers').select('id'))).toHaveLength(0)
      expect((await anonymous().auth.signInWithPassword({ email, password: `New-${temporary}` })).error?.code).toBe('user_banned')

      const audit = must(await service.from('audit_logs').select('action, actor_id').eq('entity_id', id).order('id'))
      expect(audit[0]).toEqual({ action: 'created', actor_id: live.users.admin.id })
    } finally {
      must(await service.from('audit_logs').delete().eq('entity_id', id).select('id'))
      await service.auth.admin.deleteUser(id)
    }
  })
})
