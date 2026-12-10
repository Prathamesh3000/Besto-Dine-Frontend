import { describe, test, expect } from 'vitest'
import { groupAdminNav, activeGroupId } from '../../utils/adminNavGroups'

const item = (name, path, locked = false) => ({ name, path, icon: 'x', locked })

describe('groupAdminNav', () => {
  const items = [
    item('Dashboard', '/admin/dashboard'), item('Orders', '/admin/orders'), item('Menu', '/admin/menu'),
    item('Payments', '/admin/payments'), item('Inventory', '/admin/inventory', true), item('Cash & books', '/admin/accounts'),
  ]
  test('groups by job and pulls locked items into the more list', () => {
    const { groups, locked } = groupAdminNav(items)
    expect(groups.map(g => g.id)).toEqual(['today', 'service', 'money'])
    expect(groups.find(g => g.id === 'service').items.map(i => i.name)).toEqual(['Orders', 'Menu'])
    expect(locked.map(i => i.name)).toEqual(['Inventory'])
  })
  test('drops empty groups and keeps unmapped items visible', () => {
    const { groups } = groupAdminNav([item('Dashboard', '/admin/dashboard'), item('New', '/admin/new')])
    expect(groups.map(g => g.id)).toEqual(['today', '/admin/new'])
  })
  test('finds the active group from the path, including sub-routes', () => {
    const { groups } = groupAdminNav(items)
    expect(activeGroupId(groups, '/admin/accounts/ledger')).toBe('money')
    expect(activeGroupId(groups, '/admin/orders')).toBe('service')
    expect(activeGroupId(groups, '/admin/unknown')).toBe(null)
  })
})
