import { expect, it } from 'vitest'
import { temporaryPassword } from '@shared/password.ts'

it('creates different passwords that meet the project rules', () => {
  const passwords = Array.from({ length: 200 }, temporaryPassword)
  expect(new Set(passwords).size).toBe(200)
  for (const password of passwords) {
    expect(password).toMatch(/^\w{5}-\w{5}-\w{5}$/)
    expect(password).toMatch(/[A-Z]/)
    expect(password).toMatch(/[a-z]/)
    expect(password).toMatch(/[0-9]/)
    expect(password).not.toMatch(/[0O1lI]/)
  }
})
