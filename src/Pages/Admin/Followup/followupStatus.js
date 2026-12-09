import { useEffect, useState } from 'react'
import { followupAPI } from '../../../utils/api'

// Sending mode of the restaurant: 'whatsapp_link' (owner taps send) or 'mock' (test provider, nothing real is sent).
export const MODE_EVENT = 'followup-mode-changed'
export const isMock = (m) => m === 'mock'
export const isWhatsapp = (m) => m === 'whatsapp'

export function useFollowupMode() {
    const [mode, setMode] = useState('whatsapp_link')
    useEffect(() => {
        let live = true
        const load = () => {
            try {
                const p = followupAPI.getConfig?.()
                p?.then?.(r => { if (live) { const m = r?.data?.config?.mode; setMode(isMock(m) ? 'mock' : isWhatsapp(m) ? 'whatsapp' : 'whatsapp_link') } })?.catch?.(() => {})
            } catch { /* mode stays at the default */ }
        }
        load()
        window.addEventListener(MODE_EVENT, load)
        return () => { live = false; window.removeEventListener(MODE_EVENT, load) }
    }, [])
    return mode
}

export const STATUS_TONE = {
    pending: 'bg-blue-50 text-blue-700', claimed: 'bg-blue-50 text-blue-700', ready: 'bg-blue-50 text-blue-700',
    opened: 'bg-amber-50 text-amber-700', sent: 'bg-green-50 text-green-700',
    delivered: 'bg-green-50 text-green-700', read: 'bg-emerald-50 text-emerald-800',
    cancelled: 'bg-gray-100 text-gray-600', skipped: 'bg-gray-100 text-gray-600', failed: 'bg-red-50 text-red-700',
}

export const rowIsMock = (r) => r?.channel === 'mock'
// Real WhatsApp (the restaurant's own Business account): statuses come from Meta's receipts.
export const rowIsWhatsapp = (r) => r?.channel === 'whatsapp'
// Rows handled by a sender (test or real): no Open WhatsApp / Mark sent.
export const rowIsAutomatic = (r) => rowIsMock(r) || rowIsWhatsapp(r)

export function statusLabel(r) {
    switch (r?.status) {
        case 'pending': case 'ready': return 'Queued'
        case 'claimed': return 'Sending'
        case 'opened': return 'Opened'
        case 'sent': return rowIsMock(r) ? 'Sent (test)' : rowIsWhatsapp(r) ? 'Sent' : 'Marked sent'
        // Receipts exist only for real WhatsApp rows; any other channel never shows them as such.
        case 'delivered': return rowIsWhatsapp(r) ? 'Delivered' : 'Sent'
        case 'read': return rowIsWhatsapp(r) ? 'Read' : 'Sent'
        case 'failed': return 'Failed'
        case 'skipped': return 'Skipped'
        case 'cancelled': return 'Cancelled'
        default: return r?.status || '-'
    }
}

const SKIP_TEXT = {
    QUOTA_EXHAUSTED: 'Your monthly message quota is used up',
    QUOTA_NOT_INCLUDED: 'Your plan does not include provider messages',
    NO_CONSENT: 'This customer has not agreed to receive offers',
    SUPPRESSED: 'This customer opted out (STOP)',
    QUIET_HOURS: 'Outside the allowed sending hours',
    DAILY_CAP: 'The daily message limit was reached',
    CONTACT_CAP_DAY: 'This customer already got a message today',
    CONTACT_CAP_MONTH: 'This customer reached the monthly message limit',
    OFFER_INACTIVE: 'The offer is not active any more',
    VOUCHER_CLOSED: 'The code was already used',
}
export const skipReasonText = (code) => {
    if (!code) return ''
    return SKIP_TEXT[code] || String(code).toLowerCase().replace(/_/g, ' ').replace(/^./, c => c.toUpperCase())
}

const fmtTime = (v) => {
    const d = new Date(v)
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

// Extra line under the status chip: retry, attempts or the skip reason.
export function statusDetail(r, now = Date.now()) {
    if (r?.status === 'skipped' && r.skipReason) return skipReasonText(r.skipReason)
    if (r?.status === 'pending' && r.attempts > 0 && r.nextAttemptAt && new Date(r.nextAttemptAt).getTime() > now) {
        return `Retrying ${fmtTime(r.nextAttemptAt)} (attempt ${r.attempts})`
    }
    if (r?.status === 'failed' && rowIsWhatsapp(r)) {
        const why = r.lastError || (r.errorCode ? `WhatsApp error ${r.errorCode}` : '')
        const tries = r.attempts > 1 ? `After ${r.attempts} attempts` : ''
        return [why, tries].filter(Boolean).join('. ')
    }
    if (r?.status === 'failed') return r.attempts > 0 ? `After ${r.attempts} ${r.attempts === 1 ? 'attempt' : 'attempts'}` : ''
    return ''
}

// A template row carries its WhatsApp approval state either nested (meta) or flat.
export const templateMeta = (t) => ({ metaStatus: 'none', metaReason: '', ...(t || {}), ...(t?.meta || {}) })
