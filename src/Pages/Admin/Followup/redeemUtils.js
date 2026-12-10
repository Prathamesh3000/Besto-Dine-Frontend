// Pure helpers for the Redeem tab (counter code lookup).
export const normalizeCode = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)
export const formatCode = (v) => {
    const c = normalizeCode(v)
    return c.length > 4 ? `${c.slice(0, 4)}-${c.slice(4)}` : c
}

export const STATES = {
    redeemable: { label: 'Ready to redeem', tone: 'bg-green-50 text-green-700 border-green-200' },
    redeemed: { label: 'Already redeemed', tone: 'bg-gray-100 text-gray-700 border-gray-200' },
    expired: { label: 'Expired', tone: 'bg-red-50 text-red-700 border-red-200' },
    not_started: { label: 'Not started yet', tone: 'bg-amber-50 text-amber-700 border-amber-200' },
    offer_paused: { label: 'Offer paused', tone: 'bg-amber-50 text-amber-700 border-amber-200' },
    offer_archived: { label: 'Offer archived', tone: 'bg-gray-100 text-gray-700 border-gray-200' },
    offer_draft: { label: 'Offer not active yet (draft)', tone: 'bg-amber-50 text-amber-700 border-amber-200' },
    wrong_day: { label: 'Not valid today', tone: 'bg-amber-50 text-amber-700 border-amber-200' },
    void: { label: 'Cancelled code', tone: 'bg-red-50 text-red-700 border-red-200' },
}
export const stateInfo = (s) => STATES[s] || { label: 'Cannot be redeemed', tone: 'bg-gray-100 text-gray-700 border-gray-200' }

export const ERROR_MESSAGES = {
    VOUCHER_NOT_FOUND: 'We could not find that code. Check it and try again.',
    ALREADY_REDEEMED: 'Someone else already redeemed this code.',
    MIN_GUESTS: 'There are not enough guests for this offer.',
    WRONG_DAY: 'This offer is not valid today.',
    OFFER_EXPIRED: 'This offer has expired.',
    OFFER_PAUSED: 'This offer is paused right now.',
    OFFER_ARCHIVED: 'This offer has been archived.',
    OFFER_DRAFT: 'This offer is not active yet.',
    OFFER_NOT_STARTED: 'This offer has not started yet.',
    VOUCHER_VOID: 'This code was cancelled.',
    INVALID_GUESTS: 'Enter a whole number of guests between 1 and 500.',
    INVALID_NOTE: 'The note is too long. Use 120 characters or fewer.',
    PHONE_CHECK_REQUIRED: 'Ask the customer for the last 4 digits of their mobile number.',
    INVALID_PHONE_CHECK: 'Enter exactly 4 digits.',
    PHONE_MISMATCH: 'Those digits do not match this customer. This offer is only for the customer it was sent to.',
}
export const GENERIC_ERROR = 'Something went wrong. Please try again.'

export function errorMessage(err) {
    const d = err?.response?.data
    if (!d) return GENERIC_ERROR
    if (d.code === 'LOOKUP_RATE_LIMITED') return rateLimitMessage(d.retryAfterSeconds)
    return ERROR_MESSAGES[d.code] || d.message || GENERIC_ERROR
}

export function rateLimitMessage(sec) {
    const m = Math.max(1, Math.ceil((Number(sec) || 60) / 60))
    return `Too many attempts. Try again in ${m} ${m === 1 ? 'minute' : 'minutes'}.`
}

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MON_FIRST = [1, 2, 3, 4, 5, 6, 0]

/** [5,6,0] -> "Fri to Sun"; [1,3] -> "Mon, Wed"; all seven or none -> "". */
export function daysLabel(days) {
    const set = new Set((days || []).map(Number).filter(d => d >= 0 && d <= 6))
    if (!set.size || set.size === 7) return ''
    const runs = []
    MON_FIRST.forEach(d => {
        if (!set.has(d)) return
        const last = runs[runs.length - 1]
        if (last && MON_FIRST.indexOf(last[last.length - 1]) === MON_FIRST.indexOf(d) - 1) last.push(d)
        else runs.push([d])
    })
    return runs.map(r => (r.length >= 3 ? `${DAY[r[0]]} to ${DAY[r[r.length - 1]]}` : r.map(d => DAY[d]).join(', '))).join(', ')
}

const dm = (d, withYear) => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) })
/** '1 Dec to 31 Dec 2026' */
export function validityLabel(from, to) {
    const a = from ? new Date(from) : null
    const b = to ? new Date(to) : null
    const okA = a && !Number.isNaN(a.getTime())
    const okB = b && !Number.isNaN(b.getTime())
    if (okA && okB) return `${dm(a, a.getFullYear() !== b.getFullYear())} to ${dm(b, true)}`
    if (okB) return `Until ${dm(b, true)}`
    if (okA) return `From ${dm(a, true)}`
    return ''
}

export function termsLabels(terms) {
    const out = []
    if (terms?.minGuests > 1) out.push(`minimum ${terms.minGuests} guests`)
    const d = daysLabel(terms?.daysOfWeek)
    if (d) out.push(d)
    if (terms?.note) out.push(terms.note)
    return out
}

export const whenLabel = (v) => {
    const d = v ? new Date(v) : null
    return d && !Number.isNaN(d.getTime())
        ? d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''
}

export const firstName = (n) => String(n || '').trim().split(/\s+/)[0] || ''

/** Who may use the counter redeem screen: admins always; managers with `followup` (or the redeem key);
 *  waiters and captains only with the per-staff `followupRedeem` permission. Backend enforces the same. */
export function canRedeemAtCounter(user, hasPermission) {
    const role = user?.role
    if (role === 'admin') return true
    if (role === 'manager') return !!(hasPermission?.('followup') || hasPermission?.('followupRedeem'))
    if (role === 'waiter' || role === 'captain') return !!hasPermission?.('followupRedeem')
    return false
}
