import React, { useCallback, useEffect, useRef, useState } from 'react'
import { followupAPI } from '../../../utils/api'
import { useFollowupMode, STATUS_TONE, statusLabel, statusDetail, rowIsMock, rowIsWhatsapp, rowIsAutomatic } from './followupStatus'

const PAGE = 25
const STATUSES = [
    ['pending', 'Queued for test sending'], ['ready', 'Queued'], ['claimed', 'Sending'], ['opened', 'Opened'],
    ['sent', 'Sent or marked sent'], ['delivered', 'Delivered'], ['read', 'Read'], ['cancelled', 'Cancelled'], ['skipped', 'Skipped'], ['failed', 'Failed'],
]

const FRIENDLY = {
    DAILY_CAP: 'The daily limit for opened links is reached. Try again tomorrow.',
    CONTACT_CAP_DAY: 'This customer already got a message today.',
    CONTACT_CAP_MONTH: 'This customer reached the monthly message limit.',
    NO_CONSENT: 'This customer has not agreed to receive offers',
    NOT_CANCELLED: 'This message is not cancelled any more.',
    SUPPRESSED: 'This customer opted out',
    OFFER_INACTIVE: 'This offer is not active any more',
    VOUCHER_CLOSED: 'This code was already used',
    FOLLOWUP_UNAVAILABLE: 'Customer Follow-up is not available right now.',
}

function friendlyError(err) {
    const d = err?.response?.data
    if (!d) return 'Something went wrong. Please try again.'
    if (d.code === 'OUTSIDE_QUIET_HOURS') {
        const when = d.opensAtLabel || (d.nextOpenAt ? new Date(d.nextOpenAt).toLocaleString('en-IN') : '')
        return when ? `Messages can go out from ${when}` : 'Messages can only go out between 09:00 and 21:00.'
    }
    return FRIENDLY[d.code] || d.message || 'Something went wrong. Please try again.'
}

const fmt = (v) => {
    if (!v) return '-'
    const d = new Date(v)
    return Number.isNaN(d.getTime()) ? '-' : d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}
const AUTO_LABELS = { birthday: 'Birthday', anniversary: 'Anniversary', inactive: 'Inactive customers', code_expiry: 'Code expiry', first_visit: 'First visit' }
const autoName = (r) => AUTO_LABELS[r.automationType] || 'Automation'
const kindLabel = (r) => (r.kind === 'automation' ? `Automation: ${autoName(r)}` : r.kind === 'reminder' ? `Reminder ${r.reminderNumber || 1}` : 'Offer')

// The server's label may already carry the time zone ('09:00 (Asia/Kolkata)'); add it only when missing.
const withZone = (label, tz) => (tz && !String(label).includes(tz) ? `${label} (${tz})` : String(label))

export default function LogTab() {
    const mode = useFollowupMode()
    const [status, setStatus] = useState('')
    const [offerId, setOfferId] = useState('')
    const [kind, setKind] = useState('')
    const [page, setPage] = useState(1)
    const [data, setData] = useState({ items: [], total: 0 })
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [notice, setNotice] = useState('')
    const [toast, setToast] = useState('')
    const [busyId, setBusyId] = useState(null)
    const [offers, setOffers] = useState([])
    const [win, setWin] = useState(null)
    const [usage, setUsage] = useState(null)
    const [tick, setTick] = useState(0)
    const reqId = useRef(0)

    const loadStrip = useCallback(() => {
        followupAPI.getConfig().then(r => {
            setWin(r.data?.window || null)
            if (r.data?.usage) setUsage(u => u || r.data.usage)
        }).catch(() => {})
        followupAPI.usage().then(r => { if (r.data?.usage) setUsage(r.data.usage) }).catch(() => {})
    }, [])

    useEffect(() => {
        loadStrip()
        followupAPI.listOffers({}).then(r => setOffers(r.data?.offers || r.data?.items || [])).catch(() => {})
    }, [loadStrip])

    useEffect(() => {
        const id = ++reqId.current
        setLoading(true)
        const params = { page, limit: PAGE }
        if (status) params.status = status
        if (offerId) params.offerId = offerId
        if (kind) params.kind = kind
        followupAPI.listOutbox(params)
            .then(res => { if (id === reqId.current) { setData({ items: res.data?.items || [], total: res.data?.total || 0 }); setError('') } })
            .catch(err => { if (id === reqId.current) setError(err.response?.data?.message || 'Could not load the send log.') })
            .finally(() => { if (id === reqId.current) setLoading(false) })
    }, [status, offerId, kind, page, tick])

    const patchRow = (id, item, fallbackStatus) => setData(d => ({
        ...d, items: d.items.map(r => (r.id === id ? { ...r, ...(item || { status: fallbackStatus }) } : r)),
    }))

    const run = async (row, fn, onOk) => {
        setBusyId(row.id); setNotice(''); setToast('')
        try {
            const res = await fn(row.id)
            onOk(res.data || {})
        } catch (err) {
            setNotice(friendlyError(err))
            setTick(t => t + 1)
        } finally {
            setBusyId(null)
            loadStrip()
        }
    }

    const openWa = (row) => run(row, followupAPI.openLink, (d) => {
        if (d.url) window.open(d.url, '_blank', 'noopener,noreferrer')
        patchRow(row.id, d.item, 'opened')
    })
    const markSent = (row) => run(row, followupAPI.markSent, (d) => patchRow(row.id, d.item, 'sent'))
    const cancel = (row) => {
        if (!window.confirm('Cancel this message? It will not be sent.')) return
        run(row, followupAPI.cancelOutbox, (d) => patchRow(row.id, d.item, 'cancelled'))
    }

    const requeue = (row) => {
        if (!window.confirm('This puts the message back in the queue with the same code. We check again that the customer still agrees to receive offers.')) return
        run(row, followupAPI.requeueOutbox, (d) => { patchRow(row.id, d.item, 'ready'); setToast('Back in the queue') })
    }

    const totalPages = Math.max(1, Math.ceil(data.total / PAGE))
    const sel = 'border border-[#E5E0D8] rounded-lg px-2 py-2 text-[12px]'

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap gap-4 rounded-[20px] border border-[#EFE9E0] bg-white px-4 py-3 text-[13px]" data-testid="usage-strip">
                {win && (win.open
                    ? <span className="text-green-700 font-semibold">Messages can go out now</span>
                    : <span className="text-amber-700 font-semibold">Opens at {withZone(win.opensAtLabel || fmt(win.nextOpenAt), win.timezone)}</span>)}
                {usage && <span>Opened today: {usage.waLinkOpened ?? 0} of {usage.dailyCap ?? 0}</span>}
            </div>

            <div className="rounded-lg bg-white border border-[#2E90FA] px-3 py-2 text-[13px] text-[#3B2A1A]">
                {mode === 'mock'
                    ? 'Test mode: messages are queued and processed by a test sender. Nothing is sent to anyone.'
                    : mode === 'whatsapp'
                        ? 'WhatsApp is on: messages go out automatically from your own WhatsApp number. Each status below comes from WhatsApp.'
                        : 'Opening a link does not send anything. Press send in WhatsApp, then mark it sent here.'}
            </div>

            <div className="flex flex-wrap gap-2">
                <select aria-label="Status" className={sel} value={status} onChange={e => { setStatus(e.target.value); setPage(1) }}>
                    <option value="">All statuses</option>
                    {STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
                <select aria-label="Offer" className={sel} value={offerId} onChange={e => { setOfferId(e.target.value); setPage(1) }}>
                    <option value="">All offers</option>
                    {offers.map(o => <option key={o._id || o.id} value={o._id || o.id}>{o.title}</option>)}
                </select>
                <select aria-label="Kind" className={sel} value={kind} onChange={e => { setKind(e.target.value); setPage(1) }}>
                    <option value="">Offers and reminders</option>
                    <option value="send">Offer</option>
                    <option value="reminder">Reminder</option>
                </select>
            </div>

            {notice && <p role="alert" className="rounded-lg bg-amber-50 text-amber-800 text-[13px] px-3 py-2">{notice}</p>}
            {toast && <p role="status" className="rounded-lg bg-green-50 text-green-800 text-[13px] px-3 py-2">{toast}</p>}
            {error && <p role="alert" className="text-red-600 text-[13px]">{error}</p>}

            <div className="overflow-x-auto border border-[#EFE9E0] rounded-[20px] bg-white">
                <table className="w-full text-[13px]">
                    <thead className="bg-white text-left text-[12px] text-[#8F6F50]">
                        <tr>
                            <th className="p-3">Customer</th><th className="p-3">Phone</th><th className="p-3">Offer</th>
                            <th className="p-3">Type</th><th className="p-3">Channel</th><th className="p-3">Status</th><th className="p-3">Created</th>
                            <th className="p-3">Opened</th><th className="p-3">Marked sent</th><th className="p-3">Last status</th><th className="p-3">Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {!loading && data.items.length === 0 && (
                            <tr><td colSpan={11} className="p-6 text-center text-[#8F6F50]">No messages yet.</td></tr>
                        )}
                        {data.items.map(r => (
                            <tr key={r.id} className="border-t border-[#EFE9E0]" data-testid={`row-${r.id}`}>
                                <td className="p-3 font-semibold">{r.name || 'Guest'}</td>
                                <td className="p-3 whitespace-nowrap">{r.phone}</td>
                                <td className="p-3">{r.offerTitle || (r.kind === 'automation' ? autoName(r) : '')}</td>
                                <td className="p-3 whitespace-nowrap">{kindLabel(r)}</td>
                                <td className="p-3 whitespace-nowrap" data-testid={`channel-${r.id}`}>{rowIsMock(r) ? 'Test' : rowIsWhatsapp(r) ? 'WhatsApp' : 'WhatsApp link'}</td>
                                <td className="p-3">
                                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${STATUS_TONE[r.status] || STATUS_TONE.cancelled}`} data-testid={`status-${r.id}`}>
                                        {statusLabel(r)}
                                    </span>
                                    {statusDetail(r) && <span className="block text-[11px] text-[#8F6F50] mt-1" data-testid={`detail-${r.id}`}>{statusDetail(r)}</span>}
                                </td>
                                <td className="p-3 whitespace-nowrap">{fmt(r.createdAt)}</td>
                                <td className="p-3 whitespace-nowrap">{fmt(r.openedAt)}</td>
                                <td className="p-3 whitespace-nowrap">{fmt(r.sentAt)}</td>
                                <td className="p-3 whitespace-nowrap" data-testid={`laststatus-${r.id}`}>{rowIsWhatsapp(r) ? fmt(r.providerStatusAt) : '-'}</td>
                                <td className="p-3">
                                    <span className="inline-flex gap-2">
                                        {!rowIsAutomatic(r) && (r.status === 'ready' || r.status === 'opened') && (
                                            <button type="button" disabled={busyId === r.id} onClick={() => openWa(r)} className="underline font-semibold">Open WhatsApp</button>
                                        )}
                                        {!rowIsAutomatic(r) && r.status === 'opened' && (
                                            <button type="button" disabled={busyId === r.id} onClick={() => markSent(r)} className="underline font-semibold">Mark sent</button>
                                        )}
                                        {(r.status === 'pending' || r.status === 'ready' || r.status === 'opened') && (
                                            <button type="button" disabled={busyId === r.id} onClick={() => cancel(r)} className="underline text-red-600">Cancel</button>
                                        )}
                                        {r.status === 'cancelled' && (
                                            <button type="button" disabled={busyId === r.id} aria-label={`Re-queue message to ${r.name || 'Guest'}`} onClick={() => requeue(r)} className="underline font-semibold">Re-queue</button>
                                        )}
                                    </span>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            <div className="flex items-center justify-between text-[12px] text-[#8F6F50]">
                <span>{data.total} messages</span>
                <div className="flex items-center gap-2">
                    <button type="button" disabled={page <= 1} onClick={() => setPage(p => p - 1)} className="px-3 py-1.5 border border-[#E5E0D8] rounded-lg disabled:opacity-40">Previous</button>
                    <span>Page {page} of {totalPages}</span>
                    <button type="button" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)} className="px-3 py-1.5 border border-[#E5E0D8] rounded-lg disabled:opacity-40">Next</button>
                </div>
            </div>
        </div>
    )
}
