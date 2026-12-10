import React, { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { developerAPI } from '../../../utils/api'
import DeveloperSecretReveal from './DeveloperSecretReveal'
import { EVENT_LABELS, apiError, isLocked } from '../../../utils/developer'

const DELIVERY_STYLE = {
    success: 'bg-white border border-[#12B76A] text-[#12B76A]',
    pending: 'bg-white border border-[#E5A100] text-[#E5A100]',
    failed: 'bg-white border border-[#F04438] text-[#F04438]',
}

const fmt = (d) => (d ? new Date(d).toLocaleString() : '-')

function DeliveryLog({ endpoint }) {
    const qc = useQueryClient()
    const { data: deliveries = [], isLoading } = useQuery({
        queryKey: ['admin', 'developer', 'deliveries', endpoint.id],
        queryFn: async () => (await developerAPI.listDeliveries(endpoint.id, { limit: 25 })).data?.deliveries || [],
        retry: false,
    })

    const redeliver = async (d) => {
        try {
            const res = await developerAPI.redeliver(d.id)
            if (res.data?.result?.ok) toast.success('Delivered')
            else toast.error(res.data?.result?.error || 'Delivery failed again')
        } catch (err) {
            toast.error(apiError(err, 'Could not redeliver'))
        }
        qc.invalidateQueries({ queryKey: ['admin', 'developer', 'deliveries', endpoint.id] })
    }

    if (isLoading) return <div className="p-3 text-[13px] text-[#8F6F50]">Loading deliveries...</div>
    if (!deliveries.length) return <div className="p-3 text-[13px] text-[#8F6F50]" data-testid={`dev-deliveries-empty-${endpoint.id}`}>No deliveries yet.</div>
    return (
        <table className="w-full text-left text-[12px]" data-testid={`dev-deliveries-${endpoint.id}`}>
            <thead className="text-[#8F6F50]"><tr><th className="p-2">Event</th><th className="p-2">Status</th><th className="p-2">Attempts</th><th className="p-2">Response</th><th className="p-2">When</th><th className="p-2" /></tr></thead>
            <tbody>
                {deliveries.map((d) => (
                    <tr key={d.id} className="border-t border-[#EFE9E0]" data-testid={`dev-delivery-${d.id}`}>
                        <td className="p-2">{d.type}</td>
                        <td className="p-2"><span className={`rounded-full px-2 py-0.5 font-[700] ${DELIVERY_STYLE[d.status] || ''}`}>{d.status}</span></td>
                        <td className="p-2">{d.attempts}</td>
                        <td className="p-2">{d.responseCode || '-'}{d.lastError ? ` (${d.lastError})` : ''}</td>
                        <td className="p-2">{fmt(d.createdAt)}</td>
                        <td className="p-2 text-right">
                            {d.type !== 'webhook.test' && (
                                <button type="button" onClick={() => redeliver(d)} className="text-[#FE8301] font-[700]" data-testid={`dev-redeliver-${d.id}`}>Redeliver</button>
                            )}
                        </td>
                    </tr>
                ))}
            </tbody>
        </table>
    )
}

export default function DeveloperWebhooks({ onLocked }) {
    const qc = useQueryClient()
    const [url, setUrl] = useState('')
    const [description, setDescription] = useState('')
    const [events, setEvents] = useState(['order.paid'])
    const [busy, setBusy] = useState(false)
    const [reveal, setReveal] = useState(null)
    const [openLog, setOpenLog] = useState(null)
    const [testResult, setTestResult] = useState({}) // endpointId -> { ok, text }

    const { data: endpoints = [], isLoading, error } = useQuery({
        queryKey: ['admin', 'developer', 'webhooks'],
        queryFn: async () => {
            try {
                return (await developerAPI.listWebhooks()).data?.endpoints || []
            } catch (err) {
                if (isLocked(err)) onLocked?.()
                throw err
            }
        },
        retry: false,
    })

    const refresh = () => qc.invalidateQueries({ queryKey: ['admin', 'developer', 'webhooks'] })
    const toggleEvent = (ev) => setEvents((cur) => (cur.includes(ev) ? cur.filter((x) => x !== ev) : [...cur, ev]))

    const create = async (e) => {
        e.preventDefault()
        if (!/^https:\/\//i.test(url.trim())) return toast.error('The URL must start with https://')
        if (!events.length) return toast.error('Pick at least one event')
        setBusy(true)
        try {
            const res = await developerAPI.createWebhook({ url: url.trim(), events, description: description.trim() })
            setReveal({ title: 'Webhook created. Signing secret:', secret: res.data.secret })
            setUrl(''); setDescription('')
            refresh()
        } catch (err) {
            toast.error(apiError(err, 'Could not create the webhook'))
        } finally {
            setBusy(false)
        }
    }

    const test = async (ep) => {
        try {
            const res = await developerAPI.testWebhook(ep.id)
            const r = res.data?.result || {}
            setTestResult((cur) => ({ ...cur, [ep.id]: { ok: !!r.ok, text: r.ok ? `Delivered (HTTP ${r.status})` : `Failed: ${r.error || 'unknown error'}` } }))
            qc.invalidateQueries({ queryKey: ['admin', 'developer', 'deliveries', ep.id] })
        } catch (err) {
            toast.error(apiError(err, 'Could not send the test event'))
        }
    }

    const setActive = async (ep, active) => {
        try {
            await developerAPI.updateWebhook(ep.id, { active })
            toast.success(active ? 'Webhook enabled' : 'Webhook paused')
            refresh()
        } catch (err) {
            toast.error(apiError(err, 'Could not update the webhook'))
        }
    }

    const remove = async (ep) => {
        if (window.confirm && !window.confirm(`Delete the webhook for ${ep.url}?`)) return
        try {
            await developerAPI.deleteWebhook(ep.id)
            toast.success('Webhook deleted')
            refresh()
        } catch (err) {
            toast.error(apiError(err, 'Could not delete the webhook'))
        }
    }

    const rotateSecret = async (ep) => {
        if (window.confirm && !window.confirm('Rotate the signing secret? Your receiver must be updated with the new one.')) return
        try {
            const res = await developerAPI.rotateWebhookSecret(ep.id)
            setReveal({ title: 'New signing secret:', secret: res.data.secret })
        } catch (err) {
            toast.error(apiError(err, 'Could not rotate the secret'))
        }
    }

    return (
        <div data-testid="dev-webhooks">
            {reveal && <DeveloperSecretReveal title={reveal.title} secret={reveal.secret} hint="Use it to verify the X-BestoDine-Signature header. It is shown only once." onClose={() => setReveal(null)} testId="dev-webhook-secret" />}

            <form onSubmit={create} className="mb-6 rounded-[24px] border border-[#E5E0D8] bg-white p-4">
                <div className="text-[15px] font-[700] text-[#3B2A1A] mb-3">Add a webhook endpoint</div>
                <div className="grid gap-3 md:grid-cols-2">
                    <label className="text-[13px] font-[700] text-[#3B2A1A]">
                        Endpoint URL (https only)
                        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.com/bestodine-hook"
                            className="mt-1 w-full rounded-full border border-[#E5E0D8] px-4 py-2 text-[13px] font-normal focus:outline-none focus:border-[#D96C00]" data-testid="dev-wh-url" />
                    </label>
                    <label className="text-[13px] font-[700] text-[#3B2A1A]">
                        Description (optional)
                        <input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={200}
                            className="mt-1 w-full rounded-full border border-[#E5E0D8] px-4 py-2 text-[13px] font-normal focus:outline-none focus:border-[#D96C00]" data-testid="dev-wh-desc" />
                    </label>
                </div>
                <fieldset className="mt-3">
                    <legend className="text-[13px] font-[700] text-[#3B2A1A] mb-1">Events</legend>
                    <div className="flex flex-wrap gap-x-5 gap-y-1">
                        {Object.entries(EVENT_LABELS).map(([ev, label]) => (
                            <label key={ev} className="inline-flex items-center gap-2 text-[13px] text-[#3B2A1A]">
                                <input type="checkbox" checked={events.includes(ev)} onChange={() => toggleEvent(ev)} data-testid={`dev-event-${ev}`} />
                                {label}
                            </label>
                        ))}
                    </div>
                </fieldset>
                <button type="submit" disabled={busy} className="mt-4 rounded-full bg-[#FE8301] px-4 py-2 text-[13px] font-[700] text-white hover:bg-[#D96C00] disabled:opacity-60" data-testid="dev-wh-create">
                    {busy ? 'Adding...' : 'Add endpoint'}
                </button>
            </form>

            {isLoading && <div className="text-[#8F6F50] text-[14px]">Loading webhooks...</div>}
            {error && !isLocked(error) && <div className="text-[#F04438] text-[14px]">{apiError(error, 'Could not load webhooks')}</div>}
            {!isLoading && !error && endpoints.length === 0 && <div className="text-[#8F6F50] text-[14px]" data-testid="dev-wh-empty">No webhook endpoints yet.</div>}

            <div className="space-y-3">
                {endpoints.map((ep) => (
                    <div key={ep.id} className="rounded-[24px] border border-[#E5E0D8] bg-white" data-testid={`dev-wh-row-${ep.id}`}>
                        <div className="flex flex-wrap items-start justify-between gap-3 p-4">
                            <div className="min-w-0">
                                <div className="break-all text-[14px] font-[700]">{ep.url}</div>
                                {ep.description && <div className="text-[12px] text-[#8F6F50]">{ep.description}</div>}
                                <div className="mt-1 text-[12px] text-[#8F6F50]">{(ep.events || []).map((e) => EVENT_LABELS[e] || e).join(', ')}</div>
                                {!ep.active && ep.disabledAt && (
                                    <div className="mt-2 rounded-[20px] bg-white border border-[#F04438] px-3 py-2 text-[12px] text-[#F04438]" data-testid={`dev-wh-disabled-${ep.id}`}>
                                        Disabled {fmt(ep.disabledAt)}. {ep.disabledReason}
                                    </div>
                                )}
                                {testResult[ep.id] && (
                                    <div className={`mt-2 text-[12px] ${testResult[ep.id].ok ? 'text-[#12B76A]' : 'text-[#F04438]'}`} data-testid={`dev-wh-test-${ep.id}`}>{testResult[ep.id].text}</div>
                                )}
                            </div>
                            <div className="flex flex-wrap items-center gap-3 text-[13px] font-[700]">
                                <span className={`rounded-full px-2 py-0.5 text-[12px] ${ep.active ? 'bg-white border border-[#12B76A] text-[#12B76A]' : 'bg-white border border-[#D0D5DD] text-[#8F6F50]'}`}>{ep.active ? 'Active' : 'Paused'}</span>
                                <button type="button" onClick={() => test(ep)} className="text-[#FE8301]" data-testid={`dev-wh-send-test-${ep.id}`}>Send test</button>
                                <button type="button" onClick={() => setOpenLog(openLog === ep.id ? null : ep.id)} className="text-[#FE8301]" data-testid={`dev-wh-log-${ep.id}`}>Deliveries</button>
                                <button type="button" onClick={() => setActive(ep, !ep.active)} className="text-[#3B2A1A]" data-testid={`dev-wh-toggle-${ep.id}`}>{ep.active ? 'Pause' : 'Enable'}</button>
                                <button type="button" onClick={() => rotateSecret(ep)} className="text-[#3B2A1A]">Rotate secret</button>
                                <button type="button" onClick={() => remove(ep)} className="text-[#F04438]" data-testid={`dev-wh-delete-${ep.id}`}>Delete</button>
                            </div>
                        </div>
                        {openLog === ep.id && <div className="border-t border-[#EFE9E0] overflow-x-auto"><DeliveryLog endpoint={ep} /></div>}
                    </div>
                ))}
            </div>
        </div>
    )
}
