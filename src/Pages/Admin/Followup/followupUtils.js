// Pure helpers for the Customer Follow-up page.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
// Leap-year February so 29 Feb is selectable (no year is ever stored).
const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
export const daysInMonth = (m) => DAYS_IN_MONTH[(Number(m) || 1) - 1] || 31

export const FILTERS = [
    { id: 'all', label: 'All' },
    { id: 'optedIn', label: 'Opted in' },
    { id: 'birthdayThisMonth', label: 'Birthday this month' },
    { id: 'anniversaryThisMonth', label: 'Anniversary this month' },
    { id: 'lapsed', label: 'Lapsed' },
    { id: 'vip', label: 'VIP' },
]

export const SORTS = [
    { id: 'lastVisit', label: 'Last visit' },
    { id: 'name', label: 'Name' },
    { id: 'visits', label: 'Visits' },
    { id: 'spend', label: 'Spend' },
]

export const PAGE_LIMIT = 25

/** { month: 3, day: 14 } -> "14 Mar"; anything invalid -> "-". */
export function formatMonthDay(md) {
    if (!md || !md.month || !md.day || md.month < 1 || md.month > 12) return '-'
    return `${md.day} ${MONTHS[md.month - 1]}`
}

export const formatINR = (n) => `₹${(Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`

export function formatDate(iso) {
    if (!iso) return '-'
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return '-'
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

/** Badge the table shows. Suppressed shows as "Opted out" too. */
export function consentBadge(consent) {
    const s = consent?.status
    if (s === 'granted') return { label: 'Opted in', tone: 'green' }
    if (s === 'withdrawn' || s === 'suppressed') return { label: 'Opted out', tone: 'red' }
    return { label: 'Not asked', tone: 'gray' }
}

const SOURCE_LABELS = {
    signup: 'Customer signed up', profile: 'Customer profile', takeaway_checkout: 'Takeaway checkout',
    staff_entry: 'Entered by staff', stop_reply: 'Customer replied STOP', staff_removed: 'Staff recorded a stop request',
}
export const sourceLabel = (s) => SOURCE_LABELS[s] || s || '-'
export const actionLabel = (a) => (a === 'granted' ? 'Agreed' : a === 'withdrawn' ? 'Opted out' : a || '-')

/** Build the list query. Empty values are left out. */
export function buildListParams({ search, filter, lapsedDays, page, limit = PAGE_LIMIT, sort, order, unmask }) {
    const p = { page, limit, sort, order, filter }
    if (search && search.trim()) p.search = search.trim()
    if (filter === 'lapsed') p.lapsedDays = lapsedDays
    if (unmask) p.unmask = true
    return p
}

/** Complete { month, day } or null; a half-filled pair is invalid (returns undefined). */
export function completeMonthDay(v) {
    if (!v || (!v.month && !v.day)) return null
    if (!v.month || !v.day) return undefined
    return { month: Number(v.month), day: Number(v.day) }
}

/** Filename from a Content-Disposition header (falls back to a dated default). */
export function exportFilename(header) {
    const m = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(header || '')
    if (m) { try { return decodeURIComponent(m[1].trim()) } catch { return m[1].trim() } }
    return `customers-${new Date().toISOString().slice(0, 10)}.csv`
}

/** Save a blob as a file in the browser. */
export function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = filename
    document.body.appendChild(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 0)
}
