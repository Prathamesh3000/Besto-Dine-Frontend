import { describe, it, expect } from 'vitest'
import { getVisibleGroups, findGroupForTab, searchSettingsTabs } from '../../utils/settingsNav'

describe('settingsNav', () => {
    it('gates Payment QR and Security', () => {
        const none = getVisibleGroups({})
        const flat = none.flatMap((g) => g.tabs.map((t) => t.value))
        expect(flat).not.toContain('Payment QR')
        expect(flat).not.toContain('Security')
        expect(none.map((g) => g.id)).toEqual(['business', 'service'])
        const all = getVisibleGroups({ canEditPayments: true, isAdmin: true })
        expect(all).toHaveLength(3)
    })
    it('finds group and renames labels', () => {
        const g = getVisibleGroups({ isAdmin: true })
        expect(findGroupForTab(g, 'Operations').id).toBe('service')
        expect(g[1].tabs.find((t) => t.value === 'Operations').label).toBe('Live controls')
        expect(g[1].tabs.find((t) => t.value === 'Wallet').label).toBe('Wallet & loyalty')
    })
    it('searches by name', () => {
        const g = getVisibleGroups({ canEditPayments: true, isAdmin: true })
        expect(searchSettingsTabs(g, 'tax')[0].value).toBe('Taxes & Charges')
        expect(searchSettingsTabs(g, 'live controls')[0].value).toBe('Operations')
        expect(searchSettingsTabs(g, '')).toEqual([])
    })
})
