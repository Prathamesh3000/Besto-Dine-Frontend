import React, { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Plus, Pause, Play, Pencil, Trash2 } from 'lucide-react'
import { incentiveAPI } from '../../../utils/api'
import { apiMessage, deleteErrorMessage, isLockedError, money, CAMPAIGN_STATUS_STYLE } from '../../../utils/incentives'
import IncentiveCampaignModal from './IncentiveCampaignModal'

export default function IncentiveCampaigns({ menuItems = [], branches = [], onLocked }) {
    const qc = useQueryClient()
    const [modal, setModal] = useState(null) // null | 'new' | campaign
    const [deleteError, setDeleteError] = useState('')

    const { data: campaigns, isLoading, error, refetch } = useQuery({
        queryKey: ['admin', 'incentives', 'campaigns'],
        queryFn: async () => {
            try {
                const res = await incentiveAPI.getCampaigns()
                return res.data?.campaigns || []
            } catch (err) {
                if (isLockedError(err)) onLocked?.(err)
                throw err
            }
        },
        retry: false,
    })

    const refresh = () => qc.invalidateQueries({ queryKey: ['admin', 'incentives'] })

    const save = async (payload) => {
        const creating = modal === 'new'
        if (creating) await incentiveAPI.createCampaign(payload)
        else await incentiveAPI.updateCampaign(modal._id, payload)
        toast.success(creating ? 'Campaign created' : 'Campaign updated')
        setModal(null)
        refresh()
    }

    const togglePause = async (c) => {
        try {
            await incentiveAPI.updateCampaign(c._id, { status: c.status === 'paused' ? 'active' : 'paused' })
            toast.success(c.status === 'paused' ? 'Campaign resumed' : 'Campaign paused')
            refresh()
        } catch (err) {
            toast.error(apiMessage(err, 'Could not update the campaign'))
        }
    }

    const remove = async (c) => {
        setDeleteError('')
        if (typeof window !== 'undefined' && window.confirm && !window.confirm(`Delete "${c.name}"?`)) return
        try {
            await incentiveAPI.deleteCampaign(c._id)
            toast.success('Campaign deleted')
            refresh()
        } catch (err) {
            setDeleteError(deleteErrorMessage(err))
        }
    }

    const itemName = (id) => menuItems.find(m => String(m._id) === String(id?._id || id))?.name

    return (
        <div>
            <div className="flex items-center justify-between mb-4">
                <p className="text-[13px] text-[#8F6F50]">Earned when the item is served and the order is paid. Flat rate per item.</p>
                <button type="button" onClick={() => setModal('new')} className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#FE8301] text-white text-[13px] font-[700] hover:bg-[#D96C00]">
                    <Plus size={16} /> New campaign
                </button>
            </div>

            {deleteError && (
                <div className="mb-4 p-3 rounded-[20px] bg-white border border-[#E5A100] text-[13px] text-[#E5A100]" role="alert" data-testid="inc-delete-error">{deleteError}</div>
            )}

            {isLoading && <p className="text-[#8F6F50] text-[14px]" data-testid="inc-loading">Loading campaigns...</p>}
            {error && !isLockedError(error) && (
                <div className="p-4 rounded-[20px] bg-white border border-[#F04438] text-[#F04438] text-[14px]" role="alert">
                    {apiMessage(error, 'Could not load campaigns')}{' '}
                    <button type="button" className="underline font-[700]" onClick={() => refetch()}>Retry</button>
                </div>
            )}
            {!isLoading && !error && campaigns?.length === 0 && (
                <div className="p-8 text-center text-[#8F6F50] bg-white rounded-[24px] border border-[#E5E0D8]" data-testid="inc-empty">
                    No campaigns yet. Create one to start rewarding staff for pushing specific items.
                </div>
            )}

            {campaigns?.length > 0 && (
                <div className="rounded-[24px] border border-[#E5E0D8] bg-white overflow-x-auto text-[#3B2A1A]">
                    <table className="w-full text-left text-[13px]">
                        <thead className="bg-white border-b border-dashed border-[#E5E0D8] text-[11px] uppercase tracking-wide text-[#8F6F50] font-[700]">
                            <tr>
                                <th className="p-3">Campaign</th><th className="p-3">Items</th><th className="p-3">Rate</th>
                                <th className="p-3">Dates</th><th className="p-3">Status</th><th className="p-3">Spent / budget</th>
                                <th className="p-3">Qty earned</th><th className="p-3 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {campaigns.map(c => (
                                <tr key={c._id} className="border-b border-[#EFE9E0] hover:shadow-[inset_3px_0_0_#FE8301]" data-testid="inc-campaign-row">
                                    <td className="p-3 font-[700]">{c.name}</td>
                                    <td className="p-3 text-[#8F6F50]" title={(c.items || []).map(itemName).filter(Boolean).join(', ')}>
                                        {(c.items || []).length} item{(c.items || []).length === 1 ? '' : 's'}
                                    </td>
                                    <td className="p-3">{money(c.rule?.ratePerItem)}</td>
                                    <td className="p-3 whitespace-nowrap">{String(c.startDate).slice(0, 10)} to {String(c.endDate).slice(0, 10)}</td>
                                    <td className="p-3">
                                        <span className={`text-[11px] font-[700] px-2.5 py-0.5 rounded-full border capitalize ${CAMPAIGN_STATUS_STYLE[c.status] || CAMPAIGN_STATUS_STYLE.ended}`}>{c.status}</span>
                                    </td>
                                    <td className="p-3">{money(c.spent)} / {c.budgetCap ? money(c.budgetCap) : 'no cap'}</td>
                                    <td className="p-3">{c.quantityEarned || 0}</td>
                                    <td className="p-3">
                                        <div className="flex justify-end gap-2">
                                            <button type="button" aria-label={`${c.status === 'paused' ? 'Resume' : 'Pause'} ${c.name}`} onClick={() => togglePause(c)} className="w-9 h-9 inline-flex items-center justify-center rounded-full border border-[#E5E0D8] text-[#8F6F50] hover:border-[#D96C00] hover:text-[#D96C00]">
                                                {c.status === 'paused' ? <Play size={15} /> : <Pause size={15} />}
                                            </button>
                                            <button type="button" aria-label={`Edit ${c.name}`} onClick={() => setModal(c)} className="w-9 h-9 inline-flex items-center justify-center rounded-full border border-[#E5E0D8] text-[#8F6F50] hover:border-[#D96C00] hover:text-[#D96C00]"><Pencil size={15} /></button>
                                            <button type="button" aria-label={`Delete ${c.name}`} onClick={() => remove(c)} className="w-9 h-9 inline-flex items-center justify-center rounded-full border border-[#E5E0D8] text-[#F04438] hover:border-[#F04438]"><Trash2 size={15} /></button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {modal && (
                <IncentiveCampaignModal
                    campaign={modal === 'new' ? null : modal}
                    menuItems={menuItems}
                    branches={branches}
                    onSave={save}
                    onClose={() => setModal(null)}
                />
            )}
        </div>
    )
}
