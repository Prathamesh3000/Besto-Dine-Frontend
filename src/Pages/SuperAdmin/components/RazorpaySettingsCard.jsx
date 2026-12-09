import React, { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import api from '../../../utils/api'
import { useAuth } from '../../../Context/AuthContext'

const URL = '/superadmin/settings/razorpay'
const input = 'mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-[13px] disabled:bg-gray-50'

/**
 * The platform's Razorpay account for restaurant SUBSCRIPTION payments. Owner-level super admin only.
 * Secrets are write-only: the server returns the key ID and the last 4 characters of the secret.
 */
export default function RazorpaySettingsCard() {
    const { user } = useAuth()
    const allowed = user?.role === 'superadmin' && user?.superadminLevel === 'full'
    const [data, setData] = useState(null)
    const [form, setForm] = useState({ keyId: '', keySecret: '', webhookSecret: '' })
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')

    const apply = (d) => {
        setData(d)
        setForm({ keyId: d?.saved?.keyId || '', keySecret: '', webhookSecret: '' })
    }

    useEffect(() => {
        if (!allowed) return undefined
        let alive = true
        api.get(URL)
            .then((r) => { if (alive) apply(r.data) })
            .catch((e) => { if (alive) setError(e?.response?.data?.message || 'Could not load the Razorpay settings.') })
        return () => { alive = false }
    }, [allowed])

    if (!allowed) return null

    const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
    const keyId = form.keyId.trim()
    const sameKey = !!data?.saved && data.saved.keyId === keyId

    const save = async (e) => {
        e.preventDefault()
        setError('')
        if (!/^rzp_(test|live)_/.test(keyId)) { setError('Key ID must start with rzp_live_ or rzp_test_.'); return }
        if (!form.keySecret.trim() && !sameKey) { setError('Enter the key secret.'); return }
        const changingAccount = keyId !== (data?.active?.keyId || '')
        if (changingAccount && !window.confirm('Collect subscription payments with this Razorpay key from now on?\n\nPlans are re-created on this account. Subscriptions already running on the old account keep charging there.')) return
        setBusy(true)
        try {
            const body = { keyId }
            if (form.keySecret.trim()) body.keySecret = form.keySecret.trim()
            if (form.webhookSecret.trim()) body.webhookSecret = form.webhookSecret.trim()
            const r = await api.put(URL, body)
            apply(r.data)
            toast.success('Razorpay keys checked and saved')
        } catch (err) {
            setError(err?.response?.data?.message || 'Could not save the Razorpay keys.')
        } finally { setBusy(false) }
    }

    const remove = async () => {
        if (!window.confirm('Remove the saved keys? Subscription payments go back to the keys set on the server.')) return
        setBusy(true); setError('')
        try {
            const r = await api.delete(URL)
            apply(r.data)
            toast.success('Saved keys removed')
        } catch (err) {
            setError(err?.response?.data?.message || 'Could not remove the keys.')
        } finally { setBusy(false) }
    }

    const active = data?.active
    const locked = busy || !data || data.canStore === false

    return (
        <section className="bg-white border border-gray-200 rounded-xl p-4 mb-5 space-y-3" aria-label="Razorpay settings" data-testid="razorpay-card">
            <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[15px] font-bold text-[#1A181B]">Razorpay for subscription payments</h2>
                {active && (
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${!active.configured ? 'bg-red-50 text-red-700' : active.mode === 'live' ? 'bg-green-50 text-green-700' : 'bg-amber-50 text-amber-800'}`} data-testid="razorpay-status">
                        {!active.configured ? 'Not configured' : `${active.mode === 'live' ? 'Live' : 'Test mode'} · ${active.source === 'saved' ? 'saved here' : 'from server settings'}`}
                    </span>
                )}
            </div>
            <p className="text-[12px] text-gray-500">Restaurant owners pay their BestoDine subscription into this account.</p>
            {data?.canStore === false && (
                <p className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-[12px] text-amber-900" role="alert">
                    Keys cannot be saved yet: set FOLLOWUP_CREDENTIALS_KEY on the server first.
                </p>
            )}
            <form onSubmit={save} className="grid grid-cols-1 md:grid-cols-3 gap-3" noValidate>
                <label className="block text-[12px] font-semibold text-gray-600">Key ID
                    <input aria-label="Key ID" className={input} value={form.keyId} onChange={set('keyId')} disabled={locked} placeholder="rzp_live_..." autoComplete="off" />
                </label>
                <label className="block text-[12px] font-semibold text-gray-600">Key secret
                    <input aria-label="Key secret" type="password" className={input} value={form.keySecret} onChange={set('keySecret')} disabled={locked} autoComplete="new-password" />
                    {data?.saved && <span className="block font-normal text-gray-500">Saved, ends with {data.saved.secretLast4}. Leave blank to keep it.</span>}
                </label>
                <label className="block text-[12px] font-semibold text-gray-600">Webhook secret
                    <input aria-label="Webhook secret" type="password" className={input} value={form.webhookSecret} onChange={set('webhookSecret')} disabled={locked} autoComplete="new-password" />
                    {data?.saved?.webhookSecretSet && <span className="block font-normal text-gray-500">Saved. Leave blank to keep it.</span>}
                </label>
                {error && <p className="md:col-span-3 text-red-600 text-[13px]" role="alert">{error}</p>}
                <div className="md:col-span-3 flex flex-wrap justify-end gap-2">
                    {data?.saved && <button type="button" onClick={remove} disabled={busy} className="px-3 py-2 text-[13px] rounded-lg border border-red-200 text-red-700 disabled:opacity-50">Remove saved keys</button>}
                    <button type="submit" disabled={locked} className="px-4 py-2 text-[13px] rounded-lg bg-[#1A181B] text-white disabled:opacity-50">{busy ? 'Checking...' : 'Check and save'}</button>
                </div>
            </form>
        </section>
    )
}
