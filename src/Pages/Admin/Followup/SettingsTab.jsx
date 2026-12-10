import React, { useCallback, useEffect, useState } from 'react'
import { Info } from 'lucide-react'
import toast from 'react-hot-toast'
import { followupAPI } from '../../../utils/api'
import TemplateEditor from './TemplateEditor'
import { MODE_EVENT, isMock, isWhatsapp, templateMeta } from './followupStatus'
import WhatsAppSection from './WhatsAppSection'
import { QUIET_MIN, QUIET_MAX, timeInRange } from './offerUtils'

const TEMPLATE_META = {
    offer: {
        title: 'Offer message',
        help: 'Sent when you send an offer. Customers must be able to reply STOP, so keep the STOP line. The code is added with {code}.',
    },
    reminder: {
        title: 'Reminder message',
        help: 'Sent as a reminder for an offer a customer has not used yet. Keep the STOP line and the {code}.',
    },
}

const NUM_FIELDS = [
    { id: 'dailyCap', label: 'Messages per day (whole restaurant)', min: 1 },
    { id: 'perContactPerDay', label: 'Per customer, per day', min: 0 },
    { id: 'perContactPerMonth', label: 'Per customer, per month', min: 0 },
    { id: 'maxReminders', label: 'Reminders per offer (0 to 2)', min: 0, max: 2 },
]
const input = 'w-full border border-[#E5E0D8] rounded-lg px-3 py-2 text-[14px]'

export default function SettingsTab() {
    const [templates, setTemplates] = useState(null)
    const [cfg, setCfg] = useState(null)
    const [orig, setOrig] = useState(null)
    const [win, setWin] = useState(null)
    const [usage, setUsage] = useState(null)
    const [error, setError] = useState('')
    const [cfgError, setCfgError] = useState('')
    const [fieldErr, setFieldErr] = useState({})
    const [saving, setSaving] = useState(false)
    const [tick, setTick] = useState(0)
    const [month, setMonth] = useState(null)
    const [modeBusy, setModeBusy] = useState(false)
    const [modeError, setModeError] = useState('')
    const [modeMissing, setModeMissing] = useState([])
    const [waConn, setWaConn] = useState({ loaded: false, connected: false })
    const [tool, setTool] = useState({ busy: false, msg: '', err: '' })
    const [reply, setReply] = useState({ phone: '', text: 'STOP', msg: '', err: '' })

    useEffect(() => {
        let alive = true
        setError('')
        Promise.all([followupAPI.listTemplates(), followupAPI.getConfig()])
            .then(([t, c]) => {
                if (!alive) return
                setTemplates(t.data?.templates || [])
                const config = c.data?.config || {}
                setCfg({ ...config }); setOrig({ ...config })
                setWin(c.data?.window || null); setUsage(c.data?.usage || null)
            })
            .catch(err => { if (alive) setError(err.response?.data?.message || 'Could not load settings.') })
        try {
            followupAPI.usage?.()?.then?.(r => {
                if (!alive) return
                const m = r?.data?.usage?.month || r?.data?.month
                if (m) setMonth(m)
            })?.catch?.(() => {})
        } catch { /* month panel simply stays hidden */ }
        return () => { alive = false }
    }, [tick])

    const setVal = useCallback((k, v) => setCfg(p => ({ ...p, [k]: v })), [])

    const setTime = (k, v) => {
        if (!timeInRange(v)) {
            setFieldErr(p => ({ ...p, [k]: `Choose a time from ${QUIET_MIN} to ${QUIET_MAX}.` }))
            return
        }
        setFieldErr(p => ({ ...p, [k]: '' }))
        setVal(k, v)
    }

    const saveCfg = async () => {
        const errs = {}
        if (cfg.quietStart >= cfg.quietEnd) errs.quietEnd = 'The end time must be after the start time.'
        for (const f of NUM_FIELDS) {
            const n = Number(cfg[f.id])
            if (cfg[f.id] === '' || !Number.isInteger(n) || n < f.min || (f.max != null && n > f.max)) {
                errs[f.id] = f.max != null ? `Enter a whole number from ${f.min} to ${f.max}.` : `Enter a whole number, ${f.min} or more.`
            }
        }
        setFieldErr(errs); setCfgError('')
        if (Object.values(errs).some(Boolean)) return
        // Only send what changed.
        const body = {}
        for (const k of Object.keys(cfg)) {
            if (k === 'mode') continue
            const v = NUM_FIELDS.some(f => f.id === k) ? Number(cfg[k]) : cfg[k]
            if (v !== orig[k]) body[k] = v
        }
        if (!Object.keys(body).length) { toast.success('Nothing to save'); return }
        setSaving(true)
        try {
            const res = await followupAPI.saveConfig(body)
            const next = res.data?.config || { ...orig, ...body }
            setCfg({ ...next }); setOrig({ ...next })
            toast.success('Sending rules saved')
            setTick(t => t + 1)
        } catch (err) {
            setCfgError(err.response?.data?.message || 'Could not save the sending rules.')
        } finally { setSaving(false) }
    }

    const limitZero = !!month && Number(month.limit) === 0
    const testOn = isMock(orig?.mode)
    const waOn = isWhatsapp(orig?.mode)
    const linkOn = !testOn && !waOn
    const approved = (key) => { const t = templates?.find(x => x.key === key); return !!t && templateMeta(t).metaStatus === 'approved' }
    const waNotReady = !waConn.connected ? 'Connect your WhatsApp number first (see WhatsApp connection below).'
        : (!approved('offer') || !approved('reminder')) ? 'Wait until WhatsApp has approved your offer and reminder messages (see Message templates for WhatsApp below).' : ''

    const switchMode = async (next) => {
        if (next === (testOn ? 'mock' : waOn ? 'whatsapp' : 'whatsapp_link')) return
        const msg = next === 'mock'
            ? 'Switch to Test mode? Messages will be queued and handled by a test sender. Nothing is sent to anyone, and you will not open WhatsApp links.'
            : next === 'whatsapp'
                ? 'Switch to automatic WhatsApp sending? Messages will go out from your own WhatsApp number without you pressing send.'
                : 'Switch back to WhatsApp link mode? You will open WhatsApp and press send yourself.'
        if (!window.confirm(msg)) return
        setModeBusy(true); setModeError(''); setModeMissing([])
        try {
            const res = await followupAPI.saveConfig({ mode: next })
            const saved = res.data?.config?.mode || next
            setCfg(p => ({ ...p, mode: saved })); setOrig(p => ({ ...p, mode: saved }))
            toast.success(next === 'mock' ? 'Test mode is on' : next === 'whatsapp' ? 'Automatic WhatsApp sending is on' : 'WhatsApp link mode is on')
            window.dispatchEvent(new Event(MODE_EVENT))
            setTick(t => t + 1)
        } catch (err) {
            const d = err.response?.data
            if (d?.code === 'WHATSAPP_NOT_READY') {
                setModeError('WhatsApp is not ready for automatic sending yet:')
                setModeMissing(Array.isArray(d.missing) ? d.missing : [])
            } else setModeError(d?.message || 'Could not change the sending mode.')
        } finally { setModeBusy(false) }
    }

    const processNow = async () => {
        setTool({ busy: true, msg: '', err: '' })
        try {
            const d = (await followupAPI.runNow()).data || {}
            setTool({ busy: false, err: '', msg: `Processed ${d.processed ?? 0}: ${d.sent ?? 0} sent (test), ${d.retrying ?? 0} retrying, ${d.failed ?? 0} failed, ${d.skipped ?? 0} skipped.` })
            setTick(t => t + 1)
        } catch (err) {
            setTool({ busy: false, msg: '', err: err.response?.data?.message || 'Could not process the queue.' })
        }
    }

    const simulate = async (e) => {
        e.preventDefault()
        const phone = reply.phone.trim(), text = reply.text.trim()
        if (!phone || !text) { setReply(r => ({ ...r, msg: '', err: 'Enter a phone number and a reply text.' })); return }
        setReply(r => ({ ...r, msg: '', err: '' }))
        try {
            const d = (await followupAPI.simulateInbound(phone, text)).data || {}
            setReply(r => ({ ...r, err: '', msg: d.handled ? 'STOP recorded: this customer will not be messaged' : 'Ignored' }))
        } catch (err) {
            setReply(r => ({ ...r, msg: '', err: err.response?.data?.message || 'Could not simulate the reply.' }))
        }
    }

    if (error) {
        return (
            <div className="rounded-lg bg-red-50 border border-red-100 p-3 text-[13px] text-red-700 flex justify-between" role="alert">
                <span>{error}</span><button type="button" onClick={() => setTick(t => t + 1)} className="underline">Retry</button>
            </div>
        )
    }
    if (!templates || !cfg) return <div className="h-40 rounded-[20px] bg-gray-100 animate-pulse" data-testid="settings-skeleton" />

    return (
        <div className="space-y-6 max-w-3xl">
            <div className="rounded-[20px] bg-white border border-[#2E90FA] p-4 flex gap-3 text-[13px] text-[#3B2A1A]" data-testid="whatsapp-mode-info">
                <Info size={18} className="shrink-0 mt-0.5" />
                <p>{testOn ? 'Test mode: messages are handled by a test sender and nothing is sent to anyone.' : waOn ? 'Automatic WhatsApp: messages go out from your own WhatsApp number through the WhatsApp Business API. Each message status comes from WhatsApp and shows in the Send log.' : 'WhatsApp mode: the app prepares the message and opens WhatsApp on your phone or computer. You press send. Nothing is sent automatically. To send from your own WhatsApp number without tapping, connect it below and choose WhatsApp (automatic).'}</p>
            </div>

            <section className="border border-[#E5E0D8] rounded-[20px] p-4 bg-white space-y-3" aria-label="Sending mode" data-testid="mode-panel">
                <h2 className="text-[15px] font-bold text-[#3B2A1A]">Sending mode</h2>
                <div role="radiogroup" aria-label="Sending mode" className="space-y-2">
                    <label className="flex items-start gap-2 text-[13px]">
                        <input type="radio" name="sending-mode" checked={linkOn} disabled={modeBusy} onChange={() => switchMode('whatsapp_link')} />
                        <span><span className="font-semibold block">WhatsApp link (you tap send)</span>
                            <span className="text-[#8F6F50]">The app opens WhatsApp with the message ready. You press send, then mark it sent.</span></span>
                    </label>
                    <label className="flex items-start gap-2 text-[13px]">
                        <input type="radio" name="sending-mode" checked={testOn} disabled={modeBusy || (limitZero && !testOn)} onChange={() => switchMode('mock')} />
                        <span><span className="font-semibold block">Test mode (nothing is sent to anyone)</span>
                            <span className="text-[#8F6F50]">Messages are queued and handled by a test sender every 30 seconds so you can try the whole flow. No real message leaves the system and you never open WhatsApp links.</span></span>
                    </label>
                    <label className="flex items-start gap-2 text-[13px]">
                        <input type="radio" name="sending-mode" checked={waOn} disabled={modeBusy || (!waOn && (!!waNotReady || limitZero))} onChange={() => switchMode('whatsapp')} />
                        <span><span className="font-semibold block">WhatsApp (automatic, from your own number)</span>
                            <span className="text-[#8F6F50]">Messages are sent for you through your own WhatsApp Business account. Needs a connected number and WhatsApp-approved messages.</span>
                            {!waOn && waNotReady && <span className="block text-amber-800 mt-0.5" data-testid="mode-whatsapp-reason">{waNotReady}</span>}</span>
                    </label>
                </div>
                {limitZero && !testOn && <p className="text-[12px] text-amber-800" data-testid="mode-disabled-note">Your plan does not include provider messages (test mode and WhatsApp/SMS sending are unavailable).</p>}
                {modeError && (
                    <div className="text-red-600 text-[13px]" role="alert">
                        <p>{modeError}</p>
                        {modeMissing.length > 0 && <ul className="list-disc pl-5" data-testid="mode-missing">{modeMissing.map(m => <li key={m}>{m}</li>)}</ul>}
                    </div>
                )}
            </section>

            <WhatsAppSection templates={templates} onTemplatesChange={setTemplates}
                onConnection={setWaConn} onChanged={() => { window.dispatchEvent(new Event(MODE_EVENT)); setTick(t => t + 1) }} />

            {testOn && (
                <section className="border border-amber-200 rounded-[20px] p-4 bg-amber-50 space-y-3" aria-label="Test mode tools" data-testid="test-tools">
                    <h2 className="text-[15px] font-bold text-[#8F6F50]">Test mode tools</h2>
                    <div className="space-y-2">
                        <button type="button" onClick={processNow} disabled={tool.busy} className="px-3 py-2 text-[13px] rounded-lg bg-[#FE8301] text-white disabled:opacity-50">
                            {tool.busy ? 'Processing...' : 'Process queue now'}
                        </button>
                        {tool.msg && <p className="text-[13px] text-green-800" role="status" data-testid="run-now-result">{tool.msg}</p>}
                        {tool.err && <p className="text-[13px] text-red-700" role="alert">{tool.err}</p>}
                    </div>
                    <form onSubmit={simulate} className="space-y-2" aria-label="Simulate a customer reply">
                        <h3 className="text-[13px] font-semibold text-[#8F6F50]">Simulate a customer reply</h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <label className="block text-[12px] font-semibold text-[#8F6F50]">Customer phone
                                <input className={input} value={reply.phone} onChange={e => setReply(r => ({ ...r, phone: e.target.value }))} inputMode="tel" />
                            </label>
                            <label className="block text-[12px] font-semibold text-[#8F6F50]">Reply text
                                <input className={input} value={reply.text} onChange={e => setReply(r => ({ ...r, text: e.target.value }))} />
                            </label>
                        </div>
                        <button type="submit" className="px-3 py-2 text-[13px] rounded-lg border border-[#E5E0D8] bg-white">Simulate reply</button>
                        {reply.msg && <p className="text-[13px] text-green-800" role="status" data-testid="simulate-result">{reply.msg}</p>}
                        {reply.err && <p className="text-[13px] text-red-700" role="alert">{reply.err}</p>}
                    </form>
                </section>
            )}

            <section className="border border-[#E5E0D8] rounded-[20px] p-4 bg-white" aria-label="Today" data-testid="today-panel">
                <h2 className="text-[15px] font-bold text-[#3B2A1A] mb-2">Today</h2>
                <p className={`text-[14px] font-semibold ${win?.open ? 'text-green-700' : 'text-amber-700'}`}>
                    {win?.open ? 'Messages can go out now' : `Opens at ${win?.opensAtLabel || '-'}`}
                </p>
                <p className="text-[13px] text-[#8F6F50]">Opened today: {usage?.waLinkOpened ?? 0} of {usage?.dailyCap ?? cfg.dailyCap}</p>
                {month && (
                    <div className="mt-3" data-testid="month-usage">
                        {Number(month.limit) === 0 ? (
                            <p className="text-[13px] text-amber-800">Your plan does not include provider messages (test mode and WhatsApp/SMS sending are unavailable).</p>
                        ) : (
                            <>
                                <p className="text-[13px] text-[#8F6F50]">This month: {month.used ?? 0} / {month.limit}</p>
                                <div className="h-2 rounded-full bg-gray-100 mt-1 overflow-hidden" role="progressbar" aria-label="Messages used this month"
                                    aria-valuemin={0} aria-valuemax={month.limit} aria-valuenow={Math.min(month.used ?? 0, month.limit)}>
                                    <div className={`h-full ${Number(month.remaining) === 0 ? 'bg-red-500' : 'bg-green-600'}`} style={{ width: `${Math.min(100, Math.round(((month.used ?? 0) / month.limit) * 100))}%` }} />
                                </div>
                                {Number(month.remaining) === 0 && <p className="text-[12px] text-red-700 mt-1" data-testid="quota-used-up">Your monthly quota is used up. New messages will be skipped until next month.</p>}
                            </>
                        )}
                    </div>
                )}
            </section>

            <section className="space-y-3" aria-label="Message templates">
                <h2 className="text-[15px] font-bold text-[#3B2A1A]">Message templates</h2>
                <p className="text-[12px] text-[#8F6F50]">Use the buttons to put details like the customer name into the message. Customers must be able to reply STOP, so every message needs the STOP line. The code is added automatically for each customer.</p>
                {templates.map(t => (
                    <TemplateEditor key={t.key} template={t} title={TEMPLATE_META[t.key]?.title || t.key} help={TEMPLATE_META[t.key]?.help || ''}
                        onSaved={nt => setTemplates(p => p.map(x => (x.key === nt.key ? { ...x, ...nt } : x)))} />
                ))}
            </section>

            <section className="border border-[#E5E0D8] rounded-[20px] p-4 bg-white space-y-4" aria-label="Sending rules">
                <h2 className="text-[15px] font-bold text-[#3B2A1A]">Sending rules</h2>
                <div className="grid grid-cols-2 gap-3">
                    <label className="block text-[12px] font-semibold text-[#8F6F50]">Quiet hours start
                        <input className={input} type="time" min={QUIET_MIN} max={QUIET_MAX} value={cfg.quietStart || ''} onChange={e => setTime('quietStart', e.target.value)} />
                        {fieldErr.quietStart && <span className="text-red-600 text-[12px] font-normal">{fieldErr.quietStart}</span>}
                    </label>
                    <label className="block text-[12px] font-semibold text-[#8F6F50]">Quiet hours end
                        <input className={input} type="time" min={QUIET_MIN} max={QUIET_MAX} value={cfg.quietEnd || ''} onChange={e => setTime('quietEnd', e.target.value)} />
                        {fieldErr.quietEnd && <span className="text-red-600 text-[12px] font-normal">{fieldErr.quietEnd}</span>}
                    </label>
                </div>
                <p className="text-[12px] text-[#8F6F50]">Messages only go out between these times in your restaurant&apos;s time zone. You can narrow this window but not widen it.</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {NUM_FIELDS.map(f => (
                        <label key={f.id} className="block text-[12px] font-semibold text-[#8F6F50]">{f.label}
                            <input className={input} type="number" min={f.min} max={f.max} value={cfg[f.id] ?? ''} onChange={e => setVal(f.id, e.target.value)} />
                            {fieldErr[f.id] && <span className="text-red-600 text-[12px] font-normal">{fieldErr[f.id]}</span>}
                        </label>
                    ))}
                </div>
                {cfgError && <p className="text-red-600 text-[13px]" role="alert">{cfgError}</p>}
                <div className="flex justify-end">
                    <button type="button" onClick={saveCfg} disabled={saving} className="px-4 py-2 text-[13px] rounded-lg bg-[#FE8301] text-white disabled:opacity-50">
                        {saving ? 'Saving...' : 'Save sending rules'}
                    </button>
                </div>
            </section>
        </div>
    )
}
