import React, { useState, useEffect, useMemo, useRef } from 'react'
import { filterCommands, getRecentPaths } from '../../../utils/adminCommands'

// Ctrl/Cmd+K palette. `commands` from buildCommands (already gated).
// onSelect(command) navigates or opens the upgrade prompt.
const CommandPalette = ({ isOpen, ...rest }) => (isOpen ? <PaletteBody {...rest} /> : null)

// Mounted only while open, so query/index start fresh each time.
const PaletteBody = ({ onClose, commands, onSelect }) => {
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const inputRef = useRef(null)
  const listRef = useRef(null)
  const [recentPaths] = useState(() => getRecentPaths())

  useEffect(() => { inputRef.current?.focus() }, [])

  const results = useMemo(() => {
    if (query.trim()) return filterCommands(commands, query)
    const recent = recentPaths.map(p => commands.find(c => c.path === p)).filter(Boolean)
    const others = commands.filter(c => !recent.includes(c))
    return [...recent.map(c => ({ ...c, recent: true })), ...others]
  }, [commands, query, recentPaths])

  useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView?.({ block: 'nearest' })
  }, [index])

  const onKeyDown = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); onClose() }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setIndex(i => results.length ? (i + 1) % results.length : 0) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setIndex(i => results.length ? (i - 1 + results.length) % results.length : 0) }
    else if (e.key === 'Enter') {
      e.preventDefault()
      const c = results[index]
      if (c) { onClose(); onSelect(c) }
    }
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center pt-[12vh] px-4 bg-black/40"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}
    >
      <div role="dialog" aria-modal="true" aria-label="Go to page" onKeyDown={onKeyDown} className="w-full max-w-[560px] bg-white rounded-[24px] border border-[#E5E0D8] overflow-hidden font-manrope">
        <div className="flex items-center gap-3 px-5 h-14 border-b border-[#E5E0D8]">
          <i className="fi fi-rr-search text-[16px] flex text-[#8F6F50]" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => { setQuery(e.target.value); setIndex(0) }}
            placeholder="Go to a page..."
            aria-label="Search pages"
            className="flex-1 bg-transparent outline-none text-[14px] font-[600] text-[#3B2A1A] placeholder:text-[#8F6F50]"
          />
          <kbd className="hidden md:inline text-[10px] font-[700] text-[#8F6F50] border border-[#E5E0D8] rounded-md px-1.5 py-0.5">Esc</kbd>
        </div>
        <ul ref={listRef} role="listbox" className="max-h-[50vh] overflow-y-auto py-2">
          {results.length === 0 && <li className="px-5 py-6 text-[13px] text-[#8F6F50]">No matching pages.</li>}
          {results.map((c, i) => (
            <li key={c.id} role="option" aria-selected={i === index} data-active={i === index}>
              <button
                type="button"
                onMouseEnter={() => setIndex(i)}
                onClick={() => { onClose(); onSelect(c) }}
                className={`w-full flex items-center gap-3 px-5 min-h-[44px] text-left text-[13px] font-[600] text-[#3B2A1A] ${i === index ? 'bg-[#FAF5F0] shadow-[inset_3px_0_0_#FE8301]' : ''}`}
              >
                <i className={`${c.icon} text-[15px] flex text-[#8F6F50]`} />
                <span className="flex-1">{c.label}</span>
                {c.recent && <span className="text-[10px] font-[700] uppercase tracking-wide text-[#8F6F50]">Recent</span>}
                {c.group && <span className="text-[11px] font-[600] text-[#8F6F50]">{c.group}</span>}
                {c.locked && <span className="text-[9px] font-[700] tracking-wider px-1.5 py-[1px] rounded-full border border-[#D0D5DD] uppercase text-[#8F6F50]">Pro</span>}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

export default CommandPalette
