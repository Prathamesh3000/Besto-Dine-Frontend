import React from 'react'
import { AlertTriangle } from 'lucide-react'
import SeatedCount, { seatInfo } from '../../../Components/Common/SeatedCount'
import TableTimer from '../../../Components/Common/TableTimer'

// One place for how each status looks: summary chip, card accent and status label.
const STATUS = {
  free: { label: 'Free', dot: 'bg-[#12B76A]', card: 'border-[#E4E7EC] hover:border-[#12B76A]', bar: 'bg-[#12B76A]', pill: 'bg-[#ECFDF3] text-[#067647]' },
  occupied: { label: 'Occupied', dot: 'bg-[#FE8301]', card: 'border-[#FDBA74] bg-[#FFF8F0] hover:border-[#FE8301]', bar: 'bg-[#FE8301]', pill: 'bg-[#FFEAD5] text-[#B93815]' },
  alert: { label: 'Alert', dot: 'bg-[#EAAA08]', card: 'border-[#FDE272] bg-[#FEFBE8] hover:border-[#EAAA08]', bar: 'bg-[#EAAA08]', pill: 'bg-[#FEF7C3] text-[#A15C07]' },
  reserved: { label: 'Reserved', dot: 'bg-[#2E90FA]', card: 'border-[#B2DDFF] bg-[#F5FAFF] hover:border-[#2E90FA]', bar: 'bg-[#2E90FA]', pill: 'bg-[#EFF8FF] text-[#175CD3]' },
  merged: { label: 'Merged', dot: 'bg-[#9E77ED]', card: 'border-[#D6BBFB] bg-[#FBFAFF] hover:border-[#9E77ED]', bar: 'bg-[#9E77ED]', pill: 'bg-[#F4EBFF] text-[#6941C6]' },
  disabled: { label: 'Disabled', dot: 'bg-[#98A2B3]', card: 'border-[#E4E7EC] bg-[#F9FAFB] opacity-60', bar: 'bg-[#D0D5DD]', pill: 'bg-[#F2F4F7] text-[#667085]' },
}
const ORDER = ['free', 'occupied', 'alert', 'reserved', 'merged', 'disabled']
const MAX_DOTS = 12

// "just now" / "4 min ago" for the newest QR scan on a free table.
const scanAge = (at) => {
  const ms = at ? Date.now() - new Date(at).getTime() : NaN
  if (!Number.isFinite(ms)) return ''
  const mins = Math.max(0, Math.floor(ms / 60000))
  return mins < 1 ? 'just now' : `${mins} min ago`
}

function StatusSummary({ tables }) {
  const counts = tables.reduce((acc, t) => ({ ...acc, [t.status]: (acc[t.status] || 0) + 1 }), {})
  return (
    <div className="flex flex-wrap gap-2" data-testid="table-summary">
      {ORDER.map((key) => {
        const n = counts[key] || 0
        return (
          <span key={key} data-testid={`summary-${key}`}
            className={`inline-flex items-center gap-2 h-[34px] px-3 rounded-full border border-[#EAECF0] bg-white font-manrope text-[13px] ${n ? 'text-[#344054]' : 'text-[#98A2B3]'}`}>
            <span className={`w-2.5 h-2.5 rounded-full ${STATUS[key].dot} ${n ? '' : 'opacity-40'}`} />
            <span className="font-[600]">{STATUS[key].label}</span>
            <span className="font-[800]">{n}</span>
          </span>
        )
      })}
    </div>
  )
}

function TableCard({ table, allTables, onSelect, showTimer }) {
  const style = STATUS[table.status] || STATUS.free
  const seats = seatInfo(table, allTables)
  const disabled = table.status === 'disabled'
  const alerts = Array.isArray(table.alerts) ? table.alerts : []
  // "AC-03 waiting for water" -> "waiting for water": the card already shows the name.
  const alertText = alerts[0]?.reason?.replace(`${table.name} `, '')
  return (
    <div
      onClick={() => onSelect(table)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(table) } }}
      tabIndex={0}
      data-status={table.status}
      className={`relative overflow-hidden min-h-[116px] rounded-[14px] border bg-white pl-4 pr-3 py-3 cursor-pointer transition-all hover:-translate-y-[1px] hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#702083] ${style.card}`}
    >
      <span className={`absolute left-0 top-0 bottom-0 w-[5px] ${style.bar}`} />
      <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
        <span className="max-w-full break-words font-manrope text-[17px] leading-[22px] font-[800] text-[#101828]">{table.name}</span>
        <span className={`shrink-0 inline-flex items-center gap-1 px-2 py-[2px] rounded-full font-manrope text-[11px] font-[700] ${style.pill}`}>
          {table.status === 'alert' && <AlertTriangle size={11} />}
          {style.label}
        </span>
      </div>

      {disabled ? (
        <p className="mt-3 font-manrope text-[12px] font-[600] text-[#98A2B3]">{table.capacity} seats</p>
      ) : (
        <>
          {/* One mark per chair, filled when a diner holds that seat. */}
          {seats.capacity > 0 && seats.capacity <= MAX_DOTS && (
            <div className="mt-3 flex flex-wrap gap-1" aria-hidden="true">
              {Array.from({ length: seats.capacity }, (_, i) => (
                <span key={i} className={`h-[6px] w-[14px] rounded-full ${i < seats.taken ? style.bar : 'bg-[#E4E7EC]'}`} />
              ))}
            </div>
          )}
          <SeatedCount taken={seats.taken} capacity={seats.capacity} size={12} className="mt-2 font-manrope text-[12px] font-[600] text-[#667085]" />
        </>
      )}

      {/* A scan holds a seat but does not occupy the table: say so on the free card. */}
      {table.status === 'free' && table.seatsTaken > 0 && (
        <p className="mt-1 font-manrope text-[11px] font-[700] text-[#B45309]" data-testid={`scanned-${table._id}`}>
          {table.seatsTaken} scanned{scanAge(table.lastScanAt) ? `, ${scanAge(table.lastScanAt)}` : ''}
        </p>
      )}
      {table.status === 'alert' && alertText && (
        <p className="mt-1 font-manrope text-[12px] font-[700] text-[#A15C07] first-letter:uppercase">
          {alertText}{alerts.length > 1 ? ` +${alerts.length - 1}` : ''}
        </p>
      )}
      {showTimer && table.sessionStartedAt && ['occupied', 'alert', 'merged'].includes(table.status) && (
        <div className="mt-1"><TableTimer startedAt={table.sessionStartedAt} /></div>
      )}
    </div>
  )
}

/**
 * The Live Feed floor: a status summary, then the tables grouped by area.
 * `tables` is what the area filter selected; `allTables` is every table (merge groups can span the filter).
 */
export default function TableFloor({ tables, allTables, onSelect, showTimer, emptyHint }) {
  const groups = []
  for (const t of tables) {
    const name = t.area?.name || 'Other'
    let group = groups.find((g) => g.name === name)
    if (!group) { group = { name, tables: [] }; groups.push(group) }
    group.tables.push(t)
  }

  return (
    <div className="bg-white p-5 md:p-6 rounded-[20px]">
      <StatusSummary tables={tables} />
      {tables.length === 0 ? (
        <div className="w-full py-12 text-center text-gray-400">
          <p className="text-[15px] font-[600]">No tables found</p>
          <p className="text-[13px] mt-1">{emptyHint}</p>
        </div>
      ) : groups.map((group) => {
        const free = group.tables.filter((t) => t.status === 'free').length
        return (
          <section key={group.name} className="mt-6" aria-label={group.name}>
            <div className="flex items-baseline gap-3 mb-3">
              <h2 className="font-manrope text-[15px] font-[800] text-[#101828]">{group.name}</h2>
              <span className="font-manrope text-[12px] font-[600] text-[#667085]">{free} of {group.tables.length} free</span>
              <span className="flex-1 h-px bg-[#F2F4F7]" />
            </div>
            <div className="grid gap-3 grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(172px,1fr))]">
              {group.tables.map((table) => (
                <TableCard key={table._id} table={table} allTables={allTables} onSelect={onSelect} showTimer={showTimer} />
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}
