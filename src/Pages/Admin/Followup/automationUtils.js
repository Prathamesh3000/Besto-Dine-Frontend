// Pure helpers for the Automations tab (no React).
import { skipReasonText } from './followupStatus'

export const AUTOMATION_ORDER = ['birthday', 'anniversary', 'inactive', 'code_expiry', 'first_visit']

export const AUTOMATION_META = {
    birthday: { title: 'Birthday', description: "A message when it is a customer's birthday (or a few days before).", needsOffer: true },
    anniversary: { title: 'Anniversary', description: "A message when it is a customer's anniversary (or a few days before).", needsOffer: true },
    inactive: { title: 'Inactive customers', description: 'Win back customers who have not visited for a while.', needsOffer: true },
    code_expiry: { title: 'Code expiry', description: 'Remind customers whose offer code is about to expire.', needsOffer: false },
    first_visit: { title: 'First visit', description: 'Thank new customers and ask for a Google review.', needsOffer: false },
}

export const DEFAULT_PARAMS = {
    birthday: { daysBefore: 0 },
    anniversary: { daysBefore: 0 },
    inactive: { inactiveDays: 30, cooldownDays: 90 },
    code_expiry: { daysBefore: 2 },
    first_visit: { delayHours: 3, reviewUrl: '' },
}

// Plain-words names for the counters the server returns in preview.skipped and in the log reasons.
const REASON_WORDS = {
    noConsent: 'not opted in',
    suppressed: 'opted out (STOP)',
    alreadySent: 'already sent',
    capped: 'message limit reached',
    quietHours: 'outside sending hours (waits for the next window)',
}
export const reasonWords = (code) => REASON_WORDS[code]
    || REASON_WORDS[String(code).replace(/_([a-z])/g, (_, c) => c.toUpperCase())]
    || skipReasonText(code)

export function describeCounts(obj) {
    return Object.entries(obj || {})
        .filter(([, n]) => Number(n) > 0)
        .map(([code, n]) => `${n} ${reasonWords(code)}`)
}

export const isHttps = (v) => {
    try { return new URL(String(v || '').trim()).protocol === 'https:' } catch { return false }
}

const inRange = (v, lo, hi) => {
    const n = Number(v)
    return v !== '' && v != null && Number.isInteger(n) && n >= lo && n <= hi
}

// Returns { fieldName: message }. Empty object = valid.
export function validateAutomation(type, draft) {
    const e = {}
    const p = draft.params || {}
    if (AUTOMATION_META[type]?.needsOffer && !draft.offerId) e.offerId = 'Choose the offer this message carries.'
    if (type === 'birthday' || type === 'anniversary') {
        if (!inRange(p.daysBefore, 0, 7)) e.daysBefore = 'Choose between the day itself and 7 days before.'
    }
    if (type === 'code_expiry' && !inRange(p.daysBefore, 1, 7)) e.daysBefore = 'Enter 1 to 7 days.'
    if (type === 'inactive') {
        if (!inRange(p.inactiveDays, 14, 365)) e.inactiveDays = 'Enter 14 to 365 days.'
        if (!inRange(p.cooldownDays, 30, 365)) e.cooldownDays = 'Enter 30 to 365 days.'
    }
    if (type === 'first_visit') {
        if (!inRange(p.delayHours, 1, 72)) e.delayHours = 'Enter 1 to 72 hours.'
        if (!String(p.reviewUrl || '').trim()) e.reviewUrl = 'Add your Google review link.'
        else if (!isHttps(p.reviewUrl)) e.reviewUrl = 'The review link must start with https://'
    }
    return e
}

export function buildPayload(type, draft) {
    const p = draft.params || {}
    const num = (v) => Number(v)
    let params
    if (type === 'birthday' || type === 'anniversary' || type === 'code_expiry') params = { daysBefore: num(p.daysBefore) }
    else if (type === 'inactive') params = { inactiveDays: num(p.inactiveDays), cooldownDays: num(p.cooldownDays) }
    else params = { delayHours: num(p.delayHours), reviewUrl: String(p.reviewUrl || '').trim() }
    const body = { enabled: !!draft.enabled, params }
    if (AUTOMATION_META[type]?.needsOffer) body.offerId = draft.offerId || null
    return body
}

export const toDraft = (a) => ({
    enabled: !!a.enabled,
    offerId: a.offerId || '',
    params: { ...DEFAULT_PARAMS[a.type], ...(a.params || {}) },
})

export const fmtWhen = (v) => {
    if (!v) return ''
    const d = new Date(v)
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export const automationLabel = (type) => AUTOMATION_META[type]?.title || String(type)

export function friendlyAutomationError(err) {
    const d = err?.response?.data
    if (d?.code === 'AUTOMATION_INVALID' && d.message) return d.message
    return d?.message || 'Something went wrong. Please try again.'
}
