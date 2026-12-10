import React, { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { followupAPI } from '../../../utils/api'
import { useFollowupMode, isMock, isWhatsapp } from './followupStatus'

const SEND_ROWS = [
    ['eligible', 'Will be queued'],
    ['no_consent', 'Not opted in'],
    ['suppressed', 'Opted out (STOP)'],
    ['already_sent', 'Already sent this offer'],
    ['capped', 'Reached message limit'],
]
const REMIND_ROWS = [
    ['eligible', 'Will be queued'],
    ['no_consent', 'Not opted in'],
    ['suppressed', 'Opted out (STOP)'],
    ['no_voucher', 'No code yet'],
    ['voucher_closed', 'Code already used'],
    ['not_sent_yet', 'Not opened yet'],
    ['max_reminders', 'Reminder limit reached'],
    ['capped', 'Reached message limit'],
]

const errText = (err, fallback) => err?.response?.data?.message || fallback

function validity(o) {
    const f = o.validFrom || o.startsAt, t = o.validTo || o.endsAt
    const d = (v) => { const x = new Date(v); return Number.isNaN(x.getTime()) ? null : x.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) }
    if (f && t && d(f) && d(t)) return `valid ${d(f)} to ${d(t)}`
    if (t && d(t)) return `valid until ${d(t)}`
    return ''
}

export default function SendDrawer({ open, onClose, selection, count, onDone }) {
    const [offers, setOffers] = useState([])
    const [offersLoaded, setOffersLoaded] = useState(false)
    const [offerId, setOfferId] = useState('')
    const [mode, setMode] = useState('send')
    const modeNow = useFollowupMode()
    const test = isMock(modeNow)
    const auto = isWhatsapp(modeNow)
    const [preview, setPreview] = useState(null)
    const [loading, setLoading] = useState(false)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const [result, setResult] = useState(null)
    const reqId = useRef(0)

    useEffect(() => {
        if (!open) return
        let live = true
        setOfferId(''); setMode('send'); setPreview(null); setError(''); setResult(null); setOffersLoaded(false)
        followupAPI.listOffers({ status: 'active' })
            .then(res => { if (live) setOffers((res.data?.offers || res.data?.items || []).filter(o => !o.status || o.status === 'active')) })
            .catch(err => { if (live) { setOffers([]); setError(errText(err, 'Could not load offers.')) } })
            .finally(() => { if (live) setOffersLoaded(true) })
        return () => { live = false }
    }, [open])

    useEffect(() => {
        if (!open || !offerId) return
        const id = ++reqId.current
        setLoading(true); setPreview(null); setError('')
        const call = mode === 'remind' ? followupAPI.previewRemind : followupAPI.previewSend
        call(offerId, selection)
            .then(res => { if (id === reqId.current) setPreview(res.data?.counts || {}) })
            .catch(err => { if (id === reqId.current) setError(errText(err, 'Could not check this selection.')) })
            .finally(() => { if (id === reqId.current) setLoading(false) })
    }, [open, offerId, mode, selection])

    if (!open) return null

    const rows = mode === 'remind' ? REMIND_ROWS : SEND_ROWS
    const eligible = preview?.eligible || 0

    const confirm = async () => {
        setBusy(true); setError('')
        try {
            const call = mode === 'remind' ? followupAPI.remind : followupAPI.sendOffer
            const res = await call(offerId, selection)
            const d = res.data || {}
            setResult({ queued: d.queued ?? d.items?.length ?? 0 })
        } catch (err) {
            setError(errText(err, 'Could not queue the messages.'))
        } finally { setBusy(false) }
    }

    const finish = (goToLog) => onDone && onDone({ goToLog, sent: !!result })

    return (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/30" onMouseDown={e => { if (e.target === e.currentTarget) onClose?.() }}>
            <div role="dialog" aria-label="Send offer" className="w-full max-w-md bg-white h-full overflow-y-auto p-5 space-y-4">
                <div className="flex items-center justify-between">
                    <h2 className="text-[16px] font-bold text-[#3B2A1A]">{mode === 'remind' ? 'Send reminder' : 'Send offer'}</h2>
                    <button type="button" aria-label="Close" onClick={onClose}><X size={18} /></button>
                </div>
                <p className="text-[12px] text-[#8F6F50]">
                    {count} selected. Only customers who opted in can be sent offers. Customers who replied STOP are always skipped.
                </p>

                {auto && <p className="rounded-lg bg-green-50 text-green-800 text-[12px] px-3 py-2" data-testid="send-auto-note">Automatic WhatsApp: messages are sent from your own WhatsApp number and need an approved message. Each status (sent, delivered, read) comes from WhatsApp.</p>}
                {test && <p className="rounded-lg bg-amber-50 text-amber-800 text-[12px] px-3 py-2" data-testid="send-test-note">Test mode: nothing real is sent to anyone. Messages go to a test sender so you can try the flow.</p>}

                {error && <p role="alert" className="rounded-lg bg-white text-[#F04438] border border-[#F04438] text-[13px] px-3 py-2">{error}</p>}

                {result ? (
                    <div className="space-y-3" data-testid="send-result">
                        <p className="text-[14px] font-semibold text-green-700">{result.queued} {result.queued === 1 ? 'message is' : 'messages are'} {auto || test ? 'queued' : 'ready'} in the Send log</p>
                        {test
                            ? <p className="text-[12px] text-[#8F6F50]">Queued for test sending. Nothing real is sent. Check the Send log for the result.</p>
                            : auto
                            ? <p className="text-[12px] text-[#8F6F50]">Queued for automatic sending from your WhatsApp number. Check the Send log for each message status.</p>
                            : <p className="text-[12px] text-[#8F6F50]">Nothing has been sent yet. Open each one in the Send log, press send in WhatsApp, then mark it sent.</p>}
                        <div className="flex gap-2">
                            <button type="button" onClick={() => finish(true)} className="px-3 py-2 rounded-lg bg-[#FE8301] text-white text-[13px]">Go to Send log</button>
                            <button type="button" onClick={() => finish(false)} className="px-3 py-2 rounded-lg border border-[#E5E0D8] text-[13px]">Close</button>
                        </div>
                    </div>
                ) : (
                    <>
                        <div role="group" aria-label="Message type" className="flex gap-2">
                            {[['send', 'Send offer'], ['remind', 'Send reminder']].map(([id, label]) => (
                                <button key={id} type="button" aria-pressed={mode === id} onClick={() => setMode(id)}
                                    className={`px-3 py-1.5 rounded-full text-[12px] font-semibold border ${mode === id ? 'bg-white text-[#D96C00] border-[#D96C00]' : 'bg-white text-[#8F6F50] border-[#E5E0D8]'}`}>
                                    {label}
                                </button>
                            ))}
                        </div>

                        <fieldset className="space-y-2">
                            <legend className="text-[12px] font-semibold text-[#3B2A1A] mb-1">1. Choose an offer</legend>
                            {offersLoaded && offers.length === 0 && (
                                <p className="text-[13px] text-[#8F6F50]" data-testid="no-offers">
                                    <button type="button" onClick={() => onDone?.({ goToOffers: true })} className="underline">
                                        Create and activate an offer in the Offers tab
                                    </button>
                                </p>
                            )}
                            {offers.map(o => (
                                <label key={o._id || o.id} className="flex items-start gap-2 border border-[#E5E0D8] rounded-lg p-2 text-[13px]">
                                    <input type="radio" name="offer" value={o._id || o.id} checked={offerId === (o._id || o.id)} onChange={() => setOfferId(o._id || o.id)} />
                                    <span>
                                        <span className="font-semibold block">{o.title}</span>
                                        {validity(o) && <span className="text-[12px] text-[#8F6F50]">{validity(o)}</span>}
                                    </span>
                                </label>
                            ))}
                        </fieldset>

                        {offerId && (
                            <div className="space-y-2" data-testid="preview">
                                <h3 className="text-[12px] font-semibold text-[#3B2A1A]">2. Check who will get it</h3>
                                {loading && <p className="text-[13px] text-[#8F6F50]">Checking...</p>}
                                {preview && (
                                    <>
                                        {preview.offer_inactive > 0 && (
                                            <p className="rounded-lg bg-amber-50 text-amber-800 text-[13px] px-3 py-2">Offer not active</p>
                                        )}
                                        <ul className="text-[13px] divide-y divide-gray-100 border border-[#EFE9E0] rounded-lg">
                                            {rows.map(([k, label]) => (
                                                <li key={k} className="px-3 py-1.5" data-testid={`count-${k}`}>{label}: {preview[k] || 0}</li>
                                            ))}
                                        </ul>
                                    </>
                                )}
                                <button type="button" disabled={!preview || eligible === 0 || busy} onClick={confirm}
                                    className="w-full px-3 py-2 rounded-lg bg-[#FE8301] text-white text-[13px] disabled:opacity-40">
                                    {busy ? 'Queuing...' : test ? `Queue for test sending (${eligible})` : `Confirm and queue ${eligible}`}
                                </button>
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    )
}
