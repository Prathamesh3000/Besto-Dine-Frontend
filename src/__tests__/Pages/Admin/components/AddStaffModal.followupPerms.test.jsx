import { describe, test, expect, vi } from 'vitest'

vi.mock('@/Context/AuthContext', () => ({ useAuth: () => ({ user: { role: 'admin' } }) }))
vi.mock('@/utils/api', () => ({ default: { get: vi.fn() } }))

import { PERMISSION_CATALOG, DEFAULT_PERMISSIONS_BY_ROLE } from '@/Pages/Admin/components/AddStaffModal'

describe('AddStaffModal - Customer Follow-up permissions', () => {
  test('catalog has followup (grantable) and followupUnmask (admin-only)', () => {
    const f = PERMISSION_CATALOG.find(p => p.key === 'followup')
    const u = PERMISSION_CATALOG.find(p => p.key === 'followupUnmask')
    expect(f).toMatchObject({ label: 'Customer Follow-up' })
    expect(u).toMatchObject({ label: 'View full phone numbers', adminOnly: true })
  })

  test.each(['Manager', 'Captain', 'Chef', 'Waiter'])('%s template has both keys, defaulting to false', (role) => {
    expect(DEFAULT_PERMISSIONS_BY_ROLE[role]).toMatchObject({ followup: false, followupUnmask: false })
  })

  test('followupRedeem: counter-redeem toggle for waiter/captain/manager, not admin-only', () => {
    const r = PERMISSION_CATALOG.find(p => p.key === 'followupRedeem')
    expect(r).toMatchObject({ label: 'Redeem follow-up offers at the counter', roles: ['Waiter', 'Captain', 'Manager'] })
    expect(r.adminOnly).toBeFalsy()
    // Chef never sees it
    expect(r.roles).not.toContain('Chef')
  })

  test.each(['Manager', 'Captain', 'Chef', 'Waiter'])('%s template defaults followupRedeem to false', (role) => {
    expect(DEFAULT_PERMISSIONS_BY_ROLE[role].followupRedeem).toBe(false)
  })
})
