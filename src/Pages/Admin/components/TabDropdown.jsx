import React, { useState, useEffect, useRef } from 'react'
import { ChevronDown } from 'lucide-react'

// A pill that opens a small outlined menu of more tabs. When one of its items
// is the active tab, the pill shows that item's label as active.
// items: [{ id, label }]. Closes on outside click or Escape.
export default function TabDropdown({ label, items, activeId, onSelect, role = 'tab' }) {
    // role='tab' for tablist parents; any other value renders a plain button + menuitems
    const [open, setOpen] = useState(false)
    const ref = useRef(null)
    const current = items.find(i => i.id === activeId)

    useEffect(() => {
        if (!open) return undefined
        const onDown = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
        const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
        document.addEventListener('mousedown', onDown)
        document.addEventListener('keydown', onKey)
        return () => {
            document.removeEventListener('mousedown', onDown)
            document.removeEventListener('keydown', onKey)
        }
    }, [open])

    return (
        <div className="relative" ref={ref}>
            <button
                type="button"
                role={role === 'tab' ? 'tab' : undefined}
                aria-selected={role === 'tab' ? !!current : undefined}
                aria-haspopup="menu"
                aria-expanded={open}
                onClick={() => setOpen(o => !o)}
                className={`inline-flex items-center gap-1 px-4 py-1.5 rounded-full text-[13px] font-[700] border whitespace-nowrap transition-colors ${current ? 'border-[#D96C00] text-[#D96C00] bg-white' : 'border-transparent text-[#8F6F50] hover:text-[#3B2A1A]'}`}
            >
                {current ? current.label : label}
                <ChevronDown size={14} className={open ? 'rotate-180 transition-transform' : 'transition-transform'} />
            </button>
            {open && (
                <div role="menu" className="absolute left-0 top-full mt-1 z-30 min-w-[160px] rounded-[20px] border border-[#E5E0D8] bg-white py-2 overflow-hidden">
                    {items.map(i => (
                        <button
                            key={i.id}
                            type="button"
                            role={role === 'tab' ? 'tab' : 'menuitem'}
                            aria-selected={role === 'tab' ? activeId === i.id : undefined}
                            onClick={() => { onSelect(i.id); setOpen(false) }}
                            className={`block w-full text-left px-4 py-2 text-[13px] font-[600] hover:shadow-[inset_3px_0_0_#FE8301] ${activeId === i.id ? 'text-[#D96C00]' : 'text-[#3B2A1A]'}`}
                        >
                            {i.label}
                        </button>
                    ))}
                </div>
            )}
        </div>
    )
}
