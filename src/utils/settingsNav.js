// Settings navigation model: tab values (used for ?tab= deep links and the
// activeTab checks in Settings.jsx) stay unchanged; only labels/groups differ.
export const SETTINGS_GROUPS = [
    {
        id: 'business',
        label: 'Business',
        tabs: [
            { value: 'General', label: 'General' },
            { value: 'Taxes & Charges', label: 'Taxes & Charges' },
            { value: 'Landing Page', label: 'Landing Page' },
            { value: 'Payment QR', label: 'Payment QR', requires: 'payments' },
        ],
    },
    {
        id: 'service',
        label: 'Service rules',
        tabs: [
            { value: 'Delivery', label: 'Delivery' },
            { value: 'Reservation', label: 'Reservation' },
            { value: 'Notification', label: 'Notification' },
            { value: 'Wallet', label: 'Wallet & loyalty' },
            { value: 'Printers', label: 'Printers' },
            { value: 'Operations', label: 'Live controls' },
        ],
    },
    {
        id: 'security',
        label: 'Security & account',
        tabs: [{ value: 'Security', label: 'Security', requires: 'admin' }],
    },
]

// Groups with tabs the user may not see removed (empty groups are kept only
// when `keepEmpty`, e.g. security group for non-admins is dropped).
export const getVisibleGroups = ({ canEditPayments = false, isAdmin = false } = {}) =>
    SETTINGS_GROUPS
        .map((g) => ({
            ...g,
            tabs: g.tabs.filter((t) =>
                (t.requires !== 'payments' || canEditPayments) && (t.requires !== 'admin' || isAdmin)),
        }))
        .filter((g) => g.tabs.length > 0)

export const findGroupForTab = (groups, tabValue) =>
    groups.find((g) => g.tabs.some((t) => t.value === tabValue)) || null

// Search by tab label/value or group label; returns matching tab entries
// (with groupId) in display order. Empty query returns [].
export const searchSettingsTabs = (groups, query) => {
    const q = String(query || '').trim().toLowerCase()
    if (!q) return []
    const out = []
    for (const g of groups) {
        for (const t of g.tabs) {
            const hay = `${t.label} ${t.value} ${g.label}`.toLowerCase()
            if (hay.includes(q)) out.push({ ...t, groupId: g.id })
        }
    }
    return out
}
