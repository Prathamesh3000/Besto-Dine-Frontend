import React, { useMemo, useState } from 'react'
import { Clock, Users, Star, Calendar, Leaf, Plus } from 'lucide-react'
import { resolveImageUrl } from '../../../utils/image'

/**
 * ComboPreview - "this is how your combo will look to customers", the combo
 * counterpart of MenuItemPreview. Two views of the same draft:
 *   - Menu card  – the tile in the customer's combo list
 *   - Item page  – photos, what is included (grouped by category), availability
 * Used by the combos CSV import review (every combo, then the selected one in
 * full). Every prop may be empty - each part falls back to a placeholder.
 */
const money = (n) => `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

const VegMark = ({ type }) => (
    <span
        role="img"
        aria-label={type === 'non-veg' ? 'Non-veg' : 'Veg'}
        className={`inline-flex w-4 h-4 shrink-0 border rounded-[3px] items-center justify-center ${type === 'non-veg' ? 'border-red-500' : 'border-green-500'}`}
    >
        <span className={`w-2 h-2 rounded-full ${type === 'non-veg' ? 'bg-red-500' : 'bg-green-500'}`} />
    </span>
)

export default function ComboPreview({
    name = '',
    description = '',
    images = [],
    vegType = 'veg',
    price = 0,
    originalPrice = 0,
    discount = 0,
    discountType = 'Percentage',
    serveUpto = '',
    isSpecial = false,
    isHealthy = false,
    availableDays = [],
    startTime = '',
    endTime = '',
    categories = [],
    initialView = 'card',
    showTabs = true,
}) {
    const [view, setView] = useState(initialView)
    const [imgIdx, setImgIdx] = useState(0)

    const urls = useMemo(
        () => (Array.isArray(images) ? images : []).map((u) => resolveImageUrl(u)).filter(Boolean),
        [images],
    )
    const hero = urls[Math.min(imgIdx, Math.max(0, urls.length - 1))] || ''

    const cats = (Array.isArray(categories) ? categories : []).filter((c) => c && Array.isArray(c.items) && c.items.length)
    const totalItems = cats.reduce((n, c) => n + c.items.length, 0)
    const p = Number(price) || 0
    const orig = Number(originalPrice) || 0
    const strike = orig > p ? orig : null
    const disc = Number(discount) || 0
    const offLabel = disc > 0
        ? (discountType === 'Flat' ? `₹${disc} off` : `${disc}% off`)
        : (strike && p > 0 ? `${Math.round(((strike - p) / strike) * 100)}% off` : '')
    const days = Array.isArray(availableDays) ? availableDays : []
    const shownName = name.trim() || 'Combo name'
    const shownDesc = description.trim() || 'Your description will appear here…'

    const priceBlock = (
        <div className="flex items-baseline gap-2 flex-wrap">
            <span className="text-[18px] font-bold text-[#1A181B]">{p > 0 ? money(p) : '₹—'}</span>
            {strike != null && <span className="text-[13px] text-[#98A2B3] line-through">{money(strike)}</span>}
            {offLabel && p > 0 && <span className="text-[12px] font-semibold text-[#22C55E]">{offLabel}</span>}
        </div>
    )

    return (
        <div data-testid="combo-preview">
            {showTabs && (
                <div className="inline-flex rounded-lg bg-gray-100 p-1 mb-4" role="tablist" aria-label="Preview view">
                    {[['card', 'Menu card'], ['page', 'Item page']].map(([key, label]) => (
                        <button
                            key={key}
                            type="button"
                            role="tab"
                            aria-selected={view === key}
                            onClick={() => setView(key)}
                            className={`px-4 py-1.5 rounded-md text-[13px] font-semibold transition-colors ${view === key ? 'bg-white text-[#FE8301] shadow-sm' : 'text-[#667085]'}`}
                        >
                            {label}
                        </button>
                    ))}
                </div>
            )}

            {view === 'card' ? (
                <div className="max-w-[320px] rounded-2xl border border-[#EAECF0] bg-white shadow-sm overflow-hidden" data-testid="combo-card">
                    <div className="relative bg-gray-50 h-[180px]">
                        {hero
                            ? <img src={hero} alt={`${shownName} preview`} className="w-full h-full object-cover" />
                            : <div className="w-full h-full flex items-center justify-center text-[12px] text-[#98A2B3]">No photo yet</div>}
                        {isSpecial && (
                            <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-[#FE8301] px-2 py-0.5 text-[11px] font-semibold text-white">
                                <Star size={11} /> Special
                            </span>
                        )}
                        <span className="absolute bottom-2 left-2 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white">
                            Combo · {totalItems} item{totalItems === 1 ? '' : 's'}
                        </span>
                    </div>
                    <div className="p-4">
                        <div className="flex items-center gap-2 mb-1">
                            <VegMark type={vegType} />
                            <h4 className="text-[15px] font-bold text-[#1A181B] truncate">{shownName}</h4>
                        </div>
                        <p className="text-[12px] text-[#667085] line-clamp-2 mb-3">{shownDesc}</p>
                        <div className="flex items-end justify-between">
                            {priceBlock}
                            <span className="inline-flex items-center gap-1 rounded-lg bg-[#FE8301] px-3 py-1.5 text-[12px] font-semibold text-white" aria-hidden="true">
                                <Plus size={12} /> Add
                            </span>
                        </div>
                    </div>
                </div>
            ) : (
                <div className="flex flex-col md:flex-row gap-6" data-testid="combo-page">
                    <div className="md:w-[300px] shrink-0">
                        <div className="rounded-xl overflow-hidden bg-gray-50 h-[200px] mb-2">
                            {hero
                                ? <img src={hero} alt={`${shownName} preview`} className="w-full h-full object-cover" />
                                : <div className="w-full h-full flex items-center justify-center text-[12px] text-[#98A2B3]">No photo yet</div>}
                        </div>
                        {urls.length > 1 && (
                            <div className="flex gap-2">
                                {urls.slice(0, 5).map((u, i) => (
                                    <button
                                        key={`${u}-${i}`}
                                        type="button"
                                        onClick={() => setImgIdx(i)}
                                        aria-label={`Show photo ${i + 1}`}
                                        className={`w-[52px] h-[48px] rounded-lg overflow-hidden border-2 ${i === imgIdx ? 'border-orange-400' : 'border-transparent'}`}
                                    >
                                        <img src={u} alt="" className="w-full h-full object-cover" />
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                            <VegMark type={vegType} />
                            <h4 className="text-[18px] font-bold text-[#1A181B]">{shownName}</h4>
                        </div>
                        <div className="flex flex-wrap gap-2 mb-3">
                            {isSpecial && <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2 py-0.5 text-[11px] font-semibold text-[#FE8301]"><Star size={11} /> Special</span>}
                            {isHealthy && <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2 py-0.5 text-[11px] font-semibold text-green-700"><Leaf size={11} /> Healthy</span>}
                        </div>
                        <p className="text-[13px] text-[#667085] leading-relaxed mb-3">{shownDesc}</p>
                        <div className="flex flex-wrap gap-4 text-[12px] text-[#344054] mb-3">
                            {serveUpto && <span className="inline-flex items-center gap-1"><Users size={13} className="text-[#667085]" /> Serves {serveUpto}</span>}
                            {(startTime || endTime) && <span className="inline-flex items-center gap-1"><Clock size={13} className="text-[#667085]" /> {startTime || '—'} – {endTime || '—'}</span>}
                            {days.length > 0 && days.length < 7 && <span className="inline-flex items-center gap-1 text-orange-500"><Calendar size={13} /> {days.join(', ')}</span>}
                        </div>
                        <div className="mb-1">{priceBlock}</div>
                        {strike != null && p > 0 && (
                            <p className="text-[12px] font-semibold text-[#22C55E] mb-4">Saves {money(strike - p)}</p>
                        )}

                        <div data-testid="combo-items" className="mt-3">
                            <p className="text-[13px] font-bold text-[#1A181B] mb-2">
                                What's included ({cats.length} categor{cats.length === 1 ? 'y' : 'ies'}, {totalItems} item{totalItems === 1 ? '' : 's'})
                            </p>
                            {cats.length === 0 && <p className="text-[12px] text-[#98A2B3]">No items yet.</p>}
                            {cats.map((c) => (
                                <div key={c.name} className="mb-3">
                                    <p className="text-[13px] font-bold text-[#1A181B]">{c.name} ({c.items.length})</p>
                                    <ul className="mt-1 space-y-1">
                                        {c.items.map((it, i) => (
                                            <li key={`${it.name}-${i}`} className="flex items-center justify-between rounded-lg border border-[#EAECF0] px-3 py-1.5 text-[12px]">
                                                <span className="inline-flex items-center gap-2"><VegMark type={it.isVeg === false ? 'non-veg' : 'veg'} /> {it.name}</span>
                                                {Number(it.price) > 0 && <span className="text-[#667085]">{money(it.price)}</span>}
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}
