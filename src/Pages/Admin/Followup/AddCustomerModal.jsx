import React, { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import toast from 'react-hot-toast'
import { followupAPI } from '../../../utils/api'
import { sanitizeMobileInput, mobileError } from '../../../utils/mobile'
import MonthDayPicker from './MonthDayPicker'
import { completeMonthDay } from './followupUtils'

// Staff entry of a customer. The consent tick starts UNTICKED every time and
// `agreed` is true only when staff tick it after the customer said yes.
export default function AddCustomerModal({ onClose, onSaved }) {
    const [name, setName] = useState('')
    const [phone, setPhone] = useState('')
    const [agreed, setAgreed] = useState(false)
    const [birthday, setBirthday] = useState(null)
    const [anniversary, setAnniversary] = useState(null)
    const [consentText, setConsentText] = useState('')
    const [errors, setErrors] = useState({})
    const [saving, setSaving] = useState(false)

    useEffect(() => {
        let alive = true
        followupAPI.getConsentText()
            .then(res => { if (alive) setConsentText(res.data?.text || '') })
            .catch(() => {})
        return () => { alive = false }
    }, [])

    const submit = async (e) => {
        e.preventDefault()
        const errs = {}
        if (!name.trim()) errs.name = 'Enter the customer name.'
        const me = mobileError(phone)
        if (me) errs.phone = me
        const b = completeMonthDay(birthday)
        const a = completeMonthDay(anniversary)
        if (b === undefined) errs.birthday = 'Pick both month and day, or clear it.'
        if (a === undefined) errs.anniversary = 'Pick both month and day, or clear it.'
        setErrors(errs)
        if (Object.keys(errs).length) return
        const body = { name: name.trim(), phone, agreed }
        // Dates are only kept with consent (the server also enforces this).
        if (agreed && b) body.birthday = b
        if (agreed && a) body.anniversary = a
        setSaving(true)
        try {
            const res = await followupAPI.addContact(body)
            toast.success('Customer added')
            onSaved?.(res.data?.customer)
        } catch (err) {
            setErrors({ form: err.response?.data?.message || 'Could not add the customer.' })
        } finally { setSaving(false) }
    }

    const input = 'w-full border border-[#E5E0D8] rounded-lg px-3 py-2 text-[14px]'
    return (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Add customer">
            <form onSubmit={submit} className="bg-white rounded-2xl w-full max-w-md p-5 space-y-4 max-h-[90vh] overflow-y-auto">
                <div className="flex items-center justify-between">
                    <h2 className="text-[17px] font-bold text-[#3B2A1A]">Add customer</h2>
                    <button type="button" aria-label="Close" onClick={onClose}><X size={18} /></button>
                </div>
                <label className="block text-[12px] font-semibold text-[#8F6F50]">Name
                    <input className={input} value={name} onChange={e => setName(e.target.value)} />
                    {errors.name && <span className="text-red-600 text-[12px] font-normal">{errors.name}</span>}
                </label>
                <label className="block text-[12px] font-semibold text-[#8F6F50]">Mobile number
                    <input className={input} type="tel" inputMode="numeric" placeholder="10-digit mobile" value={phone}
                        onChange={e => setPhone(sanitizeMobileInput(e.target.value))} />
                    {errors.phone && <span className="text-red-600 text-[12px] font-normal">{errors.phone}</span>}
                </label>
                <div className="rounded-lg bg-white border border-[#EFE9E0] p-3">
                    <label className="flex items-start gap-2 text-[13px] text-gray-800">
                        <input type="checkbox" className="mt-0.5" checked={agreed} onChange={e => setAgreed(e.target.checked)} />
                        <span>Customer agreed to receive offers on WhatsApp and SMS</span>
                    </label>
                    {consentText && <p className="text-[12px] text-[#8F6F50] mt-2" data-testid="consent-text">{consentText}</p>}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                        <MonthDayPicker label="Birthday" idPrefix="fu-bday" value={birthday} onChange={setBirthday} />
                        {errors.birthday && <span className="text-red-600 text-[12px]">{errors.birthday}</span>}
                    </div>
                    <div>
                        <MonthDayPicker label="Anniversary" idPrefix="fu-anniv" value={anniversary} onChange={setAnniversary} />
                        {errors.anniversary && <span className="text-red-600 text-[12px]">{errors.anniversary}</span>}
                    </div>
                </div>
                <p className="text-[11px] text-[#8F6F50]">Optional. Dates are saved only when the customer agreed. No year is stored.</p>
                {errors.form && <p className="text-red-600 text-[13px]" role="alert">{errors.form}</p>}
                <div className="flex justify-end gap-2">
                    <button type="button" onClick={onClose} className="px-4 py-2 text-[13px] rounded-lg border border-[#E5E0D8]">Cancel</button>
                    <button type="submit" disabled={saving} className="px-4 py-2 text-[13px] rounded-lg bg-[#FE8301] text-white disabled:opacity-50">
                        {saving ? 'Saving...' : 'Add customer'}
                    </button>
                </div>
            </form>
        </div>
    )
}
