import React, { useCallback, useEffect, useState } from 'react'
import { X } from 'lucide-react'
import toast from 'react-hot-toast'
import { followupAPI } from '../../../utils/api'
import { useAuth } from '../../../Context/AuthContext'
import EraseCustomerModal from './EraseCustomerModal'
import MonthDayPicker from './MonthDayPicker'
import { completeMonthDay, consentBadge, formatDate, formatINR, formatMonthDay, sourceLabel, actionLabel } from './followupUtils'

export default function CustomerDrawer({ customerKey, onClose, onChanged }) {
    const { user } = useAuth()
    const isOwner = user?.isTenantOwner === true
    const [showErase, setShowErase] = useState(false)
    const [customer, setCustomer] = useState(null)
    const [error, setError] = useState('')
    const [busy, setBusy] = useState(false)
    const [birthday, setBirthday] = useState(null)
    const [anniversary, setAnniversary] = useState(null)

    const apply = useCallback((c) => {
        setCustomer(c)
        setBirthday(c?.birthday || null)
        setAnniversary(c?.anniversary || null)
    }, [])

    useEffect(() => {
        let alive = true
        followupAPI.getCustomer(customerKey)
            .then(res => { if (alive) apply(res.data?.customer) })
            .catch(err => { if (alive) setError(err.response?.data?.message || 'Could not load this customer.') })
        return () => { alive = false }
    }, [customerKey, apply])

    const status = customer?.consent?.status
    const suppressed = status === 'suppressed'
    const granted = status === 'granted'
    const canGrant = !!customer && !suppressed && (status === 'not_asked' || status === 'withdrawn')

    const setConsent = async (action) => {
        setBusy(true); setError('')
        try {
            const res = await followupAPI.setConsent(customerKey, action)
            apply(res.data?.customer)
            onChanged?.()
            toast.success(action === 'granted' ? 'Recorded: customer agreed' : 'Recorded: customer asked to stop')
        } catch (err) {
            setError(err.response?.data?.message || 'Could not save.')
        } finally { setBusy(false) }
    }

    const saveDates = async () => {
        const b = completeMonthDay(birthday)
        const a = completeMonthDay(anniversary)
        if (b === undefined || a === undefined) { setError('Pick both month and day, or clear the date.'); return }
        setBusy(true); setError('')
        try {
            const res = await followupAPI.updateContact(customerKey, { birthday: b, anniversary: a })
            apply(res.data?.customer)
            onChanged?.()
            toast.success('Dates saved')
        } catch (err) {
            setError(err.response?.data?.message || 'Could not save.')
        } finally { setBusy(false) }
    }

    const badge = customer ? consentBadge(customer.consent) : null
    const btn = 'px-3 py-2 text-[13px] rounded-lg border disabled:opacity-50'
    return (
        <div className="fixed inset-0 z-50 bg-black/40 flex justify-end" role="dialog" aria-modal="true" aria-label="Customer details">
            <div className="bg-white w-full max-w-md h-full overflow-y-auto p-5 space-y-5">
                <div className="flex items-center justify-between">
                    <h2 className="text-[17px] font-bold text-[#3B2A1A]">{customer?.name || 'Customer'}</h2>
                    <button type="button" aria-label="Close" onClick={onClose}><X size={18} /></button>
                </div>
                {error && <p className="text-red-600 text-[13px]" role="alert">{error}</p>}
                {!customer && !error && <p className="text-[#8F6F50] text-[13px]">Loading...</p>}
                {customer && (
                    <>
                        <div className="text-[13px] text-[#3B2A1A] space-y-1">
                            <p>{customer.phone}</p>
                            <p>Visits: {customer.visits} · Spend: {formatINR(customer.totalSpent)} · Last visit: {formatDate(customer.lastVisit)}</p>
                            <p>Consent: <span data-testid="drawer-badge" className="font-semibold">{badge.label}</span></p>
                        </div>

                        {suppressed ? (
                            <p className="text-[13px] rounded-lg bg-white text-[#F04438] border border-[#F04438] p-3" data-testid="suppressed-note">
                                Customer opted out. They must opt in themselves.
                            </p>
                        ) : (
                            <div className="flex flex-wrap gap-2">
                                {canGrant && (
                                    <button type="button" disabled={busy} onClick={() => setConsent('granted')} className={`${btn} bg-[#FE8301] text-white`}>Customer agreed</button>
                                )}
                                {granted && (
                                    <button type="button" disabled={busy} onClick={() => setConsent('withdrawn')} className={`${btn} border-red-200 text-red-700`}>Customer asked to stop</button>
                                )}
                            </div>
                        )}

                        <div className="space-y-3">
                            <h3 className="text-[13px] font-bold text-gray-800">Birthday and anniversary</h3>
                            {!granted && <p className="text-[12px] text-[#8F6F50]">Dates can be added only after the customer agrees.</p>}
                            <div className="grid grid-cols-2 gap-3">
                                <MonthDayPicker label="Birthday" idPrefix="fu-d-bday" value={birthday} onChange={setBirthday} disabled={!granted} />
                                <MonthDayPicker label="Anniversary" idPrefix="fu-d-anniv" value={anniversary} onChange={setAnniversary} disabled={!granted} />
                            </div>
                            <p className="text-[12px] text-[#8F6F50]">Saved: birthday {formatMonthDay(customer.birthday)}, anniversary {formatMonthDay(customer.anniversary)}</p>
                            <button type="button" disabled={!granted || busy} onClick={saveDates} className={`${btn} border-[#E5E0D8]`}>Save dates</button>
                        </div>

                        <div>
                            <h3 className="text-[13px] font-bold text-gray-800 mb-2">Consent history</h3>
                            {(customer.consentHistory || []).length === 0
                                ? <p className="text-[12px] text-[#8F6F50]">No consent recorded yet.</p>
                                : (
                                    <ul className="space-y-2" data-testid="consent-history">
                                        {customer.consentHistory.map((h, i) => (
                                            <li key={i} className="text-[12px] border border-[#EFE9E0] rounded-lg p-2">
                                                <span className="font-semibold">{actionLabel(h.action)}</span> · {sourceLabel(h.source)} · {formatDate(h.at)}
                                                {h.enteredByName && <span className="text-[#8F6F50]"> · entered by {h.enteredByName}</span>}
                                            </li>
                                        ))}
                                    </ul>
                                )}
                        </div>

                        {isOwner && (
                            <div className="border-t border-[#EFE9E0] pt-4">
                                <button type="button" onClick={() => setShowErase(true)} className={`${btn} border-red-200 text-red-700`}>
                                    Erase this customer's data
                                </button>
                            </div>
                        )}
                    </>
                )}
            </div>
            {showErase && (
                <EraseCustomerModal customerKey={customerKey} onClose={() => setShowErase(false)}
                    onErased={() => { setShowErase(false); toast.success('Customer data erased'); onChanged?.(); onClose?.() }} />
            )}
        </div>
    )
}
