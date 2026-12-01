/* global process */
import { describe, test, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { FEATURE_LABELS } from '@/utils/featureLabels'
import { MODULE_KEYS, resolveModule } from '@/utils/moduleAccess'
import { buildAdminNavItems } from '@/utils/adminNav'

describe('customerFollowup module key', () => {
  test('label matches the backend string and starts with a capital', () => {
    expect(FEATURE_LABELS.customerFollowup).toBe('Customer Follow-up')
  })
  test('is a module key and an add-on switches it on', () => {
    expect(MODULE_KEYS).toContain('customerFollowup')
    expect(new Set(MODULE_KEYS).size).toBe(MODULE_KEYS.length)
    const r = { subscription: { features: { customerFollowup: false } }, addons: [{ key: 'customerFollowup', status: 'active' }] }
    expect(resolveModule(r, 'customerFollowup')).toMatchObject({ on: true, source: 'addon' })
  })
})

describe('admin nav - Customer Follow-up', () => {
  const ITEMS = [{ name: 'Customer Follow-up', path: '/admin/followup', permission: 'followup', feature: 'customerFollowup' }]
  const run = (hasPermission, hasFeature) => buildAdminNavItems(ITEMS, { isTenantOwner: true, hasPermission, hasFeature, isCrossBranchReadOnly: false })
  test('present and unlocked with permission + feature', () => {
    expect(run(() => true, () => true)).toEqual([expect.objectContaining({ name: 'Customer Follow-up', locked: false })])
  })
  test('present but locked (PRO badge) when the plan lacks the module', () => {
    expect(run(() => true, () => false)).toEqual([expect.objectContaining({ locked: true })])
  })
  test('hidden without the permission', () => {
    expect(run(() => false, () => true)).toEqual([])
  })
})

describe('wiring', () => {
  const read = (rel) => fs.readFileSync(path.resolve(process.cwd(), 'src', rel), 'utf8')
  test('AdminLayout nav item and App route use permission/feature gates', () => {
    expect(read('Pages/Admin/AdminLayout.jsx')).toMatch(/path: '\/admin\/followup'.*permission: 'followup'.*feature: 'customerFollowup'/)
    expect(read('App.jsx')).toMatch(/path="followup" element=\{<RequireFeature feature="customerFollowup">/)
  })
})
