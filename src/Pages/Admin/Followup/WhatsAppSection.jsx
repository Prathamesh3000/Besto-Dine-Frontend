import React, { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, XCircle, CircleDashed, Copy } from 'lucide-react'
import toast from 'react-hot-toast'
import { followupAPI } from '../../../utils/api'
import { useAuth } from '../../../Context/AuthContext'
import { templateMeta } from './followupStatus'

const DOCS_URL = 'https://developers.facebook.com/docs/whatsapp/cloud-api/get-started'
const input = 'w-full border border-[#E5E0D8] rounded-lg px-3 py-2 text-[14px] disabled:bg-white'

const STEPS = [
    'Create a WhatsApp Business Cloud API app at developers.facebook.com and add a phone number.',
    'Paste the details below.',
    'Copy the webhook URL and verify token into Meta (WhatsApp > Configuration).',
    'Submit your message templates and wait for approval.',
    'Turn on automatic WhatsApp sending.',
]

const TITLES = { offer: 'Offer', reminder: 'Reminder' }
const titleOf = (t) => TITLES[t.key] || t.title || t.label
    || String(t.key || '').replace(/[_-]+/g, ' ').replace(/^./, c => c.toUpperCase())

const META_CHIP = {
    none: ['Not submitted', 'bg-white text-[#8F6F50] border border-[#D0D5DD]'],
    pending: ['Pending', 'bg-amber-50 text-amber-800'],
    approved: ['Approved', 'bg-white text-[#12B76A] border border-[#12B76A]'],
    rejected: ['Rejected', 'bg-white text-[#F04438] border border-[#F04438]'],
    paused: ['Paused', 'bg-orange-50 text-orange-800'],
}

function useIsOwner() {
    let user = null
    try { user = useAuth()?.user } catch { /* no auth provider: treat as not the owner */ } // eslint-disable-line react-hooks/rules-of-hooks
    return user?.isTenantOwner === true
}

function saveError(err) {
    const s = err?.response?.status, d = err?.response?.data || {}
    if (s === 422 && d.code === 'WHATSAPP_AUTH_FAILED') return { top: 'Meta did not accept the token. Create a permanent token and paste it again.' }
    if (s === 503 && d.code === 'FOLLOWUP_NOT_CONFIGURED') return { top: 'This server is not set up to store WhatsApp credentials yet. Ask your administrator.' }
    if (s === 400 && d.code === 'WHATSAPP_INVALID') return { top: d.message || 'Check the details and try again.', field: d.field }
    return { top: d.message || 'Something went wrong. Please try again.' }
}

function CopyRow({ label, value }) {
    const [done, setDone] = useState(false)
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(value)
            setDone(true); setTimeout(() => setDone(false), 2000)
        } catch { toast.error('Could not copy. Select the text and copy it by hand.') }
    }
    return (
        <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
                <p className="text-[12px] font-semibold text-[#8F6F50]">{label}</p>
                <p className="text-[13px] font-mono break-all bg-white border border-[#EFE9E0] rounded-lg px-2 py-1" data-testid={`copy-value-${label}`}>{value}</p>
            </div>
            <button type="button" onClick={copy} aria-label={`Copy ${label}`} className="shrink-0 inline-flex items-center gap-1 px-2 py-1.5 text-[12px] rounded-lg border border-[#E5E0D8] bg-white">
                <Copy size={13} />{done ? 'Copied' : 'Copy'}
            </button>
        </div>
    )
}

function StatusChip({ conn, configured }) {
    if (!conn) {
        return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[12px] font-semibold bg-white text-[#8F6F50] border border-[#D0D5DD]" data-testid="wa-status"><CircleDashed size={13} />Not connected</span>
    }
    if (conn.status === 'connected') {
        return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[12px] font-semibold bg-white text-[#12B76A] border border-[#12B76A]" data-testid="wa-status"><CheckCircle2 size={13} />Connected</span>
    }
    if (conn.status === 'error') {
        return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[12px] font-semibold bg-white text-[#F04438] border border-[#F04438]" data-testid="wa-status"><XCircle size={13} />Error</span>
    }
    return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[12px] font-semibold bg-amber-50 text-amber-800" data-testid="wa-status"><CircleDashed size={13} />{configured === false ? 'Not connected' : 'Saved, not checked yet'}</span>
}

export default function WhatsAppSection({ templates = [], onTemplatesChange, onConnection, onChanged }) {
    const isOwner = useIsOwner()
    const [wa, setWa] = useState(null)
    const [loadErr, setLoadErr] = useState('')
    const [form, setForm] = useState({ phoneNumberId: '', wabaId: '', accessToken: '', appSecret: '' })
    const [busy, setBusy] = useState('')
    const [err, setErr] = useState('')
    const [fieldErr, setFieldErr] = useState({})
    const [tplBusy, setTplBusy] = useState('')
    const [tplErr, setTplErr] = useState('')
    const [notice, setNotice] = useState('')

    const apply = useCallback((data) => {
        const next = { configured: data?.configured !== false, connection: data?.connection || null, webhook: data?.webhook || null }
        setWa(next)
        setForm(f => ({ ...f, phoneNumberId: next.connection?.phoneNumberId || f.phoneNumberId, wabaId: next.connection?.wabaId || f.wabaId, accessToken: '', appSecret: '' }))
        onConnection?.({ loaded: true, connected: next.connection?.status === 'connected' })
    }, [onConnection])

    useEffect(() => {
        let alive = true
        try {
            const p = followupAPI.getWhatsapp?.()
            if (!p?.then) { setWa({ configured: true, connection: null, webhook: null }); return undefined }
            p.then(r => { if (alive) apply(r.data) })
                .catch(e => { if (alive) { setWa({ configured: true, connection: null, webhook: null }); setLoadErr(e?.response?.data?.message || 'Could not load the WhatsApp connection.') } })
        } catch { setWa({ configured: true, connection: null, webhook: null }) }
        return () => { alive = false }
    }, [apply])

    const set = (k, v) => setForm(f => ({ ...f, [k]: v }))
    const conn = wa?.connection || null

    const run = async (name, fn, okMsg) => {
        setBusy(name); setErr(''); setFieldErr({})
        try {
            const res = await fn()
            if (res?.data?.connection !== undefined || res?.data?.configured !== undefined) apply(res.data)
            if (okMsg) toast.success(okMsg)
            onChanged?.()
            return res
        } catch (e) {
            const m = saveError(e)
            setErr(m.top)
            if (m.field) setFieldErr({ [m.field]: m.top })
            // The server may have recorded an error status: show the current state.
            try { const g = await followupAPI.getWhatsapp(); apply(g.data) } catch { /* keep what is shown */ }
            return null
        } finally { setBusy('') }
    }

    const save = (e) => {
        e?.preventDefault?.()
        const errs = {}
        if (!form.phoneNumberId.trim()) errs.phoneNumberId = 'Enter the Phone Number ID.'
        if (!form.wabaId.trim()) errs.wabaId = 'Enter the WhatsApp Business Account ID.'
        if (!conn && !form.accessToken.trim()) errs.accessToken = 'Paste the access token.'
        setFieldErr(errs)
        if (Object.keys(errs).length) return
        const body = { phoneNumberId: form.phoneNumberId.trim(), wabaId: form.wabaId.trim() }
        if (form.accessToken.trim()) body.accessToken = form.accessToken.trim()
        if (form.appSecret.trim()) body.appSecret = form.appSecret.trim()
        const numberChanged = !!conn && body.phoneNumberId !== conn.phoneNumberId
        const accountChanged = !!conn && body.wabaId !== conn.wabaId
        if (numberChanged || accountChanged) {
            const msg = ['Change the WhatsApp number?',
                'Customers will see messages from the new number, and messages already waiting will be sent from it.',
                accountChanged
                    ? 'This is a different WhatsApp Business Account, so your messages must be approved again and automatic sending is switched off until they are.'
                    : 'It is in the same business account, so your approved messages stay approved.',
                'The new number is checked first. If it fails, your current number keeps working.'].join('\n\n')
            if (!window.confirm(msg)) return null
        }
        setNotice('')
        return run('save', () => followupAPI.saveWhatsapp(body), numberChanged || accountChanged ? 'WhatsApp number changed' : 'WhatsApp details saved').then(res => {
            const ch = res?.data?.change
            if (ch?.templatesReset) setNotice('This is a different business account: submit your messages for approval again. Automatic sending was switched back to WhatsApp links until they are approved.')
            else if (ch?.numberChanged) setNotice('Messages now go out from the new number. If it belongs to a different Meta app, paste the webhook URL below into that app too.')
            return res
        })
    }
    const check = () => run('verify', () => followupAPI.verifyWhatsapp(), 'WhatsApp checked')
    const disconnect = async () => {
        if (!window.confirm('Disconnect WhatsApp? The saved token is removed and messages go back to WhatsApp link mode.')) return
        await run('disconnect', async () => { await followupAPI.disconnectWhatsapp(); return followupAPI.getWhatsapp() }, 'WhatsApp disconnected')
    }

    const mergeTemplates = (rows) => {
        if (!rows?.length) return
        onTemplatesChange?.(prev => (prev || []).map(t => { const n = rows.find(r => r.key === t.key); return n ? { ...t, ...n } : t }))
    }
    const submit = async (t) => {
        setTplBusy(t.key); setTplErr('')
        try {
            const res = await followupAPI.submitTemplate(t.key)
            mergeTemplates([{ ...(res.data?.template || {}), key: t.key }])
            toast.success('Sent to WhatsApp for approval')
        } catch (e) { setTplErr(e?.response?.data?.message || 'Could not submit the message. Please try again.') }
        finally { setTplBusy('') }
    }
    const sync = async () => {
        setTplBusy('sync'); setTplErr('')
        try {
            const res = await followupAPI.syncTemplates()
            mergeTemplates(res.data?.templates)
        } catch (e) { setTplErr(e?.response?.data?.message || 'Could not refresh the status. Please try again.') }
        finally { setTplBusy('') }
    }

    if (!wa) return <div className="h-24 rounded-[20px] bg-gray-100 animate-pulse" data-testid="wa-skeleton" />
    const connected = conn?.status === 'connected'
    const formLocked = wa.configured === false || !!busy

    return (
        <section className="border border-[#E5E0D8] rounded-[20px] p-4 bg-white space-y-5" aria-label="WhatsApp connection" data-testid="wa-section">
            <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-[15px] font-bold text-[#3B2A1A]">WhatsApp connection</h2>
                    <StatusChip conn={conn} configured={wa.configured} />
                </div>
                <p className="text-[12px] text-[#8F6F50]">Connect your own WhatsApp Business number so messages go out automatically from it.</p>
                <ol className="list-decimal pl-5 text-[13px] text-[#3B2A1A] space-y-0.5" data-testid="wa-steps">
                    {STEPS.map(s => <li key={s}>{s}</li>)}
                </ol>
                <a href={DOCS_URL} target="_blank" rel="noopener noreferrer" className="text-[13px] underline text-blue-700">Open Meta&apos;s setup guide</a>
            </div>

            {loadErr && <p className="text-red-600 text-[13px]" role="alert">{loadErr}</p>}
            {wa.configured === false && (
                <p className="rounded-lg bg-white border border-[#E5A100] px-3 py-2 text-[13px] text-[#8F6F50]" role="alert" data-testid="wa-not-configured">
                    This server is not set up to store WhatsApp credentials yet. Ask your administrator.
                </p>
            )}

            {conn && (
                <div className="text-[13px] text-[#3B2A1A] space-y-0.5" data-testid="wa-details">
                    {connected && (
                        <p>
                            {conn.displayPhoneNumber && <span className="font-semibold">{conn.displayPhoneNumber}</span>}
                            {conn.verifiedName && <span>{conn.displayPhoneNumber ? ' · ' : ''}{conn.verifiedName}</span>}
                            {conn.qualityRating && <span> · Quality: {String(conn.qualityRating).toLowerCase()}</span>}
                        </p>
                    )}
                    {conn.status === 'error' && <p className="text-red-700" data-testid="wa-status-message">{conn.statusMessage || 'WhatsApp reported a problem with this connection.'}</p>}
                    {conn.lastCheckedAt && <p className="text-[12px] text-[#8F6F50]">Last checked {new Date(conn.lastCheckedAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>}
                </div>
            )}

            {!isOwner && <p className="text-[13px] text-[#8F6F50]" data-testid="wa-owner-only">Only the owner can change this.</p>}

            {isOwner && (
                <form onSubmit={save} className="space-y-3" aria-label="WhatsApp details" noValidate>
                    {conn && (
                        <div className="rounded-lg bg-white border border-[#E5E0D8] px-3 py-2 text-[12px] text-[#3B2A1A]" data-testid="wa-change-help">
                            <p className="font-semibold text-[13px] text-gray-800">Change WhatsApp number</p>
                            <p>To use a different number, replace the Phone Number ID (and the Business Account ID if the number is in another business account) and press Save and check. The new number is checked before anything changes, so your current number keeps working if it fails.</p>
                        </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label className="block text-[12px] font-semibold text-[#8F6F50]">Phone Number ID
                            <input aria-label="Phone Number ID" className={input} value={form.phoneNumberId} disabled={formLocked} autoComplete="off" onChange={e => set('phoneNumberId', e.target.value)} />
                            {fieldErr.phoneNumberId && <span className="text-red-600 text-[12px] font-normal">{fieldErr.phoneNumberId}</span>}
                        </label>
                        <label className="block text-[12px] font-semibold text-[#8F6F50]">WhatsApp Business Account ID
                            <input aria-label="WhatsApp Business Account ID" className={input} value={form.wabaId} disabled={formLocked} autoComplete="off" onChange={e => set('wabaId', e.target.value)} />
                            {fieldErr.wabaId && <span className="text-red-600 text-[12px] font-normal">{fieldErr.wabaId}</span>}
                        </label>
                        <label className="block text-[12px] font-semibold text-[#8F6F50]">Access token
                            <input aria-label="Access token" className={input} type="password" value={form.accessToken} disabled={formLocked} autoComplete="new-password" onChange={e => set('accessToken', e.target.value)} />
                            {conn?.tokenLast4
                                ? <span className="block text-[12px] font-normal text-[#8F6F50]" data-testid="wa-token-hint">Saved, ends with ****{conn.tokenLast4}. Leave blank to keep it.</span>
                                : null}
                            {fieldErr.accessToken && <span className="text-red-600 text-[12px] font-normal">{fieldErr.accessToken}</span>}
                        </label>
                        <label className="block text-[12px] font-semibold text-[#8F6F50]">App secret
                            <input aria-label="App secret" className={input} type="password" value={form.appSecret} disabled={formLocked} autoComplete="new-password" onChange={e => set('appSecret', e.target.value)} />
                            {conn?.appSecretSet
                                ? <span className="block text-[12px] font-normal text-[#8F6F50]" data-testid="wa-secret-hint">Saved. Leave blank to keep it.</span>
                                : null}
                        </label>
                    </div>
                    {err && <p className="text-red-600 text-[13px]" role="alert" data-testid="wa-error">{err}</p>}
                    {notice && <p className="rounded-lg bg-white border border-[#2E90FA] px-3 py-2 text-[13px] text-[#3B2A1A]" data-testid="wa-change-notice">{notice}</p>}
                    <div className="flex flex-wrap gap-2 justify-end">
                        {conn && <button type="button" onClick={disconnect} disabled={formLocked} className="px-3 py-2 text-[13px] rounded-lg border border-red-200 text-red-700 disabled:opacity-50">Disconnect</button>}
                        {conn && <button type="button" onClick={check} disabled={formLocked} className="px-3 py-2 text-[13px] rounded-lg border border-[#E5E0D8] bg-white disabled:opacity-50">{busy === 'verify' ? 'Checking...' : 'Check again'}</button>}
                        <button type="submit" disabled={formLocked} className="px-4 py-2 text-[13px] rounded-lg bg-[#FE8301] text-white disabled:opacity-50">{busy === 'save' ? 'Checking...' : 'Save and check'}</button>
                    </div>
                </form>
            )}

            {isOwner && wa.webhook && (
                <div className="space-y-2 rounded-lg border border-[#EFE9E0] p-3" aria-label="Webhook" data-testid="wa-webhook">
                    <h3 className="text-[13px] font-bold text-[#3B2A1A]">Webhook for Meta</h3>
                    <p className="text-[12px] text-[#8F6F50]">In Meta, open WhatsApp &gt; Configuration, paste these two values, then subscribe to the messages field.</p>
                    <CopyRow label="Callback URL" value={wa.webhook.url} />
                    <CopyRow label="Verify token" value={wa.webhook.verifyToken} />
                </div>
            )}

            <div className="space-y-2" aria-label="WhatsApp templates" data-testid="wa-templates">
                <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[13px] font-bold text-[#3B2A1A]">Message templates for WhatsApp</h3>
                    <button type="button" onClick={sync} disabled={tplBusy === 'sync' || !connected} className="px-3 py-1.5 text-[12px] rounded-lg border border-[#E5E0D8] bg-white disabled:opacity-50">
                        {tplBusy === 'sync' ? 'Refreshing...' : 'Refresh status'}
                    </button>
                </div>
                <p className="text-[12px] text-[#8F6F50]">WhatsApp only lets you start a conversation with a message it has approved first. Approval can take a few minutes to a day. If you change the text of an approved message, send it for approval again.</p>
                {!connected && <p className="text-[12px] text-amber-800">Connect your number first, then submit your messages.</p>}
                <ul className="divide-y divide-gray-100 border border-[#EFE9E0] rounded-lg">
                    {templates.map(t => {
                        const m = templateMeta(t)
                        const [label, tone] = META_CHIP[m.metaStatus] || META_CHIP.none
                        const canSubmit = ['none', 'rejected', 'paused'].includes(m.metaStatus)
                        return (
                            <li key={t.key} className="p-3 flex flex-wrap items-center gap-2 text-[13px]" data-testid={`tpl-${t.key}`}>
                                <span className="font-semibold flex-1 min-w-[8rem]">{titleOf(t)}</span>
                                <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${tone}`} data-testid={`tpl-status-${t.key}`}>{label}</span>
                                {m.metaStatus === 'rejected' && m.metaReason && <span className="basis-full text-[12px] text-red-700" data-testid={`tpl-reason-${t.key}`}>Rejected: {m.metaReason}</span>}
                                {canSubmit && (
                                    <button type="button" onClick={() => submit(t)} disabled={!connected || tplBusy === t.key} aria-label={`Submit ${titleOf(t)} to WhatsApp`}
                                        className="px-3 py-1.5 text-[12px] rounded-lg bg-[#FE8301] text-white disabled:opacity-50">
                                        {tplBusy === t.key ? 'Submitting...' : 'Submit to WhatsApp'}
                                    </button>
                                )}
                            </li>
                        )
                    })}
                </ul>
                {tplErr && <p className="text-red-600 text-[13px]" role="alert">{tplErr}</p>}
            </div>
        </section>
    )
}
