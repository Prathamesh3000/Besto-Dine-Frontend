import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Plus, Gift } from 'lucide-react'
import toast from 'react-hot-toast'
import { followupAPI } from '../../../utils/api'
import OfferModal from './OfferModal'
import { STATUS_FILTERS, occasionLabel, stateInfo, formatValidity, termsSummary } from './offerUtils'

export default function OffersTab() {
    const [status, setStatus] = useState('')
    const [offers, setOffers] = useState([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [tick, setTick] = useState(0)
    const [modal, setModal] = useState(null) // null | { offer }
    const [confirmArchive, setConfirmArchive] = useState(null)
    const [busyId, setBusyId] = useState(null)
    const reqId = useRef(0)

    useEffect(() => {
        const id = ++reqId.current
        setLoading(true)
        const params = { page: 1, limit: 100 }
        if (status) params.status = status
        followupAPI.listOffers(params)
            .then(res => { if (id === reqId.current) { setOffers(res.data?.offers || []); setError('') } })
            .catch(err => { if (id === reqId.current) setError(err.response?.data?.message || 'Could not load offers.') })
            .finally(() => { if (id === reqId.current) setLoading(false) })
    }, [status, tick])

    const reload = useCallback(() => setTick(t => t + 1), [])

    const change = async (offer, action) => {
        setBusyId(offer.id)
        try {
            await followupAPI.setOfferStatus(offer.id, action)
            toast.success(action === 'activate' ? 'Offer activated' : action === 'pause' ? 'Offer paused' : 'Offer archived')
            setConfirmArchive(null)
            reload()
        } catch (err) {
            toast.error(err.response?.data?.message || 'Could not update the offer.')
        } finally { setBusyId(null) }
    }

    const btn = 'px-3 py-1.5 text-[12px] rounded-lg border border-[#E5E0D8] disabled:opacity-50'
    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2" role="group" aria-label="Filter offers">
                    {STATUS_FILTERS.map(f => (
                        <button key={f.id || 'all'} type="button" aria-pressed={status === f.id} onClick={() => setStatus(f.id)}
                            className={`px-3 py-1.5 text-[12px] rounded-full border ${status === f.id ? 'bg-white text-[#D96C00] border-[#D96C00]' : 'border-[#E5E0D8] text-[#8F6F50]'}`}>
                            {f.label}
                        </button>
                    ))}
                </div>
                <button type="button" onClick={() => setModal({ offer: null })} className="flex items-center gap-1 px-4 py-2 text-[13px] rounded-lg bg-[#FE8301] text-white">
                    <Plus size={14} /> New offer
                </button>
            </div>

            {error && (
                <div className="rounded-lg bg-red-50 border border-red-100 p-3 text-[13px] text-red-700 flex items-center justify-between" role="alert">
                    <span>{error}</span>
                    <button type="button" onClick={reload} className="underline">Retry</button>
                </div>
            )}

            {loading ? (
                <div className="space-y-3" data-testid="offers-skeleton">
                    {[0, 1, 2].map(i => <div key={i} className="h-24 rounded-[20px] bg-gray-100 animate-pulse" />)}
                </div>
            ) : !error && offers.length === 0 ? (
                <div className="text-center py-12 border border-dashed border-[#E5E0D8] rounded-[20px]" data-testid="offers-empty">
                    <Gift className="mx-auto text-[#8F6F50] mb-2" size={28} />
                    <p className="text-[14px] font-semibold text-[#3B2A1A]">{status ? 'No offers with this status' : 'No offers yet'}</p>
                    <p className="text-[13px] text-[#8F6F50] max-w-md mx-auto mt-1">
                        An offer is a deal you send to customers who agreed to hear from you, for example a free dessert for a birthday.
                        Each customer gets their own code, and you check it when they come in.
                    </p>
                    <button type="button" onClick={() => setModal({ offer: null })} className="mt-4 px-4 py-2 text-[13px] rounded-lg bg-[#FE8301] text-white">Create your first offer</button>
                </div>
            ) : (
                <ul className="space-y-3">
                    {offers.map(o => {
                        const st = stateInfo(o.state)
                        const c = o.counts || {}
                        return (
                            <li key={o.id} className="border border-[#E5E0D8] rounded-[20px] p-4 bg-white" data-testid={`offer-${o.id}`}>
                                <div className="flex flex-wrap items-center gap-2">
                                    <h3 className="text-[15px] font-bold text-[#3B2A1A]">{o.title}</h3>
                                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-purple-50 text-purple-700">{occasionLabel(o.occasion)}</span>
                                    <span className={`text-[11px] px-2 py-0.5 rounded-full ${st.tone}`} data-testid={`state-${o.id}`}>{st.label}</span>
                                </div>
                                <p className="text-[12px] text-[#8F6F50] mt-1">{formatValidity(o.validFrom, o.validTo)}</p>
                                <p className="text-[12px] text-[#8F6F50]">{termsSummary(o.terms)}</p>
                                <div className="flex flex-wrap gap-4 text-[12px] text-[#3B2A1A] mt-2">
                                    <span>Queued <b>{c.queued ?? 0}</b></span>
                                    <span>Opened <b>{c.opened ?? 0}</b></span>
                                    <span>Marked sent <b>{c.markedSent ?? 0}</b></span>
                                    {c.sent > 0 && <span>Sent (test) <b>{c.sent}</b></span>}
                                    <span>Redeemed <b>{c.redeemed ?? 0}</b></span>
                                </div>
                                <div className="flex flex-wrap gap-2 mt-3">
                                    {o.status !== 'archived' && <button type="button" className={btn} onClick={() => setModal({ offer: o })}>Edit</button>}
                                    {(o.status === 'draft' || o.status === 'paused') && (
                                        <button type="button" className={btn} disabled={busyId === o.id} onClick={() => change(o, 'activate')}>Activate</button>
                                    )}
                                    {(o.state === 'live' || o.state === 'upcoming') && (
                                        <button type="button" className={btn} disabled={busyId === o.id} onClick={() => change(o, 'pause')}>Pause</button>
                                    )}
                                    {o.status !== 'archived' && (
                                        <button type="button" className={`${btn} text-red-600`} onClick={() => setConfirmArchive(o)}>Archive</button>
                                    )}
                                </div>
                            </li>
                        )
                    })}
                </ul>
            )}

            {modal && (
                <OfferModal offer={modal.offer} onClose={() => setModal(null)} onSaved={() => { setModal(null); reload() }} />
            )}

            {confirmArchive && (
                <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Archive offer">
                    <div className="bg-white rounded-2xl w-full max-w-sm p-5 space-y-3">
                        <h2 className="text-[16px] font-bold">Archive this offer?</h2>
                        <p className="text-[13px] text-[#8F6F50]">
                            &quot;{confirmArchive.title}&quot; will be hidden from sending and codes customers have not used yet will stop working. This cannot be undone.
                        </p>
                        <div className="flex justify-end gap-2">
                            <button type="button" className={btn} onClick={() => setConfirmArchive(null)}>Cancel</button>
                            <button type="button" className="px-3 py-1.5 text-[12px] rounded-lg bg-red-600 text-white disabled:opacity-50" disabled={busyId === confirmArchive.id}
                                onClick={() => change(confirmArchive, 'archive')}>Archive offer</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}
