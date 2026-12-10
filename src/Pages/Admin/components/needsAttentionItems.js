import { trialBannerState } from '../../../utils/trialLock'

// Pure builder for the Today "Needs attention" list. Each row is one tap into
// the admin page that fixes it; rows for modules the user lacks are dropped.
// `data` carries whatever is loaded; missing/undefined values mean "no row".

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`

const yesterdayYmd = (now = new Date()) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
    const p = (n) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
export { yesterdayYmd }

export function buildAttentionItems({ user, hasPermission, hasFeature, data = {} }) {
    const items = []
    const isManagerial = user?.role === 'admin' || user?.role === 'manager'
    const {
        liveOrders = [], customerRequests = [], reservations, inventorySummary,
        refundsPending, openClosingYesterday,
    } = data

    if (hasPermission('addOrders')) {
        const late = liveOrders.filter((o) => ['Overdue', 'Delayed'].includes(o.status)).length
        if (late > 0) items.push({ key: 'late', tone: 'red', title: plural(late, 'order is running late', 'orders are running late'), hint: 'Check the kitchen', to: '/admin/orders' })
        const held = (data.heldOrders ?? []).length
        if (held > 0) items.push({ key: 'held', tone: 'amber', title: plural(held, 'online order is awaiting payment', 'online orders are awaiting payment'), hint: 'Held until paid or cancelled', to: '/admin/orders' })
    }

    if (hasPermission('tables')) {
        const waiting = customerRequests.length
        if (waiting > 0) items.push({ key: 'guests', tone: customerRequests.some((r) => r.isOverdue) ? 'red' : 'amber', title: plural(waiting, 'guest is waiting for service', 'guests are waiting for service'), hint: 'Send a waiter', to: '/admin/tables' })
    }

    if (hasFeature('advanceBookingTable') && hasPermission('reservation') && Array.isArray(reservations)) {
        const pending = reservations.filter((r) => r.status === 'Pending').length
        if (pending > 0) items.push({ key: 'bookings', tone: 'amber', title: plural(pending, 'booking needs a reply', 'bookings need a reply'), hint: 'Approve or decline', to: '/admin/bookings' })
    }

    if (hasFeature('inventory') && isManagerial && inventorySummary) {
        const out = Number(inventorySummary.outOfStock) || 0
        const low = Number(inventorySummary.lowStock) || 0
        if (out + low > 0) {
            const parts = []
            if (out) parts.push(`${out} out of stock`)
            if (low) parts.push(`${low} running low`)
            items.push({ key: 'stock', tone: out ? 'red' : 'amber', title: parts.join(', '), hint: 'Reorder soon', to: '/admin/inventory' })
        }
    }

    if (hasPermission('viewPayments') && isManagerial && refundsPending > 0) {
        items.push({ key: 'refunds', tone: 'amber', title: plural(refundsPending, 'refund request is pending', 'refund requests are pending'), hint: 'Approve or reject', to: '/admin/payments?section=refunds' })
    }

    if (isManagerial && openClosingYesterday) {
        items.push({ key: 'cash', tone: 'amber', title: "Yesterday's cash is not closed", hint: 'Count the drawer and close it', to: '/admin/accounts/cash-closing' })
    }

    const trial = trialBannerState(user)
    if (trial && (trial.readOnly || trial.days <= 7)) {
        items.push({ key: 'trial', tone: trial.tone === 'red' ? 'red' : 'amber', title: trial.readOnly ? 'Your trial has ended' : `Your trial: ${trial.label}`, hint: 'Choose a plan', to: '/admin/subscription' })
    }

    return items
}
