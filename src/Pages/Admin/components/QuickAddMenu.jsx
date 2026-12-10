import React, { useState, useRef, useEffect } from 'react'

// "+ New" header menu. `actions` from buildQuickActions (already gated);
// onSelect(action) does the navigation / upgrade prompt.
const QuickAddMenu = ({ actions, onSelect }) => {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (!actions || actions.length === 0) return null
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="New"
        className="flex items-center justify-center gap-1.5 h-10 min-w-[40px] px-2.5 md:px-4 rounded-full border border-[#D96C00] text-[#D96C00] hover:bg-orange-50 text-[13px] font-[700] font-manrope transition-colors"
      >
        <i className="fi fi-rr-plus text-[14px] flex" />
        <span className="hidden md:inline">New</span>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-full mt-2 w-[220px] bg-white rounded-[20px] border border-[#E5E0D8] z-50 overflow-hidden py-1">
          {actions.map(a => (
            <button
              key={a.id}
              type="button"
              role="menuitem"
              onClick={() => { setOpen(false); onSelect(a) }}
              className="w-full flex items-center gap-3 px-5 min-h-[40px] text-left text-[13px] font-[600] font-manrope text-[#3B2A1A] hover:shadow-[inset_3px_0_0_#FE8301] hover:bg-[#FAF5F0] transition"
            >
              <i className={`${a.icon} text-[15px] flex text-[#8F6F50]`} />
              <span className="flex-1">{a.label}</span>
              {a.locked && <span className="text-[9px] font-[700] tracking-wider px-1.5 py-[1px] rounded-full border border-[#D0D5DD] uppercase text-[#8F6F50]">Pro</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export default QuickAddMenu
