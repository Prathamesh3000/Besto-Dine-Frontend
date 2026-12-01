// Pure helpers for the Offers and Settings tabs.
export const OCCASIONS = [
    { id: 'birthday', label: 'Birthday' },
    { id: 'anniversary', label: 'Anniversary' },
    { id: 'general', label: 'General' },
    { id: 'winback', label: 'Win-back' },
]
export const occasionLabel = (o) => (OCCASIONS.find(x => x.id === o) || { label: o || '-' }).label

export const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]

export const STATE_INFO = {
    live: { label: 'Live', tone: 'bg-green-50 text-green-700' },
    upcoming: { label: 'Starts soon', tone: 'bg-blue-50 text-blue-700' },
    expired: { label: 'Expired', tone: 'bg-gray-100 text-gray-600' },
    paused: { label: 'Paused', tone: 'bg-amber-50 text-amber-700' },
    draft: { label: 'Draft', tone: 'bg-gray-100 text-gray-700' },
    archived: { label: 'Archived', tone: 'bg-gray-100 text-gray-500' },
}
export const stateInfo = (s) => STATE_INFO[s] || { label: s || '-', tone: 'bg-gray-100 text-gray-600' }

export const STATUS_FILTERS = [
    { id: '', label: 'All' },
    { id: 'active', label: 'Active' },
    { id: 'draft', label: 'Draft' },
    { id: 'paused', label: 'Paused' },
    { id: 'archived', label: 'Archived' },
]

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** 'YYYY-MM-DD' -> { y, m, d } or null (no timezone shifting). */
function parts(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '')
    return m ? { y: +m[1], m: +m[2], d: +m[3] } : null
}
/** '2026-12-01','2026-12-31' -> '1 Dec to 31 Dec 2026'. */
export function formatValidity(from, to) {
    const a = parts(from), b = parts(to)
    if (!a || !b) return '-'
    const left = a.y === b.y ? `${a.d} ${MON[a.m - 1]}` : `${a.d} ${MON[a.m - 1]} ${a.y}`
    return `${left} to ${b.d} ${MON[b.m - 1]} ${b.y}`
}

/** terms -> 'min 2 guests, Fri to Sun'. */
export function termsSummary(terms) {
    const t = terms || {}
    const out = []
    if (t.minGuests > 0) out.push(`min ${t.minGuests} guest${t.minGuests === 1 ? '' : 's'}`)
    const days = [...new Set(t.daysOfWeek || [])].filter(d => d >= 0 && d <= 6)
    if (days.length && days.length < 7) {
        const ordered = DAY_ORDER.filter(d => days.includes(d))
        const idx = ordered.map(d => DAY_ORDER.indexOf(d))
        const contiguous = idx.length > 2 && idx.every((v, i) => i === 0 || v === idx[i - 1] + 1)
        out.push(contiguous ? `${DAY_NAMES[ordered[0]]} to ${DAY_NAMES[ordered.at(-1)]}` : ordered.map(d => DAY_NAMES[d]).join(', '))
    }
    if (t.note) out.push(t.note)
    return out.length ? out.join(', ') : 'No special terms'
}

export const todayISO = () => {
    const d = new Date()
    const p = (n) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** Client validation mirroring the server. Returns { field: message }. */
export function validateOffer(f, { isNew, today = todayISO() } = {}) {
    const e = {}
    if (!f.title.trim()) e.title = 'Enter a title for the offer.'
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f.validFrom || '')) e.validFrom = 'Pick the first day of the offer.'
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f.validTo || '')) e.validTo = 'Pick the last day of the offer.'
    if (!e.validFrom && !e.validTo && f.validTo < f.validFrom) e.validTo = 'The last day must be on or after the first day.'
    if (isNew && !e.validTo && f.validTo < today) e.validTo = 'The offer cannot end in the past.'
    if (isNew && !e.validFrom && f.validFrom < today) e.validFrom = 'The first day cannot be in the past.'
    const mg = Number(f.minGuests)
    if (f.minGuests !== '' && (!Number.isInteger(mg) || mg < 0 || mg > 500)) e.minGuests = 'Minimum guests must be a whole number from 0 to 500.'
    return e
}

export function buildOfferPayload(f) {
    return {
        title: f.title.trim(),
        description: f.description.trim(),
        occasion: f.occasion,
        validFrom: f.validFrom,
        validTo: f.validTo,
        terms: {
            minGuests: f.minGuests === '' ? 0 : Number(f.minGuests),
            daysOfWeek: [...f.daysOfWeek].sort((a, b) => a - b),
            note: f.note.trim(),
        },
    }
}

export function offerToForm(o) {
    const t = o?.terms || {}
    return {
        title: o?.title || '', description: o?.description || '', occasion: o?.occasion || 'general',
        validFrom: (o?.validFrom || '').slice(0, 10), validTo: (o?.validTo || '').slice(0, 10),
        minGuests: String(t.minGuests ?? 0), daysOfWeek: [...(t.daysOfWeek || [])], note: t.note || '',
    }
}

export const PLACEHOLDERS = ['name', 'offer', 'code', 'valid_till', 'restaurant']

// Quiet hours may be narrowed but never widened beyond these.
export const QUIET_MIN = '09:00'
export const QUIET_MAX = '21:00'
export const timeInRange = (t) => /^\d{2}:\d{2}$/.test(t || '') && t >= QUIET_MIN && t <= QUIET_MAX
