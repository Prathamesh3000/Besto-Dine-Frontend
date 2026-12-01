import React, { useMemo, useState } from 'react'
import { Clock, Users, Star, Calendar, Leaf, Plus } from 'lucide-react'
import { resolveImageUrl } from '../../../utils/image'
import {
    resolveUnitPrice,
    resolveStrikePrice,
    resolveOfferPercent,
    resolveSizePrice,
    resolveFromPrice,
} from '../../../utils/pricing'

/**
 * MenuItemPreview — "this is how your dish will look to customers", shown
 * live inside the Add / Edit Menu Item form (the combo form has its own).
 *
 * Two views of the SAME draft, using the same price rules as the customer app
 * (utils/pricing.js: offer %, expired offers, size prices, "from ₹x"):
 *   - Menu card  – the tile in the customer's menu list
 *   - Item page  – what opens when the customer taps it (photos, sizes,
 *                  toppings, ingredients, health tags, availability)
 *
 * Purely presentational: every prop may be empty while the admin is typing,
 * so each part falls back to a placeholder instead of breaking.
 */
const money = (n) => `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
const round2 = (n) => Math.round(n * 100) / 100

const VegMark = ({ type }) => (
    <span
        role="img"
        aria-label={type === 'non-veg' ? 'Non-veg' : 'Veg'}
        className={`inline-flex w-4 h-4 shrink-0 border rounded-[3px] items-center justify-center ${type === 'non-veg' ? 'border-red-500' : 'border-green-500'}`}
    >
        <span className={`w-2 h-2 rounded-full ${type === 'non-veg' ? 'bg-red-500' : 'bg-green-500'}`} />
    </span>
)

export default function MenuItemPreview({
    name = '',
    description = '',
    images = [],
    vegType = 'veg',
    categoryName = '',
    basePrice = '',
    offerPercentage = 0,
    offerExpiryDate = '',
    sizes = [],
    toppings = [],
    cookingTime = '',
    serveUpto = '',
    ingredients = [],
    healthTags = [],
    healthLevel = '',
    isFeatured = false,
    availableDays = [],
    startTime = '',
    endTime = '',
    // initialView: 'card' | 'page'. showTabs=false pins the view (used by the
    // bulk-import review grid, where each dish is one card and the selected
    // one is shown in full below).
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

    // Build the item the way the server stores it, then ask the customer
    // app's own price helpers what a customer would see.
    const item = useMemo(() => {
        const base = Number(basePrice)
        const off = Math.min(100, Math.max(0, Number(offerPercentage) || 0))
        const hasBase = Number.isFinite(base) && base > 0
        return {
            basePrice: hasBase ? base : undefined,
            offerPercentage: off,
            offerExpiryDate: offerExpiryDate || undefined,
            finalPrice: hasBase ? round2(base - (base * off) / 100) : undefined,
            sizes: Array.isArray(sizes) ? sizes.filter((s) => s && Number(s.price) > 0) : [],
        }
    }, [basePrice, offerPercentage, offerExpiryDate, sizes])

    const fromPrice = resolveFromPrice(item)
    const firstSize = item.sizes[0]
    const unitPrice = fromPrice ?? (firstSize ? resolveSizePrice(item, firstSize) : resolveUnitPrice(item))
    const strike = !item.sizes.length ? resolveStrikePrice(item) : null
    const pct = Math.round(resolveOfferPercent(item))
    const hasPrice = unitPrice > 0
    const days = Array.isArray(availableDays) ? availableDays : []
    const tags = Array.isArray(healthTags) ? healthTags : []
    const shownName = name.trim() || 'Dish name'
    const shownDesc = description.trim() || 'Your description will appear here…'

    const price = (
        <div className="flex items-baseline gap-2 flex-wrap">
            {fromPrice != null && <span className="text-[11px] font-semibold text-[#667085]">From</span>}
            <span className="text-[18px] font-bold text-[#1A181B]">{hasPrice ? money(unitPrice) : '₹—'}</span>
            {strike != null && <span className="text-[13px] text-[#98A2B3] line-through">{money(strike)}</span>}
            {pct > 0 && hasPrice && <span className="text-[12px] font-semibold text-[#22C55E]">{pct}% off</span>}
        </div>
    )

    return (
        <div data-testid="menu-item-preview">
            {showTabs && <div className="inline-flex rounded-lg bg-gray-100 p-1 mb-4" role="tablist" aria-label="Preview view">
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
            </div>}

            {view === 'card' ? (
                <div className="max-w-[320px] rounded-2xl border border-[#EAECF0] bg-white shadow-sm overflow-hidden" data-testid="preview-card">
                    <div className="relative bg-gray-50 h-[180px]">
                        {hero
                            ? <img src={hero} alt={`${shownName} preview`} className="w-full h-full object-cover" />
                            : <div className="w-full h-full flex items-center justify-center text-[12px] text-[#98A2B3]">No photo yet</div>}
                        {isFeatured && (
                            <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-[#FE8301] px-2 py-0.5 text-[11px] font-semibold text-white">
                                <Star size={11} /> Featured
                            </span>
                        )}
                    </div>
                    <div className="p-4">
                        <div className="flex items-center gap-2 mb-1">
                            <VegMark type={vegType} />
                            <h4 className="text-[15px] font-bold text-[#1A181B] truncate">{shownName}</h4>
                        </div>
                        <p className="text-[12px] text-[#667085] line-clamp-2 mb-3">{shownDesc}</p>
                        <div className="flex items-end justify-between">
                            {price}
                            <span className="inline-flex items-center gap-1 rounded-lg bg-[#FE8301] px-3 py-1.5 text-[12px] font-semibold text-white" aria-hidden="true">
                                <Plus size={12} /> Add
                            </span>
                        </div>
                    </div>
                </div>
            ) : (
                <div className="flex flex-col md:flex-row gap-6" data-testid="preview-page">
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
                        {categoryName && <p className="text-[12px] text-[#98A2B3] mb-2">{categoryName}</p>}
                        <div className="flex flex-wrap gap-2 mb-3">
                            {isFeatured && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2 py-0.5 text-[11px] font-semibold text-[#FE8301]"><Star size={11} /> Featured</span>
                            )}
                            {healthLevel && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2 py-0.5 text-[11px] font-semibold text-green-700"><Leaf size={11} /> {healthLevel}</span>
                            )}
                            {tags.slice(0, 4).map((t) => (
                                <span key={t} className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] text-[#475467]">{t}</span>
                            ))}
                        </div>
                        <p className="text-[13px] text-[#667085] leading-relaxed mb-3">{shownDesc}</p>
                        <div className="flex flex-wrap gap-4 text-[12px] text-[#344054] mb-3">
                            {cookingTime && <span className="inline-flex items-center gap-1"><Clock size={13} className="text-[#667085]" /> {cookingTime}</span>}
                            {serveUpto && <span className="inline-flex items-center gap-1"><Users size={13} className="text-[#667085]" /> Serves {serveUpto}</span>}
                            {(startTime || endTime) && <span className="inline-flex items-center gap-1"><Clock size={13} className="text-[#667085]" /> {startTime || '—'} – {endTime || '—'}</span>}
                            {days.length > 0 && days.length < 7 && (
                                <span className="inline-flex items-center gap-1 text-orange-500"><Calendar size={13} /> {days.join(', ')}</span>
                            )}
                        </div>
                        <div className="mb-4">{price}</div>

                        {item.sizes.length > 0 && (
                            <div className="mb-4" data-testid="preview-sizes">
                                <p className="text-[13px] font-bold text-[#1A181B] mb-2">Choose size</p>
                                <div className="space-y-2">
                                    {item.sizes.map((s, i) => (
                                        <div key={`${s.name}-${i}`} className={`flex items-center justify-between rounded-lg border px-3 py-2 text-[13px] ${i === 0 ? 'border-[#FE8301] bg-orange-50' : 'border-[#EAECF0]'}`}>
                                            <span>{s.name}{s.quantity ? <span className="text-[#98A2B3]"> · {s.quantity}</span> : null}</span>
                                            <span className="font-semibold">{money(resolveSizePrice(item, s))}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {Array.isArray(toppings) && toppings.length > 0 && (
                            <div className="mb-4" data-testid="preview-toppings">
                                <p className="text-[13px] font-bold text-[#1A181B] mb-2">Add toppings</p>
                                <div className="space-y-2">
                                    {toppings.map((t, i) => (
                                        <div key={`${t.name}-${i}`} className="flex items-center justify-between rounded-lg border border-[#EAECF0] px-3 py-2 text-[13px]">
                                            <span className="inline-flex items-center gap-2"><VegMark type={t.type} /> {t.name}</span>
                                            <span className="font-semibold">+{money(t.price)}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {Array.isArray(ingredients) && ingredients.length > 0 && (
                            <div data-testid="preview-ingredients">
                                <p className="text-[13px] font-bold text-[#1A181B] mb-1">Ingredients / allergens</p>
                                <p className="text-[12px] text-[#667085]">{ingredients.join(', ')}</p>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    )
}
