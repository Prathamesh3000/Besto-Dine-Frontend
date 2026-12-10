import React, { useState } from 'react'
import { followupAPI } from '../../../utils/api'
import { errorMessage } from './redeemUtils'

export const REASON_MIN = 3
export const REASON_MAX = 200

/** Owner-only confirm dialog: a reason is required before a redemption can be voided. */
export default function VoidRedemptionModal({ voucher, onClose, onVoided }) {
    const [reason, setReason] = useState('')
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const trimmed = reason.trim()
    const valid = trimmed.length >= REASON_MIN && trimmed.length <= REASON_MAX

    const submit = async (e) => {
        e?.preventDefault()
        if (!valid || busy) return
        setBusy(true); setError('')
        try {
            const res = await followupAPI.voidRedemption(voucher.id, trimmed)
            onVoided(res.data?.voucher || null)
        } catch (err) {
            setError(errorMessage(err))
            setBusy(false)
        }
    }

    return (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Void redemption" data-testid="void-modal">
            <form onSubmit={submit} className="bg-white rounded-[20px] shadow-xl w-full max-w-md p-5 space-y-3">
                <h3 className="text-base font-semibold text-gray-900">Void redemption</h3>
                <p className="text-sm text-[#8F6F50]">
                    Code <span className="font-mono">{voucher.code}</span> will be redeemable again. This is recorded in the log with your reason.
                </p>
                <div>
                    <label htmlFor="void-reason" className="block text-sm text-[#3B2A1A]">Reason (required)</label>
                    <textarea id="void-reason" value={reason} maxLength={REASON_MAX} rows={3} onChange={e => setReason(e.target.value)}
                        className="w-full border border-[#E5E0D8] rounded-lg px-3 py-2 text-sm" />
                    <p className="text-xs text-[#8F6F50] mt-1" data-testid="void-reason-count">{trimmed.length}/{REASON_MAX} (at least {REASON_MIN})</p>
                </div>
                {error && <div role="alert" data-testid="void-error" className="rounded bg-red-50 border border-red-200 text-red-800 text-sm px-3 py-2">{error}</div>}
                <div className="flex justify-end gap-2">
                    <button type="button" onClick={onClose} disabled={busy} className="px-3 py-1.5 rounded-lg border border-[#E5E0D8] text-sm">Cancel</button>
                    <button type="submit" disabled={!valid || busy} className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-sm disabled:opacity-50">{busy ? 'Voiding...' : 'Void redemption'}</button>
                </div>
            </form>
        </div>
    )
}
