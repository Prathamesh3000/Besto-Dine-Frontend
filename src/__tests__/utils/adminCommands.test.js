import { describe, test, expect } from 'vitest'
import { groupAdminNav } from '../../utils/adminNavGroups'
import {
  buildCommands, buildQuickActions, filterCommands, buildBreadcrumbs,
  getRecentPaths, pushRecentPath, RECENT_KEY,
} from '../../utils/adminCommands'

const item = (name, path, locked = false) => ({ name, path, icon: 'x', locked, feature: locked ? 'f' : null })
const items = [
  item('Dashboard', '/admin/dashboard'), item('Orders', '/admin/orders'), item('Menu', '/admin/menu'),
  item('Inventory', '/admin/inventory', true), item('Cash & books', '/admin/accounts'), item('Payments', '/admin/payments'),
]
const mem = () => { const s = {}; return { getItem: k => s[k] ?? null, setItem: (k, v) => { s[k] = v } } }

describe('commands', () => {
  const { groups } = groupAdminNav(items)
  const commands = buildCommands(items, groups)
  test('includes locked items flagged and carries group label', () => {
    expect(commands.find(c => c.path === '/admin/inventory').locked).toBe(true)
    expect(commands.find(c => c.path === '/admin/orders').group).toBe('Service')
  })
  test('filters by substring then in-order letters, empty returns all', () => {
    expect(filterCommands(commands, '').length).toBe(commands.length)
    expect(filterCommands(commands, 'ord')[0].label).toBe('Orders')
    expect(filterCommands(commands, 'pmts').map(c => c.label)).toContain('Payments')
    expect(filterCommands(commands, 'zzz')).toEqual([])
  })
  test('quick actions only for reachable pages', () => {
    const qa = buildQuickActions(items)
    expect(qa.map(a => a.id)).toEqual(['new-order', 'add-menu-item'])
  })
})

describe('recents', () => {
  test('dedupes, most recent first, max 5', () => {
    const s = mem()
    ;['a', 'b', 'c', 'd', 'e', 'f', 'c'].forEach(p => pushRecentPath(p, s))
    expect(getRecentPaths(s)).toEqual(['c', 'f', 'e', 'd', 'b'])
  })
  test('survives corrupt storage', () => {
    const s = mem(); s.setItem(RECENT_KEY, '{bad')
    expect(getRecentPaths(s)).toEqual([])
  })
})

describe('breadcrumbs', () => {
  const { groups } = groupAdminNav(items)
  test('deep route gets a trail; group page and single-page groups do not', () => {
    expect(buildBreadcrumbs(groups, '/admin/accounts/ledger').map(c => c.label)).toEqual(['Money', 'Cash & books', 'Ledger'])
    expect(buildBreadcrumbs(groups, '/admin/orders')).toBe(null)
    expect(buildBreadcrumbs(groups, '/admin/dashboard')).toBe(null)
    expect(buildBreadcrumbs(groups, '/admin/unknown')).toBe(null)
  })
})
