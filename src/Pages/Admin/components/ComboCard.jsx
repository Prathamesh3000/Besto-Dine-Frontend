import React from 'react'
import { Edit2, Eye, Star, Clock, Trash2 } from 'lucide-react'
import ToggleSwitch from '../../../Components/Common/ToggleSwitch'
import VegBadge from '../../../Components/Common/VegBadge'
import { getItemImage, hideBrokenImage } from '../../../utils/image'

const ComboCard = ({ item, onView, onToggle, onEdit, onDelete, viewMode = 'grid', serialNumber }) => {

    // ── Normalise real backend fields ────────────────────────────────────────
    // null when the admin never uploaded an image → the image box stays blank.
    const image      = getItemImage(item)
    const isVeg      = item.vegType === 'veg'
    const isVisible  = item.status === 'active'
    const isDraft    = item.status === 'draft'
    const timeRange  = (item.startTime && item.endTime)
        ? `${item.startTime} - ${item.endTime}`
        : item.timeRange || '—'
    const normalCategories = (item.categories || []).map(cat => ({
        name:  cat.name,
        count: cat.count ?? cat.items?.length ?? 0,
    }))
    const savings = item.savings ?? (item.originalPrice ? item.originalPrice - item.price : 0)

    // List View
    if (viewMode === 'list') {
        return (
            <div className="grid grid-cols-[60px_1fr_2fr_1.2fr_120px_150px] gap-4 items-center py-3 px-4 border-b border-[#EFE9E0] hover:shadow-[inset_3px_0_0_#FE8301] transition-shadow font-manrope">
                {/* Sr No */}
                <div className="text-[14px] font-semibold text-[#1A181B]">
                    {String(serialNumber).padStart(2, '0')}
                </div>

                {/* Combo Name + Image + Time */}
                <div className="flex items-center gap-3">
                    <VegBadge isVeg={isVeg} size="sm" className="flex-shrink-0" />

                    {image ? (
                        <img
                            src={image}
                            alt={item.name}
                            loading="lazy"
                            className="w-12 h-12 rounded-xl object-cover object-center flex-shrink-0 border border-[#E5E0D8]"
                            onError={hideBrokenImage}
                        />
                    ) : (
                        <div className="w-12 h-12 rounded-xl border border-[#E5E0D8] flex-shrink-0" data-testid="combo-no-image" aria-hidden="true" />
                    )}
                    <div>
                        <h3 className="text-[14px] font-bold text-[#1A181B] line-clamp-1">{item.name}</h3>
                        <div className="flex items-center gap-1 mt-0.5">
                            <Clock size={12} className="text-[#667085]" />
                            <span className="text-[12px] text-[#667085]">{timeRange}</span>
                        </div>
                    </div>
                    {item.rating && (
                        <div className="flex items-center gap-0.5 ml-2">
                            <Star size={13} className="text-[#FACC15] fill-[#FACC15]" />
                            <span className="text-[13px] font-semibold text-[#344054]">{item.rating}</span>
                        </div>
                    )}
                </div>

                {/* Food Category */}
                <div className="flex flex-wrap gap-x-2 gap-y-1 text-[12px] text-[#667085]">
                    {normalCategories.map((cat, idx) => (
                        <span key={idx}>
                            • {cat.name} ({cat.count})
                        </span>
                    ))}
                </div>

                {/* Size & Price */}
                <div>
                    <p className="text-[15px] font-semibold text-[#1A181B]">₹{item.price}</p>
                    <p className="text-[11px] font-medium text-[#05A22C]">Saves ₹{savings}</p>
                </div>

                {/* Status */}
                <div className="flex items-center justify-center">
                    {isDraft ? (
                        <span className="px-3 py-1 text-[#B45309] text-[12px] font-semibold rounded-full border border-[#E5A100]">Draft</span>
                    ) : isVisible ? (
                        <span className="px-3 py-1 text-[#027A48] text-[12px] font-semibold rounded-full border border-[#12B76A]">Active</span>
                    ) : (
                        <span className="px-3 py-1 text-[#DC2626] text-[12px] font-semibold rounded-full border border-red-300">Inactive</span>
                    )}
                </div>

                {/* Actions */}
                <div className="flex items-center justify-end gap-3">
                    <ToggleSwitch
                        checked={isVisible}
                        onChange={() => onToggle?.(item)}
                        ariaLabel={`Toggle visibility for ${item.name}`}
                    />
                    <button onClick={() => onEdit?.(item)} className="text-[#98A2B3] hover:text-[#475467] transition-colors" aria-label={`Edit ${item.name}`}>
                        <Edit2 size={18} />
                    </button>
                    <button onClick={() => onView?.(item)} className="text-[#98A2B3] hover:text-[#344054] transition-colors" aria-label={`View details for ${item.name}`}>
                        <Eye size={18} />
                    </button>
                    {onDelete && (
                        <button onClick={() => onDelete(item)} className="text-[#98A2B3] hover:text-red-500 transition-colors" aria-label={`Delete ${item.name}`}>
                            <Trash2 size={18} />
                        </button>
                    )}
                </div>
            </div>
        )
    }

    // Grid View
    return (
        <div className={`rounded-[24px] border border-[#E5E0D8] overflow-hidden transition-transform duration-300 flex flex-col font-manrope bg-white ${!isVisible ? 'opacity-70' : 'hover:-translate-y-0.5'}`}>
            {/* Image Section */}
            <div className="relative h-[200px] p-2">
                <div className="relative h-full rounded-[18px] overflow-hidden border border-[#E5E0D8]">
                    {image ? (
                        <img
                            src={image}
                            alt={item.name}
                            loading="lazy"
                            className="w-full h-full object-cover object-center"
                            onError={hideBrokenImage}
                        />
                    ) : (
                        <div className="w-full h-full" data-testid="combo-no-image" aria-hidden="true" />
                    )}
                    {/* Veg/Non-veg indicator */}
                    <div className="absolute top-3 left-3 z-20">
                        <VegBadge isVeg={isVeg} className="backdrop-blur-sm bg-white/90" />
                    </div>

                    {/* Edit Button */}
                    <button
                        onClick={() => onEdit?.(item)}
                        className="absolute top-3 right-3 w-9 h-9 bg-white border border-[#E5E0D8] rounded-full flex items-center justify-center hover:border-[#3B2A1A] transition-colors p-2 z-20"
                        aria-label={`Edit ${item.name}`}
                    >
                        <Edit2 size={16} className="text-[#3B2A1A]" />
                    </button>

                </div>
            </div>

            {/* Name + rating / draft */}
            <div className="px-5 pt-3 flex items-center justify-between gap-2">
                <h3 className="text-[#1A181B] text-[15px] font-bold leading-tight line-clamp-1">{item.name}</h3>
                {isDraft ? (
                    <span className="px-3 py-0.5 text-[#B45309] text-xs font-semibold rounded-full border border-[#E5A100] whitespace-nowrap">Draft</span>
                ) : item.rating ? (
                    <div className="flex items-center gap-1 whitespace-nowrap">
                        <Star size={14} className="text-[#FACC15] fill-[#FACC15]" />
                        <span className="text-[#1A181B] text-[14px] font-semibold">{item.rating}</span>
                    </div>
                ) : null}
            </div>

            {/* Info Row: Time Range + Eye + Toggle */}
            <div className="px-5 pt-2 flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-[#667085]">
                    <Clock size={14} />
                    <span className="text-[12px] font-medium">{timeRange}</span>
                </div>
                <div className="flex items-center gap-3">
                    <button onClick={() => onView?.(item)} className="text-[#98A2B3] hover:text-[#344054] transition-colors" aria-label={`View details for ${item.name}`}>
                        <Eye size={20} />
                    </button>
                    <ToggleSwitch
                        checked={isVisible}
                        onChange={() => onToggle?.(item)}
                        ariaLabel={`Toggle visibility for ${item.name}`}
                    />
                    {onDelete && (
                        <button onClick={() => onDelete(item)} title="Delete combo" className="text-[#98A2B3] hover:text-red-500 transition-colors" aria-label={`Delete ${item.name}`}>
                            <Trash2 size={19} />
                        </button>
                    )}
                </div>
            </div>

            {/* Description */}
            <div className="px-4 pt-2">
                <p className="text-[12px] text-[#667085] font-medium leading-[18px] line-clamp-2">{item.description}</p>
            </div>

            {/* Food Categories */}
            <div className="py-3 border-y border-dashed border-[#E5E0D8] mx-5 my-3">
                <p className="text-[11px] text-[#98A2B3] font-medium mb-1.5">Includes {normalCategories.length} food categories:</p>
                <div className="flex flex-wrap gap-x-2 gap-y-1">
                    {normalCategories.slice(0, 5).map((cat, idx) => (
                        <span key={idx} className="text-[11px] text-[#344054] font-medium">
                            • {cat.name} ({cat.count})
                        </span>
                    ))}
                </div>
            </div>

            {/* Pricing */}
            <div className="px-4 pt-3 pb-4 mt-auto">
                <div className="flex items-baseline gap-2">
                    <span className="text-[20px] font-bold text-[#1A181B]">₹{item.price}</span>
                    {item.originalPrice > 0 && (
                        <span className="text-[13px] text-[#98A2B3] line-through">₹{item.originalPrice}</span>
                    )}
                </div>
                {savings > 0 && (
                    <p className="text-[12px] text-[#22C55E] font-semibold mt-0.5">Saves ₹{savings}</p>
                )}
            </div>
        </div>
    )
}

export default ComboCard
