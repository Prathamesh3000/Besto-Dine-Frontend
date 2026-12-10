// Pure helpers for the admin command palette, "+ New" menu and breadcrumbs.
// All gating comes from the already-filtered nav items (buildAdminNavItems),
// so permission / plan / role rules stay in one place.

export const RECENT_KEY = 'bestodine.admin.recentPages'
export const RECENT_MAX = 5

// Labels for pages deeper than a nav item's own path.
const SUB_PAGE_LABELS = {
    '/admin/accounts/cash-closing': 'Cash closing',
    '/admin/accounts/supplier-invoices': 'Supplier bills',
    '/admin/accounts/ledger': 'Ledger',
    '/admin/offers/redemption': 'Redemption',
    '/admin/offers/performance': 'Performance',
    '/admin/menu/add-combo': 'Add combo',
}

// Each quick action needs the nav item for `path` to be reachable.
export const QUICK_ACTIONS = [
    { id: 'new-order', label: 'New order', path: '/admin/orders', icon: 'fi fi-rr-shopping-cart' },
    { id: 'add-menu-item', label: 'Add menu item', path: '/admin/menu', icon: 'fi fi-rr-restaurant' },
    { id: 'add-staff', label: 'Add staff', path: '/admin/staff', icon: 'fi fi-rs-users' },
    { id: 'new-booking', label: 'New booking', path: '/admin/bookings', icon: 'fi fi-rr-calendar-check' },
    { id: 'add-table', label: 'Add table', path: '/admin/tables', icon: 'fi fi-rr-qrcode' },
]

export function buildQuickActions(navItems) {
    return QUICK_ACTIONS
        .map(a => {
            const item = navItems.find(i => i.path === a.path)
            return item ? { ...a, locked: !!item.locked, feature: item.feature } : null
        })
        .filter(Boolean)
}

export function buildCommands(navItems, groups = []) {
    return navItems.map(i => {
        const g = groups.find(gr => gr.items.some(x => x.path === i.path))
        return { id: i.path, label: i.name, path: i.path, icon: i.icon, locked: !!i.locked, feature: i.feature, group: g ? g.label : '' }
    })
}

// Substring match on label/group, falling back to in-order letters (fuzzy-ish).
function score(text, q) {
    const t = text.toLowerCase()
    const idx = t.indexOf(q)
    if (idx === 0) return 3
    if (idx > 0) return 2
    let p = 0
    for (const ch of t) { if (ch === q[p]) p++; if (p === q.length) return 1 }
    return 0
}

export function filterCommands(commands, query) {
    const q = (query || '').trim().toLowerCase()
    if (!q) return commands
    return commands
        .map(c => ({ c, s: Math.max(score(c.label, q), score(`${c.group} ${c.label}`, q) ? 1 : 0) }))
        .filter(x => x.s > 0)
        .sort((a, b) => b.s - a.s)
        .map(x => x.c)
}

export function getRecentPaths(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
    try {
        const v = JSON.parse(storage?.getItem(RECENT_KEY) || '[]')
        return Array.isArray(v) ? v.filter(p => typeof p === 'string').slice(0, RECENT_MAX) : []
    } catch { return [] }
}

export function pushRecentPath(path, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
    if (!path || !storage) return []
    const next = [path, ...getRecentPaths(storage).filter(p => p !== path)].slice(0, RECENT_MAX)
    try { storage.setItem(RECENT_KEY, JSON.stringify(next)) } catch { /* ignore */ }
    return next
}

// [{label, to?}] or null when no crumb is useful (single-page group, or the
// page is the group's own page).
export function buildBreadcrumbs(groups, pathname) {
    const group = groups.find(g => g.items.some(i => pathname === i.path || pathname.startsWith(i.path + '/')))
    if (!group) return null
    const item = group.items.find(i => pathname === i.path || pathname.startsWith(i.path + '/'))
    const clean = pathname.replace(/\/+$/, '')
    // Only routes deeper than the nav item's own page get a trail.
    if (clean === item.path) return null
    return [
        { label: group.label, to: group.items[0].path },
        { label: item.name, to: item.path },
        { label: SUB_PAGE_LABELS[clean] || 'Details' },
    ]
}
