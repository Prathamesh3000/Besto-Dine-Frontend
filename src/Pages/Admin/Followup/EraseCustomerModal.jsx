import React, { useState } from 'react'
import { followupAPI } from '../../../utils/api'
import { REASON_MIN, REASON_MAX } from './VoidRedemptionModal'

/** Owner-only confirm dialog: a reason is required before a customer's data is erased. */
export default function EraseCustomerModal({ customerKey, onClose, onErased }) {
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
            const res = await followupAPI.eraseContact(customerKey, trimmed)
            onErased(res.data?.erased || null)
        } catch (err) {
            setError(err.response?.status === 404
                ? 'This customer was already erased.'
                : (err.response?.data?.message || 'Could not erase this customer. Please try again.'))
            setBusy(false)
        }
    }

    return (
        <div className="fixed inset-0 z-[60] bg-black/40 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Erase customer data" data-testid="erase-modal">
            <form onSubmit={submit} className="bg-white rounded-[20px] shadow-xl w-full max-w-md p-5 space-y-3">
                <h3 className="text-base font-semibold text-gray-900">Erase this customer's data</h3>
                <div className="text-sm text-[#8F6F50] space-y-2">
                    <p>This cannot be undone. These are erased: name, phone data, birthday and anniversary, queued messages and unused codes.</p>
                    <p>A hash-only record is kept so a STOP request still holds. It cannot be read back as a phone number.</p>
                </div>
                <div>
                    <label htmlFor="erase-reason" className="block text-sm text-[#3B2A1A]">Reason (required)</label>
                    <textarea id="erase-reason" value={reason} maxLength={REASON_MAX} rows={3} onChange={e => setReason(e.target.value)}
                        className="w-full border border-[#E5E0D8] rounded-lg px-3 py-2 text-sm" />
                    <p className="text-xs text-[#8F6F50] mt-1" data-testid="erase-reason-count">{trimmed.length}/{REASON_MAX} (at least {REASON_MIN})</p>
                </div>
                {error && <div role="alert" data-testid="erase-error" className="rounded bg-red-50 border border-red-200 text-red-800 text-sm px-3 py-2">{error}</div>}
                <div className="flex justify-end gap-2">
                    <button type="button" onClick={onClose} disabled={busy} className="px-3 py-1.5 rounded-lg border border-[#E5E0D8] text-sm">Cancel</button>
                    <button type="submit" disabled={!valid || busy} className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-sm disabled:opacity-50">{busy ? 'Erasing...' : 'Erase data'}</button>
                </div>
            </form>
        </div>
    )
}
