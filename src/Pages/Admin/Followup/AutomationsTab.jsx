import React, { useCallback, useEffect, useState } from 'react'
import { followupAPI } from '../../../utils/api'
import {
    AUTOMATION_ORDER, AUTOMATION_META, toDraft, validateAutomation, buildPayload,
    describeCounts, fmtWhen, automationLabel, friendlyAutomationError,
} from './automationUtils'

const LOG_PAGE = 10
const templateLabel = (k) => String(k || '').replace(/[_-]+/g, ' ').replace(/^./, c => c.toUpperCase())
const inputCls = 'border border-[#E5E0D8] rounded-lg px-3 py-1.5 text-[13px] w-full'

function Field({ label, error, children, id }) {
    return (
        <div>
            <label htmlFor={id} className="block text-[12px] font-semibold text-[#8F6F50] mb-1">{label}</label>
            {children}
            {error && <p className="text-[12px] text-red-600 mt-1" role="alert">{error}</p>}
        </div>
    )
}

function AutomationCard({ automation, offers, onNavigate, onSaved }) {
    const { type } = automation
    const meta = AUTOMATION_META[type]
    const [draft, setDraft] = useState(() => toDraft(automation))
    const [serverError, setServerError] = useState('')
    const [saved, setSaved] = useState(false)
    const [busy, setBusy] = useState(false)
    const [preview, setPreview] = useState(null)
    const [previewBusy, setPreviewBusy] = useState(false)
    const [touched, setTouched] = useState(false)

    const errors = validateAutomation(type, draft)
    const missing = Object.keys(errors).length > 0
    const setParam = (k, v) => { setDraft(d => ({ ...d, params: { ...d.params, [k]: v } })); setSaved(false); setPreview(null) }
    const setField = (k, v) => { setDraft(d => ({ ...d, [k]: v })); setSaved(false); setPreview(null) }
    const show = (k) => (touched ? errors[k] : undefined)
    const id = (k) => `auto-${type}-${k}`
    const switchBlocked = missing && !draft.enabled

    const save = async () => {
        setTouched(true); setServerError(''); setSaved(false)
        if (missing) return
        setBusy(true)
        try {
            const res = await followupAPI.saveAutomation(type, buildPayload(type, draft))
            const a = res.data?.automation
            if (a) { setDraft(toDraft({ ...automation, ...a, type })); onSaved(a) }
            setSaved(true)
        } catch (err) {
            setServerError(friendlyAutomationError(err))
        } finally { setBusy(false) }
    }

    const runPreview = async () => {
        setServerError(''); setPreviewBusy(true)
        try {
            const res = await followupAPI.previewAutomation(type)
            setPreview(res.data || {})
        } catch (err) {
            setPreview(null); setServerError(friendlyAutomationError(err))
        } finally { setPreviewBusy(false) }
    }

    const activeOffers = offers
    const lr = automation.lastRun

    return (
        <section className="rounded-[20px] border border-[#E5E0D8] bg-white p-4" data-testid={`card-${type}`} aria-label={meta.title}>
            <div className="flex items-start justify-between gap-3">
                <div>
                    <h3 className="text-[15px] font-bold text-[#3B2A1A]">{meta.title}</h3>
                    <p className="text-[13px] text-[#8F6F50]">{meta.description}</p>
                </div>
                <button type="button" role="switch" aria-checked={draft.enabled} aria-label={`${meta.title} automation`}
                    disabled={switchBlocked} onClick={() => { setField('enabled', !draft.enabled) }}
                    data-testid={`switch-${type}`}
                    className={`shrink-0 w-11 h-6 rounded-full relative transition ${draft.enabled ? 'bg-green-600' : 'bg-gray-300'} ${switchBlocked ? 'opacity-50 cursor-not-allowed' : ''}`}>
                    <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all ${draft.enabled ? 'left-[22px]' : 'left-0.5'}`} />
                </button>
            </div>
            {switchBlocked && (
                <p className="text-[12px] text-amber-700 mt-2" data-testid={`blocked-${type}`}>
                    Fill in the required settings below to turn this on: {Object.values(errors).join(' ')}
                </p>
            )}

            <div className="grid gap-3 sm:grid-cols-2 mt-3">
                {meta.needsOffer && (
                    <Field label="Offer" id={id('offer')} error={show('offerId')}>
                        {activeOffers.length === 0 ? (
                            <p className="text-[13px] text-[#8F6F50]" data-testid={`no-offers-${type}`}>
                                Create an offer first.{' '}
                                <button type="button" className="underline font-semibold" onClick={() => onNavigate?.('offers')}>Go to Offers</button>
                            </p>
                        ) : (
                            <select id={id('offer')} className={inputCls} value={draft.offerId} onChange={e => setField('offerId', e.target.value)}>
                                <option value="">Choose an offer</option>
                                {activeOffers.map(o => <option key={o._id || o.id} value={o._id || o.id}>{o.title}</option>)}
                            </select>
                        )}
                    </Field>
                )}
                {(type === 'birthday' || type === 'anniversary') && (
                    <Field label="Send" id={id('days')} error={show('daysBefore')}>
                        <select id={id('days')} className={inputCls} value={draft.params.daysBefore} onChange={e => setParam('daysBefore', e.target.value)}>
                            {[0, 1, 2, 3, 4, 5, 6, 7].map(n => <option key={n} value={n}>{n === 0 ? 'on the day' : `${n} ${n === 1 ? 'day' : 'days'} before`}</option>)}
                        </select>
                    </Field>
                )}
                {type === 'inactive' && (<>
                    <Field label="Not visited for (days)" id={id('inactive')} error={show('inactiveDays')}>
                        <input id={id('inactive')} type="number" min={14} max={365} className={inputCls} value={draft.params.inactiveDays} onChange={e => setParam('inactiveDays', e.target.value)} />
                    </Field>
                    <Field label="Do not message the same customer again for (days)" id={id('cooldown')} error={show('cooldownDays')}>
                        <input id={id('cooldown')} type="number" min={30} max={365} className={inputCls} value={draft.params.cooldownDays} onChange={e => setParam('cooldownDays', e.target.value)} />
                    </Field>
                </>)}
                {type === 'code_expiry' && (
                    <Field label="Remind (days before the code expires)" id={id('days')} error={show('daysBefore')}>
                        <input id={id('days')} type="number" min={1} max={7} className={inputCls} value={draft.params.daysBefore} onChange={e => setParam('daysBefore', e.target.value)} />
                    </Field>
                )}
                {type === 'first_visit' && (<>
                    <Field label="Send after (hours)" id={id('delay')} error={show('delayHours')}>
                        <input id={id('delay')} type="number" min={1} max={72} className={inputCls} value={draft.params.delayHours} onChange={e => setParam('delayHours', e.target.value)} />
                    </Field>
                    <Field label="Google review link" id={id('review')} error={show('reviewUrl')}>
                        <input id={id('review')} type="url" placeholder="https://" className={inputCls} value={draft.params.reviewUrl} onChange={e => setParam('reviewUrl', e.target.value)} />
                    </Field>
                </>)}
            </div>

            <p className="text-[12px] text-[#8F6F50] mt-3" data-testid={`template-${type}`}>
                Message wording: <span className="font-semibold">{templateLabel(automation.templateKey)}</span>{' '}
                <button type="button" className="underline" onClick={() => onNavigate?.('settings')}>Edit wording in Settings</button>
            </p>
            <p className="text-[12px] text-[#8F6F50] mt-1" data-testid={`lastrun-${type}`}>
                {lr ? `Last run: ${lr.queued} queued, ${lr.skipped} skipped (${fmtWhen(lr.at)})` : 'Last run: not yet'}
            </p>

            {serverError && <p className="text-[13px] text-red-600 mt-2" role="alert" data-testid={`error-${type}`}>{serverError}</p>}
            {saved && <p className="text-[13px] text-green-700 mt-2" role="status">Saved</p>}

            <div className="flex gap-2 mt-3">
                <button type="button" onClick={runPreview} disabled={previewBusy || missing}
                    className="px-3 py-1.5 rounded-lg border border-[#E5E0D8] text-[13px] font-semibold disabled:opacity-50">
                    {previewBusy ? 'Checking...' : 'Preview'}
                </button>
                <button type="button" onClick={save} disabled={busy}
                    className="px-3 py-1.5 rounded-lg bg-[#FE8301] text-white text-[13px] font-semibold disabled:opacity-50">
                    {busy ? 'Saving...' : 'Save'}
                </button>
            </div>

            {preview && (
                <div className="mt-3 rounded-lg bg-white border border-[#E5E0D8] p-3 text-[13px]" data-testid={`preview-${type}`}>
                    <p className="font-semibold">{preview.eligible} customers would get this today</p>
                    {describeCounts(preview.skipped).length > 0 && (
                        <p className="text-[#8F6F50]">Skipped: {describeCounts(preview.skipped).join(', ')}</p>
                    )}
                    {(preview.sample || []).slice(0, 5).length > 0 && (
                        <ul className="mt-1 text-[#3B2A1A]">
                            {preview.sample.slice(0, 5).map((s, i) => <li key={i}>{s.name} - {s.phoneMasked}</li>)}
                        </ul>
                    )}
                </div>
            )}
        </section>
    )
}

export default function AutomationsTab({ onNavigate }) {
    const [data, setData] = useState(null)
    const [offers, setOffers] = useState([])
    const [error, setError] = useState('')
    const [runBusy, setRunBusy] = useState(false)
    const [runResult, setRunResult] = useState(null)
    const [runError, setRunError] = useState('')
    const [log, setLog] = useState({ items: [], total: 0 })
    const [logPage, setLogPage] = useState(1)
    const [logLoading, setLogLoading] = useState(true)

    const loadLog = useCallback((page) => {
        setLogLoading(true)
        followupAPI.automationLog({ page, limit: LOG_PAGE })
            .then(r => setLog({ items: r.data?.items || [], total: r.data?.total || 0 }))
            .catch(() => setLog({ items: [], total: 0 }))
            .finally(() => setLogLoading(false))
    }, [])

    useEffect(() => {
        followupAPI.listAutomations()
            .then(r => setData(r.data || {}))
            .catch(err => setError(err?.response?.data?.message || 'Could not load automations.'))
        followupAPI.listOffers({ status: 'active' })
            .then(r => setOffers((r.data?.offers || r.data?.items || []).filter(o => !o.status || o.status === 'active')))
            .catch(() => {})
    }, [])
    useEffect(() => { loadLog(logPage) }, [logPage, loadLog])

    const runNow = async () => {
        if (!window.confirm('This queues messages for everyone eligible right now.')) return
        setRunBusy(true); setRunError(''); setRunResult(null)
        try {
            const res = await followupAPI.runAutomations()
            setRunResult(res.data?.results || [])
            followupAPI.listAutomations().then(r => setData(r.data || {})).catch(() => {})
            if (logPage === 1) loadLog(1); else setLogPage(1)
        } catch (err) {
            setRunError(friendlyAutomationError(err))
        } finally { setRunBusy(false) }
    }

    const onSaved = (a) => setData(d => (d ? { ...d, automations: (d.automations || []).map(x => (x.type === a.type ? { ...x, ...a } : x)) } : d))

    if (error) return <div className="p-6 text-center text-red-600" role="alert">{error}</div>
    if (!data) return <div className="p-6 text-center text-[#8F6F50]">Loading automations...</div>

    const byType = Object.fromEntries((data.automations || []).map(a => [a.type, a]))
    const canAutoSend = data.canAutoSend
    const totalPages = Math.max(1, Math.ceil(log.total / LOG_PAGE))

    return (
        <div className="space-y-5" data-testid="automations-tab">
            <div className="flex items-start justify-between gap-3 flex-wrap">
                <div>
                    <h2 className="text-[17px] font-bold text-[#3B2A1A]">Automations</h2>
                    <p className="text-[13px] text-[#8F6F50]">Set a rule once. BestoDine queues the message for you.</p>
                </div>
                <button type="button" onClick={runNow} disabled={runBusy}
                    className="px-4 py-2 rounded-lg bg-[#FE8301] text-white text-[13px] font-semibold disabled:opacity-50">
                    {runBusy ? 'Running...' : 'Run now'}
                </button>
            </div>

            <div className={`rounded-lg border px-3 py-2 text-[13px] ${canAutoSend ? 'bg-green-50 border-green-200 text-green-900' : 'bg-amber-50 border-amber-200 text-[#8F6F50]'}`} role="status" data-testid="auto-status">
                {canAutoSend ? (
                    <span className="font-semibold">{data.mode === 'mock' ? 'Test mode: nothing real is sent' : 'Messages are sent automatically'}</span>
                ) : (
                    <span>
                        Your sending mode is WhatsApp link, so automations prepare messages that wait in the Send log for you to open. Switch to automatic WhatsApp in Settings to send them by themselves.{' '}
                        <button type="button" className="underline font-semibold" onClick={() => onNavigate?.('settings')}>Go to Settings</button>
                    </span>
                )}
            </div>

            {runError && <p className="text-[13px] text-red-600" role="alert">{runError}</p>}
            {runResult && (
                <div className="rounded-lg border border-[#E5E0D8] bg-white p-3 text-[13px]" data-testid="run-result">
                    {runResult.length === 0 ? 'Nothing to run.' : runResult.map(r => (
                        <p key={r.type}><span className="font-semibold">{automationLabel(r.type)}:</span> Queued {r.queued}, skipped {r.skipped}</p>
                    ))}
                </div>
            )}

            <div className="grid gap-4 lg:grid-cols-2">
                {AUTOMATION_ORDER.filter(t => byType[t]).map(t => (
                    <AutomationCard key={t} automation={byType[t]} offers={offers} onNavigate={onNavigate} onSaved={onSaved} />
                ))}
            </div>

            <section data-testid="activity">
                <h3 className="text-[15px] font-bold text-[#3B2A1A] mb-2">Activity</h3>
                {logLoading ? <p className="text-[13px] text-[#8F6F50]">Loading...</p>
                    : log.items.length === 0 ? (
                        <p className="text-[13px] text-[#8F6F50]" data-testid="activity-empty">Nothing has run yet. Turn on an automation and it will show here.</p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-[13px] text-left">
                                <thead><tr className="text-[#8F6F50] border-b">
                                    <th className="py-2 pr-3">Time</th><th className="pr-3">Automation</th><th className="pr-3">Queued</th><th className="pr-3">Skipped</th><th>Reasons</th>
                                </tr></thead>
                                <tbody>
                                    {log.items.map(it => (
                                        <tr key={it.id} className="border-b border-[#EFE9E0]">
                                            <td className="py-2 pr-3">{fmtWhen(it.at)}</td>
                                            <td className="pr-3">{automationLabel(it.type)}</td>
                                            <td className="pr-3">{it.queued}</td>
                                            <td className="pr-3">{it.skipped}</td>
                                            <td>{describeCounts(it.reasons).join(', ') || '-'}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                {log.total > LOG_PAGE && (
                    <div className="flex items-center gap-3 mt-3 text-[13px]">
                        <button type="button" disabled={logPage <= 1} onClick={() => setLogPage(p => p - 1)} className="px-3 py-1 border rounded-lg disabled:opacity-50">Previous</button>
                        <span>Page {logPage} of {totalPages}</span>
                        <button type="button" disabled={logPage >= totalPages} onClick={() => setLogPage(p => p + 1)} className="px-3 py-1 border rounded-lg disabled:opacity-50">Next</button>
                    </div>
                )}
            </section>
        </div>
    )
}
