// Groups the (already filtered) admin nav items into the six job-based
// sections plus Setup. Locked (plan-gated) items are pulled out of their
// group into a single "More features" list so the main bar only shows
// what the hotel can actually use.
export const ADMIN_NAV_GROUPS = [
    { id: 'today',   label: 'Today',   icon: 'fi fi-rr-dashboard-panel', paths: ['/admin/dashboard'] },
    { id: 'service', label: 'Service', icon: 'fi fi-rr-restaurant',      paths: ['/admin/orders', '/admin/tables', '/admin/menu', '/admin/bookings'] },
    { id: 'money',   label: 'Money',   icon: 'fi fi-rr-money-bills-simple', paths: ['/admin/payments', '/admin/accounts', '/admin/reports/tax'] },
    { id: 'guests',  label: 'Guests',  icon: 'fi fi-rr-circle-user',     paths: ['/admin/crm', '/admin/offers', '/admin/wallet'] },
    { id: 'team',    label: 'Team',    icon: 'fi fi-rs-users',           paths: ['/admin/staff', '/admin/incentives', '/admin/payroll'] },
    { id: 'stock',   label: 'Stock',   icon: 'fi fi-rr-box',             paths: ['/admin/inventory'] },
    { id: 'setup',   label: 'Setup',   icon: 'fi fi-rr-settings',        paths: ['/admin/branches', '/admin/developers', '/admin/audit'] },
]

export function groupAdminNav(navItems) {
    const locked = navItems.filter(i => i.locked)
    const open = navItems.filter(i => !i.locked)
    const groups = ADMIN_NAV_GROUPS
        .map(g => ({
            ...g,
            items: g.paths.map(p => open.find(i => i.path === p)).filter(Boolean),
        }))
        .filter(g => g.items.length > 0)
    // Anything not mapped (a future tab) still shows, under its own entry.
    const mapped = new Set(ADMIN_NAV_GROUPS.flatMap(g => g.paths))
    open.filter(i => !mapped.has(i.path)).forEach(i => groups.push({ id: i.path, label: i.name, icon: i.icon, items: [i] }))
    return { groups, locked }
}

export function activeGroupId(groups, pathname) {
    const hit = groups.find(g => g.items.some(i => pathname === i.path || pathname.startsWith(i.path + '/')))
    return hit ? hit.id : null
}
