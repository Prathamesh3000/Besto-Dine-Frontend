import React, { useEffect, useRef, useState } from 'react'
import { Cake, Heart } from 'lucide-react'
import { followupAPI } from '../../../utils/api'
import { formatMonthDay } from './followupUtils'
import { DUE_WINDOWS, groupByDay, kindLabel } from './dueUtils'

// Birthdays and anniversaries coming up, only for customers who agreed to offers and shared a date.
// onNavigate(tabId) is optional: the page passes setTab so 'Send an offer' can open the Offers tab.
export default function DueSoonTab({ onNavigate }) {
    const [days, setDays] = useState(7)
    const [data, setData] = useState({ items: [], total: 0 })
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const reqId = useRef(0)

    useEffect(() => {
        const id = ++reqId.current
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setLoading(true)
        followupAPI.due(days)
            .then(res => {
                if (id !== reqId.current) return
                const d = res.data || {}
                setData({ items: d.items || [], total: d.total ?? (d.items || []).length })
                setError('')
            })
            .catch(err => {
                if (id !== reqId.current) return
                setError(err.response?.data?.message || 'Could not load upcoming dates.')
            })
            .finally(() => { if (id === reqId.current) setLoading(false) })
    }, [days])

    const groups = groupByDay(data.items)
    const chip = (active) => `px-3 py-1.5 rounded-full text-[12px] font-semibold border ${active ? 'bg-white text-[#D96C00] border-[#D96C00]' : 'bg-white text-[#8F6F50] border-[#E5E0D8]'}`

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Look ahead">
                {DUE_WINDOWS.map(d => (
                    <button key={d} type="button" aria-pressed={days === d} className={chip(days === d)} onClick={() => setDays(d)}>
                        Next {d} days
                    </button>
                ))}
            </div>

            {error && <p className="text-red-600 text-[13px]" role="alert">{error}</p>}
            {loading && !error && <p className="text-[#8F6F50] text-[13px]">Loading...</p>}

            {!loading && !error && groups.length === 0 && (
                <div className="p-6 text-center text-[13px] text-[#8F6F50] border border-[#EFE9E0] rounded-[20px] bg-white" data-testid="due-empty">
                    No birthdays or anniversaries in the next {days} days. Only customers who agreed to offers and shared a date appear here.
                </div>
            )}

            {!error && groups.map(g => (
                <section key={g.daysAway} data-testid={`due-group-${g.daysAway}`} className="border border-[#EFE9E0] rounded-[20px] bg-white overflow-hidden">
                    <h3 className="px-4 py-2 bg-white text-[12px] font-bold text-[#3B2A1A]">{g.label}</h3>
                    <ul>
                        {g.items.map(it => (
                            <li key={`${it.key}-${it.kind}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-t border-[#EFE9E0] text-[13px]">
                                <div className="flex items-center gap-3">
                                    {it.kind === 'anniversary' ? <Heart size={16} className="text-rose-500" aria-hidden="true" /> : <Cake size={16} className="text-amber-500" aria-hidden="true" />}
                                    <div>
                                        <p className="font-semibold text-[#3B2A1A]">{it.name || 'Guest'}</p>
                                        <p className="text-[12px] text-[#8F6F50]">
                                            {kindLabel(it.kind)} · {formatMonthDay({ month: it.month, day: it.day })} · {it.phoneMasked}
                                        </p>
                                    </div>
                                </div>
                                <button type="button" onClick={() => onNavigate?.('offers')}
                                    className="px-3 py-1.5 rounded-lg border border-[#D96C00] text-[#3B2A1A] text-[12px]">
                                    Send an offer
                                </button>
                            </li>
                        ))}
                    </ul>
                </section>
            ))}
        </div>
    )
}
