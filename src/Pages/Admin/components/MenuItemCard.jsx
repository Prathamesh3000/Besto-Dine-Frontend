import React from 'react'
import { Edit2, Eye, Star, Leaf, AlertTriangle } from 'lucide-react'
import ToggleSwitch from '../../../Components/Common/ToggleSwitch'
import VegBadge from '../../../Components/Common/VegBadge'
import { getItemImage, hideBrokenImage } from '../../../utils/image'

// Visual style + label for an inventory issue on a menu item.
const ISSUE_META = {
  out: { label: 'Out of stock', pill: 'bg-rose-600 text-white', soft: 'text-rose-700 border-rose-300', ring: 'border-rose-300' },
  config: { label: 'Recipe issue', pill: 'bg-orange-600 text-white', soft: 'text-orange-700 border-orange-300', ring: 'border-orange-300' },
  low: { label: 'Low stock', pill: 'bg-amber-500 text-white', soft: 'text-amber-700 border-amber-300', ring: 'border-amber-300' },
}

const MenuItemCard = ({ item, viewMode = 'grid', index, isHealthMode = false, issue = null, onIssueClick, onView, onToggle, onEdit }) => {
  const isVeg = item.vegType === 'veg' || item.isVeg;
  const isVisible = item.status === 'active' || item.isVisible;
  const unitLabel = item.unit ? `/${item.unit}` : '';
  const isDraft = item.status === 'draft' || item.isDraft;
  // null when the admin never uploaded an image → the image box stays blank.
  const itemImage = getItemImage(item);

  // Inventory issue (out / low / config) — drives the card alert badge + ring.
  const issueMeta = issue ? (ISSUE_META[issue.level] || ISSUE_META.low) : null;
  const issueTitle = issue?.reasons?.length ? issue.reasons.join(' · ') : issueMeta?.label;

  // Health Mode surfaces nutrition + the healthLevel badge. We only
  // render the extras when the admin has the toggle on AND the item is
  // actually flagged isHealthy — non-healthy items get a passive
  // "Standard" pill so the admin can spot stragglers in the filtered
  // view at a glance.
  const showHealthInfo = isHealthMode && item.isHealthy;
  const calories = item?.nutritionalInfo?.calories;
  const protein = item?.nutritionalInfo?.protein;
  const healthLevel = item?.healthLevel;
  const healthLevelPillClass = healthLevel === 'High'
    ? 'text-[#027A48] border-[#12B76A]'
    : healthLevel === 'Medium'
      ? 'text-[#B54708] border-[#E5A100]'
      : 'text-[#0369A1] border-[#2E90FA]';

  if (viewMode === 'list') {
    return (
      <div className={`grid grid-cols-[60px_4fr_1.5fr_3fr_1fr_120px] gap-4 px-6 py-3 border-b border-[#EFE9E0] transition-shadow items-center font-manrope last:border-none bg-white ${issueMeta ? 'shadow-[inset_3px_0_0_#F43F5E]' : 'hover:shadow-[inset_3px_0_0_#FE8301]'}`}>

        {/* Sr. No. */}
        <span className="text-sm font-medium text-[#101828] font-manrope">{(index + 1).toString().padStart(2, '0')}</span>

        {/* Item Name */}
        <div className="flex items-center gap-4">
          {/* Veg / Non-Veg badge — colour reflects item.vegType so the
              list view matches the food-safety convention (green = veg,
              red = non-veg). Acts as a row-selection control too. */}
          <label className="relative flex items-center justify-center cursor-pointer">
            <input
              type="checkbox"
              className={`peer appearance-none w-5 h-5 rounded border transition-all cursor-pointer checked:bg-white ${isVeg ? 'border-green-500 checked:border-green-500' : 'border-red-500 checked:border-red-500'}`}
              defaultChecked
              aria-label={`${isVeg ? 'Veg' : 'Non-Veg'} — ${item.name}`}
            />
            <div className={`absolute w-2.5 h-2.5 rounded-full opacity-0 peer-checked:opacity-100 transition-opacity pointer-events-none ${isVeg ? 'bg-green-500' : 'bg-red-500'}`}></div>
          </label>

          {/* Image — blank box when none was uploaded */}
          {itemImage ? (
            <img
              src={itemImage}
              alt={item.name}
              loading="lazy"
              onError={hideBrokenImage}
              className="w-10 h-10 rounded-xl object-cover object-center flex-shrink-0 border border-[#E5E0D8]"
            />
          ) : (
            <div className="w-10 h-10 rounded-xl border border-[#E5E0D8] flex-shrink-0" data-testid="menu-item-no-image" aria-hidden="true" />
          )}

          {/* Name */}
          <h3 className="text-sm font-bold text-[#101828] font-manrope truncate" title={item.name}>{item.name}</h3>

          {/* Inventory issue badge */}
          {issueMeta && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onIssueClick?.(issue) }}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap hover:brightness-95 transition ${issueMeta.soft}`}
              title={`${issueTitle} — click for details & fix`}
            >
              <AlertTriangle size={10} />
              {issueMeta.label}
            </button>
          )}

          {/* Healthy pill — only when Health Mode is on. Shows the
              healthLevel ("High"/"Medium"/"Low") so admins can sort
              the filtered list by how healthy each row is at a glance. */}
          {showHealthInfo && (
            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${healthLevelPillClass}`}>
              <Leaf size={10} />
              {healthLevel || 'Healthy'}
            </span>
          )}
        </div>

        {/* Category & Rating */}
        <div className="flex items-center gap-2">
          <div className="w-[45px] flex-shrink-0">
            {item.rating && (
              <div className="flex items-center gap-1 text-xs font-semibold text-[#344054]">
                <Star size={14} className="text-yellow-400 fill-yellow-400" />
                {item.rating}
              </div>
            )}
          </div>
          <div className="flex flex-col">
            <span className="text-sm font-medium text-[#344054] font-manrope">{item.category?.name || item.category}</span>
            {showHealthInfo && (calories || protein) && (
              <span className="text-[10px] font-medium text-[#475467] font-manrope mt-0.5">
                {calories ? `${calories} kcal` : ''}
                {calories && protein ? ' · ' : ''}
                {protein ? `${protein}g protein` : ''}
              </span>
            )}
          </div>
        </div>

        {/* Size & Price */}
        <div className="flex gap-4">
          {item.sizes && item.sizes.length > 0 ? (
            item.sizes.slice(0, 3).map((size, idx) => (
              <div key={idx} className={`${idx < 2 ? 'border-r border-gray-200 pr-4' : ''}`}>
                <span className="block text-[10px] leading-[14px] font-medium text-[#667085] uppercase">{size.name.charAt(0)}</span>
                <span className="text-xs font-bold text-[#101828]">₹{size.price}{size.quantity ? `/${size.quantity}${item.unit || ''}` : unitLabel}</span>
              </div>
            ))
          ) : (
            <div className="flex flex-col">
              <span className="block text-[10px] leading-[14px] font-medium text-[#667085]">REG</span>
              <span className="text-xs font-bold text-[#101828]">₹{item.basePrice || item.price?.regular || '0'}</span>
            </div>
          )}
        </div>

        {/* Status */}
        <div className="flex justify-center">
          {isDraft ? (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium text-[#B54708] border border-[#E5A100]">Draft</span>
          ) : item.status === 'archived' ? (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium text-gray-600 border border-gray-300">Archived</span>
          ) : (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium text-[#027A48] border border-[#12B76A]">Active</span>
          )}
        </div>

        {/* Action */}
        <div className="flex items-center justify-end gap-3">
          <ToggleSwitch
            size="sm"
            checked={isVisible}
            onChange={(e) => onToggle?.(item, e.target.checked)}
            ariaLabel={`Toggle visibility for ${item.name}`}
          />

          <button
            onClick={() => onEdit?.(item)}
            className="text-[#98A2B3] hover:text-[#475467] transition-colors"
            aria-label={`Edit ${item.name}`}
          >
            <Edit2 size={18} />
          </button>
          <button
            onClick={() => onView?.(item)}
            className="text-[#98A2B3] hover:text-[#475467] transition-colors"
            aria-label={`View details for ${item.name}`}
          >
            <Eye size={18} />
          </button>
        </div>

      </div>
    )
  }

  const priceSizes = item.sizes && item.sizes.length > 0 ? item.sizes.slice(0, 3) : null;
  const regularPrice = item.basePrice || item.price?.regular || '0';

  // A dish on a plate: round photo inside a dashed rim, menu-board price lines
  // with dotted leaders, status and toggle along the bottom.
  return (
    <div className={`group relative rounded-[28px] border bg-white overflow-hidden transition-transform duration-300 flex flex-col font-manrope ${issueMeta ? `${issueMeta.ring} border-2` : 'border-[#E5E0D8]'} ${isVisible ? 'hover:-translate-y-0.5' : ''}`}>
      {/* Inventory issue alert, top-right corner */}
      {issueMeta && (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onIssueClick?.(issue) }}
          className={`absolute top-3 right-3 z-20 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold hover:brightness-110 transition ${issueMeta.pill}`}
          title={`${issueTitle} — click for details & fix`}
        >
          <AlertTriangle size={11} />
          {issueMeta.label}
        </button>
      )}

      {/* The plate */}
      <div className="pt-6 px-5">
        <div className="relative mx-auto w-[150px] h-[150px]">
          <span className="absolute inset-0 rounded-full border-2 border-dashed border-[#D9CDBD] transition-transform duration-700 group-hover:rotate-[25deg]" aria-hidden="true" />
          <div className="absolute inset-[9px] rounded-full overflow-hidden border border-[#E5E0D8]">
            {itemImage ? (
              <img
                src={itemImage}
                alt={item.name}
                loading="lazy"
                onError={hideBrokenImage}
                className="w-full h-full object-cover object-center"
              />
            ) : (
              <div className="w-full h-full" data-testid="menu-item-no-image" aria-hidden="true" />
            )}
            {!isVisible && <div className="absolute inset-0 bg-white/70" />}
          </div>

          {/* Veg / non-veg mark sits on the rim, top-left */}
          <div className="absolute top-1 left-1 bg-white rounded-md">
            <VegBadge vegType={item.vegType} isVeg={isVeg} />
          </div>

          {/* Rating on the rim, top-right */}
          {item.rating && (
            <div className="absolute top-1 -right-1 flex items-center gap-1 px-2 py-1 bg-white border border-[#E5E0D8] rounded-full">
              <Star size={11} className="text-[#FACC15] fill-[#FACC15]" />
              <span className="text-[11px] font-bold text-[#1A181B] leading-none">{item.rating}</span>
            </div>
          )}

          {/* Edit on the rim, bottom-right */}
          <button
            onClick={() => onEdit?.(item)}
            className="absolute bottom-0 right-0 w-9 h-9 bg-white border border-[#E5E0D8] rounded-full flex items-center justify-center hover:border-[#3B2A1A] transition-colors"
            aria-label={`Edit ${item.name}`}
          >
            <Edit2 size={15} className="text-[#3B2A1A]" />
          </button>
        </div>
      </div>

      {/* Name + category */}
      <div className="px-5 pt-3 text-center min-w-0">
        <h3 className="text-[15px] font-bold text-[#1A181B] line-clamp-1" title={item.name}>{item.name}</h3>
        <p className="mt-0.5 text-[12px] font-semibold text-[#8F6F50] truncate">{item.category?.name || item.category}</p>
        {(isDraft || (showHealthInfo && !isDraft)) && (
          <div className="mt-2 flex items-center justify-center gap-2">
            {isDraft && <span className="px-2.5 py-0.5 text-[#B45309] text-[11px] font-semibold rounded-full border border-[#E5A100]">Draft</span>}
            {showHealthInfo && !isDraft && (
              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${healthLevelPillClass}`}>
                <Leaf size={11} />
                Healthy{healthLevel ? ` · ${healthLevel}` : ''}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Price lines, like a printed menu */}
      <div className="px-5 pt-3 pb-4 space-y-1.5">
        {priceSizes ? priceSizes.map((size, idx) => (
          <div key={idx} className="flex items-baseline gap-2 text-[13px]">
            <span className="font-semibold text-[#8F6F50] capitalize truncate max-w-[45%]">{size.name}</span>
            <span className="flex-1 border-b border-dotted border-[#CDBFAE] -translate-y-[3px]" aria-hidden="true" />
            <span className="font-extrabold text-[#101828] tabular-nums">₹{size.price}</span>
          </div>
        )) : (
          <div className="flex items-baseline gap-2 text-[13px]">
            <span className="font-semibold text-[#8F6F50]">Regular</span>
            <span className="flex-1 border-b border-dotted border-[#CDBFAE] -translate-y-[3px]" aria-hidden="true" />
            <span className="font-extrabold text-[#101828] tabular-nums">₹{regularPrice}</span>
          </div>
        )}
      </div>

      {/* Nutrition (Health Mode only) */}
      {showHealthInfo && (calories || protein || (item.healthTags && item.healthTags.length > 0)) && (
        <div className="px-5 pt-3 flex flex-col gap-1.5">
          {(calories || protein) && (
            <div className="flex items-center gap-3 text-[11px] font-semibold text-[#475467]">
              {calories ? (<span><span className="text-[#101828]">{calories}</span><span className="text-[#667085] font-medium"> kcal</span></span>) : null}
              {protein ? (<span><span className="text-[#101828]">{protein}g</span><span className="text-[#667085] font-medium"> protein</span></span>) : null}
            </div>
          )}
          {item.healthTags && item.healthTags.length > 0 && (
            <div className="flex items-center gap-1 flex-wrap">
              {item.healthTags.slice(0, 2).map((tag, idx) => (
                <span key={idx} className="inline-block px-2 py-0.5 rounded-full text-[10px] font-medium text-[#027A48] border border-[#12B76A] truncate max-w-[110px]" title={tag}>{tag}</span>
              ))}
              {item.healthTags.length > 2 && <span className="text-[10px] font-medium text-[#667085]">+{item.healthTags.length - 2}</span>}
            </div>
          )}
        </div>
      )}

      {/* Footer */}
      <div className="mt-auto mx-5 mb-4 pt-3 border-t border-dashed border-[#E5E0D8] flex items-center justify-between">
        <button
          onClick={() => onView?.(item)}
          className="flex items-center gap-1.5 px-3 py-1.5 text-[#475467] border border-[#E5E0D8] hover:border-[#3B2A1A] rounded-full transition-colors text-[12px] font-semibold"
          aria-label={`View details for ${item.name}`}
        >
          <Eye size={15} />
          View
        </button>
        <div className="flex items-center gap-2">
          <span className={`text-[11px] font-semibold ${isVisible ? 'text-[#027A48]' : 'text-[#667085]'}`}>
            {isVisible ? 'Active' : 'Hidden'}
          </span>
          <ToggleSwitch
            size="sm"
            checked={isVisible}
            onChange={(e) => onToggle?.(item, e.target.checked)}
            ariaLabel={`Toggle visibility for ${item.name}`}
          />
        </div>
      </div>
    </div>
  )
}

export default MenuItemCard
