import React, { useState } from 'react'
import { X } from 'lucide-react'
import toast from 'react-hot-toast'
import { followupAPI } from '../../../utils/api'
import { OCCASIONS, DAY_NAMES, DAY_ORDER, validateOffer, buildOfferPayload, offerToForm } from './offerUtils'

const input = 'w-full border border-[#E5E0D8] rounded-lg px-3 py-2 text-[14px]'
const DESC_MAX = 500

// Create (offer = null) or edit an offer.
export default function OfferModal({ offer, onClose, onSaved }) {
    const isNew = !offer
    const [f, setF] = useState(() => offer ? offerToForm(offer) : {
        title: '', description: '', occasion: 'general', validFrom: '', validTo: '', minGuests: '0', daysOfWeek: [], note: '',
    })
    const [errors, setErrors] = useState({})
    const [saving, setSaving] = useState(false)
    const set = (k, v) => setF(p => ({ ...p, [k]: v }))
    const toggleDay = (d) => set('daysOfWeek', f.daysOfWeek.includes(d) ? f.daysOfWeek.filter(x => x !== d) : [...f.daysOfWeek, d])

    const save = async (activate) => {
        const errs = validateOffer(f, { isNew })
        setErrors(errs)
        if (Object.keys(errs).length) return
        const body = buildOfferPayload(f)
        setSaving(true)
        try {
            const res = isNew ? await followupAPI.createOffer(body) : await followupAPI.updateOffer(offer.id, body)
            let saved = res.data?.offer
            if (activate) {
                const id = saved?.id ?? offer?.id
                const r2 = await followupAPI.setOfferStatus(id, 'activate')
                saved = r2.data?.offer || saved
            }
            toast.success(activate ? 'Offer saved and activated' : 'Offer saved')
            onSaved?.(saved)
        } catch (err) {
            setErrors({ form: err.response?.data?.message || 'Could not save the offer.' })
        } finally { setSaving(false) }
    }

    const err = (k) => errors[k] && <span className="text-red-600 text-[12px] font-normal block">{errors[k]}</span>
    return (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={isNew ? 'New offer' : 'Edit offer'}>
            <form noValidate onSubmit={e => { e.preventDefault(); save(false) }} className="bg-white rounded-2xl w-full max-w-lg p-5 space-y-4 max-h-[90vh] overflow-y-auto">
                <div className="flex items-center justify-between">
                    <h2 className="text-[17px] font-bold text-[#3B2A1A]">{isNew ? 'New offer' : 'Edit offer'}</h2>
                    <button type="button" aria-label="Close" onClick={onClose}><X size={18} /></button>
                </div>
                <label className="block text-[12px] font-semibold text-[#8F6F50]">Title
                    <input className={input} maxLength={120} value={f.title} onChange={e => set('title', e.target.value)}
                        placeholder="Free sweet dish for couples celebrating a date or anniversary" />
                    {err('title')}
                </label>
                <label className="block text-[12px] font-semibold text-[#8F6F50]">Description
                    <textarea className={input} rows={3} maxLength={DESC_MAX} value={f.description} onChange={e => set('description', e.target.value)}
                        placeholder="Free birthday decoration for groups" />
                    <span className="text-[11px] text-[#8F6F50] font-normal" data-testid="desc-count">{f.description.length}/{DESC_MAX}</span>
                </label>
                <label className="block text-[12px] font-semibold text-[#8F6F50]">Occasion
                    <select className={input} value={f.occasion} onChange={e => set('occasion', e.target.value)}>
                        {OCCASIONS.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
                    </select>
                </label>
                <div className="grid grid-cols-2 gap-3">
                    <label className="block text-[12px] font-semibold text-[#8F6F50]">Valid from
                        <input className={input} type="date" value={f.validFrom} onChange={e => set('validFrom', e.target.value)} />
                        {err('validFrom')}
                    </label>
                    <label className="block text-[12px] font-semibold text-[#8F6F50]">Valid to
                        <input className={input} type="date" value={f.validTo} min={f.validFrom || undefined} onChange={e => set('validTo', e.target.value)} />
                        {err('validTo')}
                    </label>
                </div>
                <fieldset className="space-y-3 rounded-lg bg-white border border-[#EFE9E0] p-3">
                    <legend className="text-[12px] font-semibold text-[#8F6F50] px-1">Terms</legend>
                    <label className="block text-[12px] font-semibold text-[#8F6F50]">Minimum guests (0 means no minimum)
                        <input className={input} type="number" min={0} max={500} value={f.minGuests} onChange={e => set('minGuests', e.target.value)} />
                        {err('minGuests')}
                    </label>
                    <div>
                        <p className="text-[12px] font-semibold text-[#8F6F50]">Days it works (none ticked means every day)</p>
                        <div className="flex flex-wrap gap-3 mt-1">
                            {DAY_ORDER.map(d => (
                                <label key={d} className="flex items-center gap-1 text-[13px] text-gray-800">
                                    <input type="checkbox" checked={f.daysOfWeek.includes(d)} onChange={() => toggleDay(d)} />{DAY_NAMES[d]}
                                </label>
                            ))}
                        </div>
                    </div>
                    <label className="block text-[12px] font-semibold text-[#8F6F50]">Terms note
                        <input className={input} maxLength={200} value={f.note} onChange={e => set('note', e.target.value)} placeholder="For example: dine-in only" />
                    </label>
                </fieldset>
                {errors.form && <p className="text-red-600 text-[13px]" role="alert">{errors.form}</p>}
                <div className="flex flex-wrap justify-end gap-2">
                    <button type="button" onClick={onClose} className="px-4 py-2 text-[13px] rounded-lg border border-[#E5E0D8]">Cancel</button>
                    <button type="submit" disabled={saving} className="px-4 py-2 text-[13px] rounded-lg border border-[#E5E0D8] disabled:opacity-50">
                        {saving ? 'Saving...' : 'Save as draft'}
                    </button>
                    <button type="button" disabled={saving} onClick={() => save(true)} className="px-4 py-2 text-[13px] rounded-lg bg-[#FE8301] text-white disabled:opacity-50">
                        Save and activate
                    </button>
                </div>
            </form>
        </div>
    )
}
